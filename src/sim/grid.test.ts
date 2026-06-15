import { describe, expect, it } from 'vitest'
import { depthKey, idx, inBounds, neighbors4 } from './grid'

describe('idx', () => {
  it('maps (row, col) to row-major index', () => {
    expect(idx(0, 0, 5)).toBe(0)
    expect(idx(0, 4, 5)).toBe(4)
    expect(idx(2, 3, 5)).toBe(13)
  })
})

describe('inBounds', () => {
  it('accepts cells inside the grid', () => {
    expect(inBounds(0, 0, 4, 4)).toBe(true)
    expect(inBounds(3, 3, 4, 4)).toBe(true)
  })

  it('rejects negative coordinates', () => {
    expect(inBounds(-1, 0, 4, 4)).toBe(false)
    expect(inBounds(0, -1, 4, 4)).toBe(false)
  })

  it('rejects coordinates at or past the edges', () => {
    expect(inBounds(4, 0, 4, 4)).toBe(false)
    expect(inBounds(0, 4, 4, 4)).toBe(false)
  })
})

describe('neighbors4', () => {
  it('returns the four orthogonal neighbours (no diagonals, no self)', () => {
    expect(neighbors4(2, 3)).toEqual([
      { row: 1, col: 3 },
      { row: 3, col: 3 },
      { row: 2, col: 2 },
      { row: 2, col: 4 },
    ])
  })
})

describe('depthKey', () => {
  const rows = 10
  const cols = 8

  it('keys a 1x1 cell per camera orientation', () => {
    const row = 2
    const col = 3
    expect(depthKey(row, col, 1, 1, rows, cols, 0)).toBe(row + col)
    expect(depthKey(row, col, 1, 1, rows, cols, 1)).toBe(row + (cols - 1 - col))
    expect(depthKey(row, col, 1, 1, rows, cols, 2)).toBe(rows - 1 - row + (cols - 1 - col))
    expect(depthKey(row, col, 1, 1, rows, cols, 3)).toBe(rows - 1 - row + col)
  })

  it('wraps orientation modulo 4', () => {
    expect(depthKey(2, 3, 1, 1, rows, cols, 4)).toBe(depthKey(2, 3, 1, 1, rows, cols, 0))
    expect(depthKey(2, 3, 1, 1, rows, cols, 7)).toBe(depthKey(2, 3, 1, 1, rows, cols, 3))
  })

  it('keys a multi-tile footprint off its far corner', () => {
    // a 2x3 object at (1,1): rMax = 1+3-1 = 3, cMax = 1+2-1 = 2
    expect(depthKey(1, 1, 2, 3, rows, cols, 0)).toBe(3 + 2)
  })

  it('orders a back cell before a front cell at orientation 0', () => {
    const back = depthKey(0, 0, 1, 1, rows, cols, 0)
    const front = depthKey(5, 5, 1, 1, rows, cols, 0)
    expect(back).toBeLessThan(front)
  })
})
