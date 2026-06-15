/* css-city — frame-rate meter.
 *
 * A self-contained rAF loop that samples frame timing and exposes a smoothed
 * fps reading. Independent of the sim tick (which is a slow interval) — this
 * measures actual render cadence. The loop is the only per-frame work added, so
 * it stays cheap: a counter and, ~twice a second, one reactive write. */

import { onUnmounted, ref } from 'vue'

/** How often the displayed value refreshes (ms) — long enough to read steadily. */
const SAMPLE_MS = 500

export function useFps() {
  const fps = ref(0)
  let frames = 0
  let windowStart = performance.now()
  let raf = 0

  function loop(now: number) {
    frames++
    const elapsed = now - windowStart
    if (elapsed >= SAMPLE_MS) {
      fps.value = Math.round((frames * 1000) / elapsed)
      frames = 0
      windowStart = now
    }
    raf = requestAnimationFrame(loop)
  }

  raf = requestAnimationFrame(loop)
  onUnmounted(() => cancelAnimationFrame(raf))

  return { fps }
}
