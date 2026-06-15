import { describe, expect, it } from 'vitest'
import { computeDemand, wants } from './demand'
import { makeSchema, placed, schemaLookup } from './testkit'

const getSchema = schemaLookup([
  makeSchema('house', 'residential'),
  makeSchema('shop', 'commercial'),
  makeSchema('factory', 'industrial'),
])

describe('computeDemand', () => {
  it('returns the standing baselines for an empty city', () => {
    const d = computeDemand([], getSchema)
    expect(d.residential).toBeCloseTo(1.5)
    expect(d.commercial).toBeCloseTo(1)
    expect(d.industrial).toBeCloseTo(2.5)
  })

  it('counts capacity by growth level, not object count', () => {
    // one residential at level 3 contributes 3 homes
    const d = computeDemand([placed('house', 0, 0, { level: 3 })], getSchema)
    // residential = 1.5 + jobs(0)*0.8 - homes(3) = -1.5
    expect(d.residential).toBeCloseTo(-1.5)
    // commercial = 1 + homes(3)*0.5 - shops(0) = 2.5
    expect(d.commercial).toBeCloseTo(2.5)
    // industrial = 2.5 + homes(3)*0.4 - factories(0) = 3.7
    expect(d.industrial).toBeCloseTo(3.7)
  })

  it('balances residential against available jobs and shops against population', () => {
    const objects = [
      placed('house', 0, 0, { level: 2 }), // homes = 2
      placed('shop', 0, 1, { level: 1 }), // shops = 1
      placed('factory', 0, 2, { level: 3 }), // factories = 3
    ]
    const d = computeDemand(objects, getSchema)
    // jobs = shops + factories = 4
    expect(d.residential).toBeCloseTo(1.5 + 4 * 0.8 - 2) // 2.7
    expect(d.commercial).toBeCloseTo(1 + 2 * 0.5 - 1) // 1.0
    expect(d.industrial).toBeCloseTo(2.5 + 2 * 0.4 - 3) // 0.3
  })
})

describe('wants', () => {
  it('is true only for strictly positive demand', () => {
    const d = { residential: 0.1, commercial: 0, industrial: -1 }
    expect(wants(d, 'residential')).toBe(true)
    expect(wants(d, 'commercial')).toBe(false)
    expect(wants(d, 'industrial')).toBe(false)
  })

  it('is always true when demand is disabled (sandbox mode)', () => {
    const d = { residential: -5, commercial: -5, industrial: -5 }
    expect(wants(d, 'residential', false)).toBe(true)
    expect(wants(d, 'commercial', false)).toBe(true)
    expect(wants(d, 'industrial', false)).toBe(true)
  })
})
