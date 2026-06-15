/* css-city — grid model & helpers (pure, no DOM, no Vue). */

export interface Cell {
  row: number
  col: number
}

export function idx(row: number, col: number, cols: number): number {
  return row * cols + col
}

export function inBounds(row: number, col: number, rows: number, cols: number): boolean {
  return row >= 0 && col >= 0 && row < rows && col < cols
}

/** 4-neighbourhood (orthogonal) — used for road / utility connectivity. */
export function neighbors4(row: number, col: number): Cell[] {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 },
  ]
}

/**
 * Depth-sort key for the isometric painter's algorithm.
 *
 * After rotateZ(spin), which grid corner is "nearest" the camera changes, so
 * the key that orders cells back-to-front is orientation-dependent. We key on
 * the object's *nearest* footprint corner so multi-tile objects sort after
 * everything strictly behind them.
 *
 * orientation: 0 = spin 45°, 1 = 135°, 2 = 225°, 3 = 315° (clockwise quarters).
 */
export function depthKey(
  row: number,
  col: number,
  footprintW: number,
  footprintH: number,
  rows: number,
  cols: number,
  orientation: number,
): number {
  const rMax = row + footprintH - 1
  const cMax = col + footprintW - 1
  switch (orientation & 3) {
    case 0:
      return rMax + cMax
    case 1:
      return rMax + (cols - 1 - col)
    case 2:
      return rows - 1 - row + (cols - 1 - col)
    default:
      return rows - 1 - row + cMax
  }
}
