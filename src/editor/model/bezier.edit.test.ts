import { describe, expect, it } from 'vitest'
import type { PathPoint, Vec2 } from './types'
import {
  deleteAnchors,
  insertAnchor,
  mirrorHandle,
  nearestOnPath,
  splitCubic,
  toggleSmooth,
} from './bezier'

const pt = (x: number, y: number, hin: Vec2 | null = null, hout: Vec2 | null = null): PathPoint => ({
  x,
  y,
  handleIn: hin,
  handleOut: hout,
})

/** Sample a cubic at t. */
function cubic(p0: Vec2, c0: Vec2, c1: Vec2, p1: Vec2, t: number): Vec2 {
  const u = 1 - t
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c0.x + 3 * u * t * t * c1.x + t * t * t * p1.x,
    y: u * u * u * p0.y + 3 * u * u * t * c0.y + 3 * u * t * t * c1.y + t * t * t * p1.y,
  }
}

/** Absolute control points of the segment between two anchors. */
function controls(a: PathPoint, b: PathPoint): [Vec2, Vec2] {
  return [
    a.handleOut ? { x: a.x + a.handleOut.x, y: a.y + a.handleOut.y } : { x: a.x, y: a.y },
    b.handleIn ? { x: b.x + b.handleIn.x, y: b.y + b.handleIn.y } : { x: b.x, y: b.y },
  ]
}

describe('splitCubic', () => {
  it('splitting a cubic preserves the curve shape', () => {
    const p0 = pt(0, 0, null, { x: 10, y: 40 })
    const p1 = pt(100, 50, { x: -20, y: -30 }, null)
    const [c0, c1] = controls(p0, p1)
    // Returns [leftEnd, rightStart]: anchors at the split point.
    const [leftEnd, rightStart] = splitCubic(p0, c0, c1, p1, 0.5)
    const mid = cubic(p0, c0, c1, p1, 0.5)
    expect(leftEnd.x).toBeCloseTo(mid.x, 6)
    expect(leftEnd.y).toBeCloseTo(mid.y, 6)
    expect(rightStart.x).toBeCloseTo(mid.x, 6)
    expect(rightStart.y).toBeCloseTo(mid.y, 6)
    // Rebuild both halves: p0 keeps an out-handle toward lerp(p0,c0,t),
    // p1 keeps an in-handle from lerp(c1,p1,t).
    const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    const leftStart: PathPoint = { ...p0, handleOut: { x: lerp(p0, c0, 0.5).x - p0.x, y: lerp(p0, c0, 0.5).y - p0.y } }
    const rightEnd: PathPoint = { ...p1, handleIn: { x: lerp(c1, p1, 0.5).x - p1.x, y: lerp(c1, p1, 0.5).y - p1.y } }
    const [lc0, lc1] = controls(leftStart, leftEnd)
    const [rc0, rc1] = controls(rightStart, rightEnd)
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const orig = cubic(p0, c0, c1, p1, t)
      const piece = t <= 0.5 ? cubic(leftStart, lc0, lc1, leftEnd, t * 2) : cubic(rightStart, rc0, rc1, rightEnd, (t - 0.5) * 2)
      expect(Math.abs(orig.x - piece.x)).toBeLessThan(1e-6)
      expect(Math.abs(orig.y - piece.y)).toBeLessThan(1e-6)
    }
  })
})

describe('insertAnchor', () => {
  it('inserting an anchor at t keeps the path unchanged', () => {
    const points = [pt(0, 0, null, { x: 10, y: 40 }), pt(100, 50, { x: -20, y: -30 }, null)]
    const [c0, c1] = controls(points[0]!, points[1]!)
    const next = insertAnchor(points, 0, 0.3)
    expect(next).toHaveLength(3)
    // Sample the two new segments against the original.
    const [a0, a1] = controls(next[0]!, next[1]!)
    const [b0, b1] = controls(next[1]!, next[2]!)
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const orig = cubic(points[0]!, c0, c1, points[1]!, t)
      const piece = t <= 0.3 ? cubic(next[0]!, a0, a1, next[1]!, t / 0.3) : cubic(next[1]!, b0, b1, next[2]!, (t - 0.3) / 0.7)
      expect(Math.abs(orig.x - piece.x)).toBeLessThan(1e-6)
      expect(Math.abs(orig.y - piece.y)).toBeLessThan(1e-6)
    }
  })

  it('inserting into a straight segment adds a corner point on the line', () => {
    const points = [pt(0, 0), pt(100, 0)]
    const next = insertAnchor(points, 0, 0.25)
    expect(next[1]).toMatchObject({ x: 25, y: 0, handleIn: null, handleOut: null })
  })
})

