<script setup lang="ts">
/* css-city — data-driven object renderer.
 *
 * Extrudes the active growth stage of a PlacedObject into CSS 3D faces.
 * A box is authored in tile/level units; px geometry is expressed with calc()
 * over the --tile and --level design tokens so it scales with the palette.
 *
 * Face transforms (origin = top-left corner). All fronts point OUTWARD so
 * `backface-visibility: hidden` culls the ~2 away-facing walls per box (a convex
 * box never shows more than 3 faces) — ~40% less fill for every object.
 *   top   : translateZ(H)                                 size W×D  (+z)
 *   north : rotateX(90deg)                                 size W×H  (-y)
 *   south : translateY(D) translateZ(H) rotateX(-90deg)    size W×H  (+y)
 *   west  : rotateY(-90deg)                                size H×D  (-x)
 *   east  : translateX(W) translateZ(H) rotateY(90deg)     size H×D  (+x)
 */
import type { Faces, PlacedObject } from '@/catalogue'
import { getSchema, shade, stageForLevel } from '@/catalogue'
import { useCamera } from '@/composables/useCamera'
import { computed, onMounted, ref, watch } from 'vue'

const props = defineProps<{
  object: PlacedObject
  /** road neighbour bitmask (N=1,E=2,S=4,W=8); null for non-roads */
  roadMask?: number | null
}>()

const camera = useCamera()

/* Which two side faces front the camera at each orientation (spin 45/135/225/315).
 * The other two always face away (backface-visibility culls their paint anyway),
 * so we don't emit DOM for them at all — a convex box never shows >2 sides + top.
 * Top is always visible. Recomputed only on rotation (a rare, gestured action). */
const VISIBLE_SIDES: readonly (readonly string[])[] = [
  ['south', 'east'], // 0 → 45°
  ['north', 'east'], // 1 → 135°
  ['north', 'west'], // 2 → 225°
  ['south', 'west'], // 3 → 315°
]
const visibleSides = computed(() => new Set(VISIBLE_SIDES[camera.state.orientation] ?? VISIBLE_SIDES[0]))

const schema = computed(() => getSchema(props.object.schemaId))
const stage = computed(() => stageForLevel(schema.value, props.object.level))

// Grow via a transitioned scaleZ (see iso.css for why a transition, not a
// keyframe). Start collapsed so a brand-new / freshly-loaded object rises;
// flip to full on the next frame so the transition actually runs.
const growZ = ref(0.02)
onMounted(() => {
  requestAnimationFrame(() => {
    growZ.value = 1
  })
})
// On a stage change (level-up), pulse a gentle settle rather than a full rise.
watch(
  () => stage.value.id,
  () => {
    growZ.value = 0.7
    requestAnimationFrame(() => {
      growZ.value = 1
    })
  },
)

const tile = (n: number) => `calc(var(--tile) * ${round(n)})`
const lvl = (n: number) => `calc(var(--level) * ${round(n)})`
const round = (n: number) => Math.round(n * 1000) / 1000

/** Resolve a face's fill, auto-deriving side/front from top when omitted. */
function resolveFaces(f: Faces) {
  const top = f.top.fill
  const side = f.side?.fill ?? shade(top, 18)
  const front = f.front?.fill ?? side
  return { top, side, front }
}

interface FaceVm {
  cls: string
  style: Record<string, string>
}
interface BoxVm {
  /** wrapper transform: position the box origin within the object */
  transform: string
  faces: FaceVm[]
}

