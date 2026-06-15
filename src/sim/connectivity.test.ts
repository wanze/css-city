import { describe, expect, it } from 'vitest'
import { computeConnectivity, serviceFor, type Connectivity } from './connectivity'
import { makeSchema, placed, schemaLookup } from './testkit'

const getSchema = schemaLookup([
  makeSchema('road', 'road'),
  makeSchema('power', 'power'),
  makeSchema('water', 'water'),
  makeSchema('house', 'residential'),
])

describe('computeConnectivity', () => {
  // A horizontal road run on row 0, fed by a power plant at one end and a water
  // tower at the other. A house sits next to the road; a second house and a
  // stray road tile are off the network.
  const objects = [
    placed('road', 0, 0),
    placed('road', 0, 1),
    placed('road', 0, 2),
    placed('road', 0, 3),
    placed('power', 1, 0), // adjacent to road (0,0)
    placed('water', 1, 3), // adjacent to road (0,3)
    placed('house', 1, 1, { id: 'served' }), // adjacent to road (0,1)
    placed('house', 5, 5, { id: 'isolated' }),
    placed('road', 3, 3), // disconnected road tile
  ]
  const conn = computeConnectivity(objects, getSchema)

  it('records every road cell', () => {
    expect(conn.roads).toEqual(new Set(['0,0', '0,1', '0,2', '0,3', '3,3']))
  })

  it('floods power/water only across the connected road run', () => {
    const connected = new Set(['0,0', '0,1', '0,2', '0,3'])
    expect(conn.poweredRoads).toEqual(connected)
    expect(conn.wateredRoads).toEqual(connected)
    // the stray tile is a road but reaches no source
    expect(conn.poweredRoads.has('3,3')).toBe(false)
  })

  it('marks a house touching a powered+watered road as fully serviced', () => {
    expect(conn.status.get('served')).toEqual({ road: true, power: true, water: true })
  })

  it('leaves an off-network house with no service', () => {
    expect(conn.status.get('isolated')).toEqual({ road: false, power: false, water: false })
  })

  it('tracks status only for growable consumers, not for roads/utilities', () => {
    expect([...conn.status.keys()].sort()).toEqual(['isolated', 'served'])
  })

  it('marks every footprint cell as occupied', () => {
    expect(conn.occupied.has('1,1')).toBe(true)
    expect(conn.occupied.has('1,0')).toBe(true)
    expect(conn.occupied.has('0,0')).toBe(true)
    expect(conn.occupied.has('2,2')).toBe(false)
  })
})

describe('serviceFor', () => {
  const conn: Connectivity = {
    status: new Map(),
    roads: new Set(['0,0']),
    poweredRoads: new Set(['0,0']),
    wateredRoads: new Set(), // road exists & is powered, but not watered
    occupied: new Set(),
  }

  it('grants road+power but withholds water when the adjacent road lacks it', () => {
    // cell (1,0) is orthogonally adjacent to road (0,0)
    expect(serviceFor(['1,0'], conn)).toEqual({ road: true, power: true, water: false })
  })

  it('returns no service for a cell with no adjacent road', () => {
    expect(serviceFor(['5,5'], conn)).toEqual({ road: false, power: false, water: false })
  })
})