describe('deleteAnchors', () => {
  it('removes the given indices and keeps the rest in order', () => {
    const points = [pt(0, 0), pt(10, 0), pt(20, 0), pt(30, 0)]
    expect(deleteAnchors(points, [1, 3])).toEqual([pt(0, 0), pt(20, 0)])
  })

  it('deleting down to one point leaves one point (caller removes the node)', () => {
    const points = [pt(0, 0), pt(10, 0)]
    expect(deleteAnchors(points, [0])).toHaveLength(1)
  })

  it('ignores out-of-range indices', () => {
    const points = [pt(0, 0), pt(10, 0)]
    expect(deleteAnchors(points, [5, -1])).toEqual(points)
  })
})

describe('toggleSmooth', () => {
  it('adds mirrored handles to a corner point', () => {
    const points = [pt(0, 0), pt(50, 0), pt(100, 50)]
    const next = toggleSmooth(points, 1)
    const p = next[1]!
    expect(p.handleIn).not.toBeNull()
    expect(p.handleOut).not.toBeNull()
    expect(p.handleIn!.x).toBeCloseTo(-p.handleOut!.x, 6)
    expect(p.handleIn!.y).toBeCloseTo(-p.handleOut!.y, 6)
  })

  it('removes handles from a smooth point', () => {
    const points = [pt(0, 0), pt(50, 0, { x: -10, y: 0 }, { x: 10, y: 0 }), pt(100, 50)]
    const next = toggleSmooth(points, 1)
    expect(next[1]!.handleIn).toBeNull()
    expect(next[1]!.handleOut).toBeNull()
  })
})

describe('mirrorHandle', () => {
  it('keeps the opposite handle collinear and equal length', () => {
    const points = [pt(50, 50, { x: -10, y: 0 }, { x: 10, y: 0 })]
    const next = mirrorHandle(points, 0, 'out', { x: 80, y: 70 }, false)
    const p = next[0]!
    expect(p.handleOut).toEqual({ x: 30, y: 20 })
    expect(p.handleIn).toEqual({ x: -30, y: -20 })
  })

  it('alt breaks the symmetry', () => {
    const points = [pt(50, 50, { x: -10, y: 0 }, { x: 10, y: 0 })]
    const next = mirrorHandle(points, 0, 'out', { x: 80, y: 70 }, true)
    const p = next[0]!
    expect(p.handleOut).toEqual({ x: 30, y: 20 })
    expect(p.handleIn).toEqual({ x: -10, y: 0 })
  })

  it('creates the opposite handle when it was absent', () => {
    const points = [pt(50, 50, null, null)]
    const next = mirrorHandle(points, 0, 'in', { x: 30, y: 50 }, false)
    expect(next[0]!.handleIn).toEqual({ x: -20, y: 0 })
    expect(next[0]!.handleOut).toEqual({ x: 20, y: 0 })
  })
})

describe('nearestOnPath', () => {
  it('finds the segment and t closest to a point on a straight line', () => {
    const points = [pt(0, 0), pt(100, 0)]
    const hit = nearestOnPath(points, false, { x: 30, y: 2 }, 1)
    expect(hit.segment).toBe(0)
    expect(hit.t).toBeCloseTo(0.3, 2)
    expect(hit.distance).toBeCloseTo(2, 1)
  })

  it('considers the closing segment of a closed path', () => {
    const points = [pt(0, 0), pt(100, 0), pt(100, 100)]
    // Point near the closing edge (100,100)→(0,0): midpoint (50,50)
    const hit = nearestOnPath(points, true, { x: 50, y: 52 }, 1)
    expect(hit.segment).toBe(2)
    expect(hit.distance).toBeLessThan(3)
  })

  it('returns Infinity distance for fewer than two points', () => {
    expect(nearestOnPath([pt(0, 0)], false, { x: 0, y: 0 }, 1).distance).toBe(Infinity)
  })
})
