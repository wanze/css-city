/* css-city — view/ambience settings (not part of the savegame).
 *
 * dayNight drives the sky cross-fade. It's a continuous opacity animation, which
 * on weaker/software-rendered setups can cost frames (the compositor re-blends
 * the scene each frame). Exposed as a toggle so it can be turned off if it ever
 * feels heavy; honoured alongside prefers-reduced-motion. */

import { reactive, readonly } from 'vue'

const state = reactive({ dayNight: true, showLandValue: false })

export function useSettings() {
  function toggleDayNight() {
    state.dayNight = !state.dayNight
  }
  /** Land-value overlay: a static tint layer, off by default (zero cost when off). */
  function toggleLandValue() {
    state.showLandValue = !state.showLandValue
  }
  return { state: readonly(state), toggleDayNight, toggleLandValue }
}
