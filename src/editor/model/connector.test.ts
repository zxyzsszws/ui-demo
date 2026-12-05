import { describe, expect, it } from 'vitest'
import { createRect } from './factory'
import { SIDES, connectorEndpoints, nearestSide, sideMidpoint } from './connector'
import type { ConnectorEnd, Rect } from './types'

const box: Rect = { x: 100, y: 100, width: 80, height: 40 }

describe('sideMidpoint', () => {
  it('returns the middle of each side in world coordinates', () => {
    expect(sideMidpoint(box, 'top')).toEqual({ x: 140, y: 100 })
    expect(sideMidpoint(box, 'right')).toEqual({ x: 180, y: 120 })
    expect(sideMidpoint(box, 'bottom')).toEqual({ x: 140, y: 140 })
    expect(sideMidpoint(box, 'left')).toEqual({ x: 100, y: 120 })
  })

  it('follows the node rotation about its centre', () => {
    // Centre is (140,120). The top midpoint is (140,100), i.e. (0,-20) from
    // the centre; a 90° turn sends that offset to (20,0), so (160,120).
    const rotated: Rect & { rotation: number } = { ...box, rotation: 90 }
    const top = sideMidpoint(rotated, 'top')
    expect(top.x).toBeCloseTo(160, 6)
    expect(top.y).toBeCloseTo(120, 6)
  })
})

describe('nearestSide', () => {
  it('picks the side facing the point', () => {
    expect(nearestSide(box, { x: 140, y: 60 })).toBe('top')
    expect(nearestSide(box, { x: 240, y: 120 })).toBe('right')
    expect(nearestSide(box, { x: 140, y: 200 })).toBe('bottom')
    expect(nearestSide(box, { x: 20, y: 120 })).toBe('left')
  })

  it('uses the rotated box for a rotated node', () => {
    const rotated: Rect & { rotation: number } = { ...box, rotation: 90 }
    // After a 90° turn the original "right" side faces down.
    expect(nearestSide(rotated, { x: 140, y: 260 })).toBe('right')
  })
})

describe('connectorEndpoints', () => {
  const nodeOf = (id: string, rect: Rect & { rotation?: number }) => ({
    ...createRect({ id, x: rect.x, y: rect.y, width: rect.width, height: rect.height }),
    rotation: rect.rotation ?? 0,
  })

  it('resolves both ends to the midpoints of the sides they are bound to', () => {
    const from: ConnectorEnd = { nodeId: 'a', side: 'right' }
    const to: ConnectorEnd = { nodeId: 'b', side: 'left' }
    const nodes = {
      a: nodeOf('a', { x: 0, y: 0, width: 100, height: 50 }),
      b: nodeOf('b', { x: 300, y: 0, width: 100, height: 50 }),
    }
    expect(connectorEndpoints(from, to, nodes)).toEqual([
      { x: 100, y: 25 },
      { x: 300, y: 25 },
    ])
  })

  it('moves an endpoint when its bound node moves', () => {
    const from: ConnectorEnd = { nodeId: 'a', side: 'right' }
    const to: ConnectorEnd = { nodeId: 'b', side: 'left' }
    const before = connectorEndpoints(from, to, {
      a: nodeOf('a', { x: 0, y: 0, width: 100, height: 50 }),
      b: nodeOf('b', { x: 300, y: 0, width: 100, height: 50 }),
    })
    const after = connectorEndpoints(from, to, {
      a: nodeOf('a', { x: 0, y: 500, width: 100, height: 50 }),
      b: nodeOf('b', { x: 300, y: 0, width: 100, height: 50 }),
    })
    expect(before?.[0]).toEqual({ x: 100, y: 25 })
    expect(after?.[0]).toEqual({ x: 100, y: 525 })
    expect(after?.[1]).toEqual(before?.[1])
  })

  it('keeps a free end where it was placed', () => {
    const from: ConnectorEnd = { point: { x: 10, y: 20 } }
    const to: ConnectorEnd = { nodeId: 'b', side: 'left' }
    const nodes = { b: nodeOf('b', { x: 300, y: 0, width: 100, height: 50 }) }
    expect(connectorEndpoints(from, to, nodes)).toEqual([
      { x: 10, y: 20 },
      { x: 300, y: 25 },
    ])
  })

  it('returns null when a bound node is missing', () => {
    const from: ConnectorEnd = { nodeId: 'gone', side: 'right' }
    const to: ConnectorEnd = { point: { x: 0, y: 0 } }
    expect(connectorEndpoints(from, to, {})).toBeNull()
  })

  it('lists the four sides in a stable order for the UI', () => {
    expect(SIDES).toEqual(['top', 'right', 'bottom', 'left'])
  })
})