function buildBox(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  faces: Faces,
  visible: ReadonlySet<string>,
): BoxVm {
  const { top, side, front } = resolveFaces(faces)
  const W = tile(w)
  const D = tile(d)
  const H = lvl(h)
  const face = (name: string, width: string, height: string, transform: string, fill: string): FaceVm => ({
    cls: `iso-face iso-face--${name}`,
    style: { width, height, transform, background: fill },
  })

  const transform = `translate3d(${tile(x)}, ${tile(y)}, ${lvl(z)})`

  // Flat decals (roads, empty plots) have no visible walls — render only the
  // top face. This is the single biggest node-count win, since roads are what
  // gets drag-painted most: 5 nodes per cell → 1.
  if (h < FLAT_THRESHOLD) {
    return { transform, faces: [face('top', W, D, `translateZ(${H})`, top)] }
  }

  // Only the top + the two camera-facing sides are emitted (3 of 5 walls).
  const out: FaceVm[] = [face('top', W, D, `translateZ(${H})`, top)]
  if (visible.has('north')) out.push(face('north', W, H, `rotateX(90deg)`, side))
  if (visible.has('south')) out.push(face('south', W, H, `translateY(${D}) translateZ(${H}) rotateX(-90deg)`, front))
  if (visible.has('west')) out.push(face('west', H, D, `rotateY(-90deg)`, side))
  if (visible.has('east')) out.push(face('east', H, D, `translateX(${W}) translateZ(${H}) rotateY(90deg)`, front))
  return { transform, faces: out }
}

/** Below this height (in level-units) an object is a flat decal with no walls. */
const FLAT_THRESHOLD = 0.12

const orientedFootprint = computed(() => {
  const fp = schema.value.footprint
  return props.object.orientation & 1 ? { w: fp.h, h: fp.w } : { w: fp.w, h: fp.h }
})

const boxes = computed<BoxVm[]>(() => {
  const fp = orientedFootprint.value
  const s = stage.value
  const vis = visibleSides.value
  const result: BoxVm[] = [buildBox(0, 0, 0, fp.w, fp.h, s.levels, s.faces, vis)]
  for (const part of s.decorations ?? []) {
    const [ox, oy, oz] = part.offset
    const [sw, sd, sh] = part.size
    result.push(buildBox(ox, oy, oz, sw, sd, sh, part.faces, vis))
  }
  // Road auto-tiling: redraw the (single) flat top with connecting lane markings.
  if (schema.value.category === 'road' && props.roadMask != null) {
    const top = result[0].faces[0]
    top.style = {
      width: top.style.width,
      height: top.style.height,
      transform: top.style.transform,
      ...roadFaceStyle(props.roadMask),
    }
  }
  return result
})

/** Asphalt fill + light lane stubs from centre toward each connected neighbour
 *  (N=1,E=2,S=4,W=8). Opposite stubs overlap at centre → continuous lines;
 *  adjacent stubs → corners; three/four → T-junctions / crossings. */
function roadFaceStyle(mask: number): Record<string, string> {
  const line = 'var(--c-road-line)'
  const stub = `linear-gradient(${line}, ${line})`
  const TH = '15%' // lane thickness
  const HALF = '58%' // slightly past centre so stubs meet
  const layers: string[] = []
  const sizes: string[] = []
  const pos: string[] = []
  const add = (size: string, p: string) => {
    layers.push(stub)
    sizes.push(size)
    pos.push(p)
  }
  if (mask & 1) add(`${TH} ${HALF}`, 'center top')
  if (mask & 2) add(`${HALF} ${TH}`, 'right center')
  if (mask & 4) add(`${TH} ${HALF}`, 'center bottom')
  if (mask & 8) add(`${HALF} ${TH}`, 'left center')
  if (layers.length === 0) add(`${TH} ${TH}`, 'center') // isolated node
  return {
    backgroundColor: 'var(--c-road)',
    backgroundImage: layers.join(', '),
    backgroundSize: sizes.join(', '),
    backgroundPosition: pos.join(', '),
    backgroundRepeat: 'no-repeat',
  }
}

/** Position the object at its anchor cell; size = footprint. */
const objectStyle = computed(() => {
  const fp = orientedFootprint.value
  return {
    left: tile(props.object.col),
    top: tile(props.object.row),
    width: tile(fp.w),
    height: tile(fp.h),
  }
})

const growStyle = computed(() => ({ transform: `scaleZ(${growZ.value})` }))
</script>

<template>
  <div class="iso-object" :style="objectStyle">
    <!-- No :key remount — geometry is reactive and growth is a transition, so
         the node survives camera-driven re-sorts without replaying the rise. -->
    <div class="iso-object__grow" :style="growStyle">
      <div v-for="(box, bi) in boxes" :key="bi" class="iso-box" :style="{ transform: box.transform }">
        <div v-for="(f, fi) in box.faces" :key="fi" :class="f.cls" :style="f.style" />
      </div>
    </div>
  </div>
</template>
