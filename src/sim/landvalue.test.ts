import { describe, expect, it } from 'vitest'
import { computeLandValue, desirabilityFactor, landValueAt } from './landvalue'
import { makeSchema, placed, schemaLookup } from './testkit'

const getSchema = schemaLookup([
  makeSchema('park', 'nature'),
  makeSchema('factory', 'industrial'),
  makeSchema('plant', 'power'),
  makeSchema('house', 'residential'),
])

describe('desirabilityFactor', () => {
  it('maps neutral land to a medium ceiling', () => {
    expect(desirabilityFactor(0)).toBeCloseTo(0.6)
  })

  it('clamps to [0.3, 1.0]', () => {
    expect(desirabilityFactor(100)).toBe(1)
    expect(desirabilityFactor(-100)).toBe(0.3)
  })

  it('is monotonic across the unclamped middle', () => {
    expect(desirabilityFactor(0.5)).toBeGreaterThan(desirabilityFactor(0))
    expect(desirabilityFactor(-0.5)).toBeLessThan(desirabilityFactor(0))
  })
})

describe('computeLandValue', () => {
  // 7x7 grid, source at the centre (3,3); nature has strength 0.5, radius 3.
  const cols = 7
  const rows = 7
  const center = { row: 3, col: 3 }

  it('peaks at an amenity and falls off linearly with Chebyshev distance', () => {
    const field = computeLandValue([placed('park', center.row, center.col)], cols, rows, getSchema)
    // centre: w = (radius - 0 + 1)/(radius + 1) = 4/4 = 1 → +0.5
    expect(landValueAt(field, 3, 3, cols)).toBeCloseTo(0.5)
    // distance 1: w = (3 - 1 + 1)/4 = 0.75 → 0.375
    expect(landValueAt(field, 3, 4, cols)).toBeCloseTo(0.375)
    // distance 2: w = (3 - 2 + 1)/4 = 0.5 → 0.25
    expect(landValueAt(field, 3, 5, cols)).toBeCloseTo(0.25)
    // distance 3 (edge of radius): w = (3 - 3 + 1)/4 = 0.25 → 0.125
    expect(landValueAt(field, 3, 6, cols)).toBeCloseTo(0.125)
  })

  it('does not reach beyond its radius', () => {
    // a 9-wide grid so a cell 4 away from centre exists and stays untouched
    const field = computeLandValue([placed('park', 4, 4)], 9, 9, getSchema)
    expect(landValueAt(field, 4, 8, 9)).toBe(0)
  })

  it('lowers value around nuisances', () => {
    const field = computeLandValue([placed('factory', center.row, center.col)], cols, rows, getSchema)
    // industrial strength -0.7 at centre
    expect(landValueAt(field, 3, 3, cols)).toBeCloseTo(-0.7)
    expect(landValueAt(field, 3, 4, cols)).toBeLessThan(0)
  })

  it('sums overlapping influences', () => {
    const field = computeLandValue([placed('park', 3, 3), placed('plant', 3, 3)], cols, rows, getSchema)
    // park +0.5 and power -0.6 both peak at centre → -0.1
    expect(landValueAt(field, 3, 3, cols)).toBeCloseTo(-0.1)
  })

  it('ignores categories with no land-value influence (e.g. residential)', () => {
    const field = computeLandValue([placed('house', 3, 3)], cols, rows, getSchema)
    expect(landValueAt(field, 3, 3, cols)).toBe(0)
  })
})
