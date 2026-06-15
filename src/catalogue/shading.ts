/* css-city — color / face shading helpers.
 *
 * Authors specify a single base color per box; these helpers derive believable
 * darker side/front walls via CSS `color-mix`, keeping the catalogue terse and
 * the palette in one place. All output is plain CSS strings → serializable. */

import type { Faces } from './schema'

/** Darken (pct > 0) or lighten (pct < 0) a CSS color by mixing toward black/white. */
export function shade(color: string, pct: number): string {
  const mix = pct >= 0 ? 'black' : 'white'
  return `color-mix(in srgb, ${color}, ${mix} ${Math.abs(pct)}%)`
}

/** Build a face set from a single base color, auto-shading the walls. */
export function shaded(base: string, opts?: { sideDark?: number; frontDark?: number }): Faces {
  const sideDark = opts?.sideDark ?? 18
  const frontDark = opts?.frontDark ?? 28
  return {
    top: { fill: base },
    side: { fill: shade(base, sideDark) },
    front: { fill: shade(base, frontDark) },
  }
}
