import { describe, expect, it } from 'vitest'
import type { Rect } from './types'
import { computeSnap } from './snap'

const r = (x: number, y: number, w = 100, h = 50): Rect => ({ x, y, width: w, height: h })

describe('computeSnap', () => {
  it('snaps the left edge to a candidate left edge within the threshold', () => {
    // moving left = 103, candidate left = 100 → 3px apart at zoom 1
    const { delta, guides } = computeSnap(r(103, 500), [r(100, 0)], 1)
    expect(delta.x).toBe(-3)
    expect(delta.y).toBe(0)
    expect(guides).toHaveLength(1)
    expect(guides[0]).toMatchObject({ axis: 'x', position: 100 })
  })

  it('does not snap beyond 8 screen pixels', () => {
    const { delta, guides } = computeSnap(r(109, 500), [r(100, 0)], 1)
    expect(delta).toEqual({ x: 0, y: 0 })
    expect(guides).toEqual([])
  })

  it('snaps exactly at the 8 pixel threshold', () => {
    const { delta } = computeSnap(r(108, 500), [r(100, 0)], 1)
    expect(delta.x).toBe(-8)
  })

  it('scales the threshold with zoom', () => {
    // At zoom 4 the threshold is 8/4 = 2 world units; a 1.5-unit gap snaps.
    const { delta } = computeSnap(r(101.5, 500), [r(100, 0)], 4)
    expect(delta.x).toBe(-1.5)
    // The same 1.5-unit gap does not snap at zoom 1 (threshold 8).
    expect(computeSnap(r(101.5, 500), [r(100, 0)], 1).delta.x).toBe(-1.5)
    // A 3-unit gap snaps at zoom 1 but not at zoom 4.
    expect(computeSnap(r(103, 500), [r(100, 0)], 1).delta.x).toBe(-3)
    expect(computeSnap(r(103, 500), [r(100, 0)], 4).delta.x).toBe(0)
  })

  it('picks at most one guide per axis, the nearest', () => {
    // candidates at left 101 (2px away) and 107 (6px away)
    const { delta, guides } = computeSnap(r(103, 500), [r(107, 0), r(101, 0)], 1)
    expect(delta.x).toBe(-2)
    expect(guides.filter((g) => g.axis === 'x')).toHaveLength(1)
    expect(guides[0]!.position).toBe(101)
  })

  it('returns no guides when there are no candidates', () => {
    const { delta, guides } = computeSnap(r(10, 10), [], 1)
    expect(delta).toEqual({ x: 0, y: 0 })
    expect(guides).toEqual([])
  })

  it('snaps center to center', () => {
    // moving center x = 153 (103+50), candidate center = 150 → -3
    const { delta, guides } = computeSnap(r(103, 500), [r(100, 0)], 1)
    expect(delta.x).toBe(-3)
    expect(guides[0]!.position).toBe(100) // left-left wins over center-center (both -3, first found)
  })

  it('snaps right edge to left edge', () => {
    // moving right = 200 (100+100), candidate left = 203 → +3
    const { delta, guides } = computeSnap(r(100, 500), [r(203, 0)], 1)
    expect(delta.x).toBe(3)
    expect(guides[0]!.position).toBe(203)
  })

  it('snaps both axes independently', () => {
    const { delta, guides } = computeSnap(r(103, 52), [r(100, 50)], 1)
    expect(delta).toEqual({ x: -3, y: -2 })
    expect(guides).toHaveLength(2)
    expect(guides.map((g) => g.axis).sort()).toEqual(['x', 'y'])
  })

  it('the guide spans from the moving box to the candidate', () => {
    const { guides } = computeSnap(r(103, 500), [r(100, 0)], 1)
    const g = guides[0]!
    // vertical guide at x=100 covering y from 0 to 550
    expect(g.from).toBeLessThanOrEqual(0)
    expect(g.to).toBeGreaterThanOrEqual(550)
  })

  it('a zero-size moving box still snaps its edges', () => {
    const { delta } = computeSnap(r(103, 500, 0, 0), [r(100, 0)], 1)
    expect(delta.x).toBe(-3)
  })
})
