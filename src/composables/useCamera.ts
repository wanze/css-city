/* css-city — camera state: pan + zoom + 4-orientation rotate.
 *
 * The camera is a set of CSS custom properties on .iso-world (--pan-x/y in
 * screen px, --zoom, --spin). `orientation` (0..3) drives both the spin angle
 * and the depth-sort key the renderer uses, so rotating re-sorts the scene. */

import { computed, reactive, readonly } from 'vue'

const SPIN_ANGLES = [45, 135, 225, 315] as const
const ZOOM_MIN = 0.45
const ZOOM_MAX = 1.8
const ZOOM_STEP = 0.15
const DEFAULT_ZOOM = 0.62
const PAN_LIMIT = 1600 // px; keeps the map from being lost off-screen

interface CameraState {
  orientation: number // 0..3
  zoom: number
  panX: number // screen px
  panY: number
}

const state = reactive<CameraState>({ orientation: 0, zoom: DEFAULT_ZOOM, panX: 0, panY: 0 })

let gestureTimer: ReturnType<typeof setTimeout> | undefined
const gesturing = reactive({ active: false })

/** Promote .iso-world to its own layer briefly around a camera change. */
function markGesture() {
  gesturing.active = true
  if (gestureTimer) clearTimeout(gestureTimer)
  gestureTimer = setTimeout(() => {
    gesturing.active = false
  }, 700) // a touch longer than --t-camera so will-change clears after the ease
}

export function useCamera() {
  function rotateCW() {
    state.orientation = (state.orientation + 1) & 3
    markGesture()
  }
  function rotateCCW() {
    state.orientation = (state.orientation + 3) & 3
    markGesture()
  }
  function zoomBy(delta: number) {
    state.zoom = clamp(state.zoom + delta, ZOOM_MIN, ZOOM_MAX)
    markGesture()
  }
  function zoomIn() {
    zoomBy(ZOOM_STEP)
  }
  function zoomOut() {
    zoomBy(-ZOOM_STEP)
  }
  function panBy(dx: number, dy: number) {
    state.panX = clamp(state.panX + dx, -PAN_LIMIT, PAN_LIMIT)
    state.panY = clamp(state.panY + dy, -PAN_LIMIT, PAN_LIMIT)
    markGesture()
  }
  function reset() {
    state.orientation = 0
    state.zoom = DEFAULT_ZOOM
    state.panX = 0
    state.panY = 0
    markGesture()
  }

  /** Inline style for .iso-world (the CSS vars the projection reads). */
  const worldStyle = computed(() => ({
    '--spin': `${SPIN_ANGLES[state.orientation]}deg`,
    '--zoom': String(state.zoom),
    '--pan-x': `${state.panX}px`,
    '--pan-y': `${state.panY}px`,
  }))

  return {
    state: readonly(state),
    gesturing: readonly(gesturing),
    worldStyle,
    rotateCW,
    rotateCCW,
    zoomIn,
    zoomOut,
    zoomBy,
    panBy,
    reset,
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}
