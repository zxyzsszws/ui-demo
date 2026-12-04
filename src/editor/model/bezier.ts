import type { PathPoint, Vec2 } from './types'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

/**
 * de Casteljau split of the cubic p0→c0→c1→p1 at t. Returns [leftEnd,
 * rightStart]: two anchors at the split point, leftEnd carrying the incoming
 * handle and rightStart the outgoing one. `c0`/`c1` are absolute control
 * points. The caller keeps p0's out-handle as lerp(p0,c0,t) and p1's
 * in-handle as lerp(c1,p1,t).
 */
export function splitCubic(
  p0: PathPoint,
  c0: Vec2,
  c1: Vec2,
  p1: PathPoint,
  t: number,
): [PathPoint, PathPoint] {
  const a = lerp(p0, c0, t)
  const b = lerp(c0, c1, t)
  const c = lerp(c1, p1, t)
  const d = lerp(a, b, t)
  const e = lerp(b, c, t)
  const m = lerp(d, e, t)
  const leftEnd: PathPoint = {
    x: m.x,
    y: m.y,
    handleIn: { x: d.x - m.x, y: d.y - m.y },
    handleOut: null,
  }
  const rightStart: PathPoint = {
    x: m.x,
    y: m.y,
    handleIn: null,
    handleOut: { x: e.x - m.x, y: e.y - m.y },
  }
  return [leftEnd, rightStart]
}

/** Absolute control points of the segment a→b (anchor position when no handle). */
function segControls(a: PathPoint, b: PathPoint): [Vec2, Vec2] {
  return [
    a.handleOut ? { x: a.x + a.handleOut.x, y: a.y + a.handleOut.y } : { x: a.x, y: a.y },
    b.handleIn ? { x: b.x + b.handleIn.x, y: b.y + b.handleIn.y } : { x: b.x, y: b.y },
  ]
}

/**
 * Insert an anchor into segment `segment` at parameter t, splitting the
 * curve so the path shape is unchanged. Straight segments get a corner point.
 */
export function insertAnchor(points: PathPoint[], segment: number, t: number): PathPoint[] {
  const a = points[segment]
  const b = points[(segment + 1) % points.length]
  if (!a || !b) return points
  const [c0, c1] = segControls(a, b)
  const [leftEnd, rightStart] = splitCubic(a, c0, c1, b, t)
  const mid: PathPoint = {
    x: leftEnd.x,
    y: leftEnd.y,
    handleIn: leftEnd.handleIn,
    handleOut: rightStart.handleOut,
  }
  const next = [...points]
  const straight = !a.handleOut && !b.handleIn
  if (straight) {
    // On a straight segment the point is the linear interpolation, not the
    // cubic midpoint of degenerate controls.
    const lin = lerp(a, b, t)
    next.splice(segment + 1, 0, { x: lin.x, y: lin.y, handleIn: null, handleOut: null })
  } else {
    next[segment] = { ...a, handleOut: { x: lerp(a, c0, t).x - a.x, y: lerp(a, c0, t).y - a.y } }
    next[(segment + 1) % points.length] = {
      ...b,
      handleIn: { x: lerp(c1, b, t).x - b.x, y: lerp(c1, b, t).y - b.y },
    }
    next.splice(segment + 1, 0, mid)
  }
  return next
}

/** Remove the anchors at the given indices, keeping order. */
export function deleteAnchors(points: PathPoint[], indices: number[]): PathPoint[] {
  const drop = new Set(indices)
  return points.filter((_, i) => !drop.has(i))
}

/**
 * Toggle a point between corner and smooth. Smoothing adds mirrored handles
 * along the direction of its neighbours; un-smoothing removes both handles.
 */
export function toggleSmooth(points: PathPoint[], index: number): PathPoint[] {
  const p = points[index]
  if (!p) return points
  const next = [...points]
  if (p.handleIn || p.handleOut) {
    next[index] = { ...p, handleIn: null, handleOut: null }
    return next
  }
  const prev = points[index - 1] ?? points[points.length - 1]
  const after = points[index + 1] ?? points[0]
  let dir: Vec2 = { x: 1, y: 0 }
  if (prev && after && (prev.x !== after.x || prev.y !== after.y)) {
    dir = { x: after.x - prev.x, y: after.y - prev.y }
  }
  const len = Math.hypot(dir.x, dir.y) || 1
  const reach = Math.min(
    prev ? Math.hypot(p.x - prev.x, p.y - prev.y) : 20,
    after ? Math.hypot(after.x - p.x, after.y - p.y) : 20,
  ) / 3
  const h = { x: (dir.x / len) * reach, y: (dir.y / len) * reach }
  next[index] = { ...p, handleIn: { x: -h.x, y: -h.y }, handleOut: h }
  return next
}

/**
 * Move one handle to the absolute point `next`, mirroring the opposite
 * handle (collinear, equal length) unless `breakSymmetry` (Alt) is held.
 */
export function mirrorHandle(
  points: PathPoint[],
  index: number,
  which: 'in' | 'out',
  next: Vec2,
  breakSymmetry: boolean,
): PathPoint[] {
  const p = points[index]
  if (!p) return points
  const rel = { x: next.x - p.x, y: next.y - p.y }
  const mirror = { x: -rel.x || 0, y: -rel.y || 0 }
  const updated: PathPoint = { ...p }
  if (which === 'out') {
    updated.handleOut = rel
    if (!breakSymmetry) updated.handleIn = mirror
  } else {
    updated.handleIn = rel
    if (!breakSymmetry) updated.handleOut = mirror
  }
  const out = [...points]
  out[index] = updated
  return out
}

/** Sample the segment a→b at t: a line when neither handle exists, cubic otherwise. */
function sampleSeg(a: PathPoint, b: PathPoint, t: number): Vec2 {
  if (!a.handleOut && !b.handleIn) return lerp(a, b, t)
  const [c0, c1] = segControls(a, b)
  const u = 1 - t
  return {
    x: u * u * u * a.x + 3 * u * u * t * c0.x + 3 * u * t * t * c1.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c0.y + 3 * u * t * t * c1.y + t * t * t * b.y,
  }
}

/**
 * The closest point on the path to `p`: segment index, parameter t and
 * distance in world units. Scans each segment at a resolution that keeps
 * samples about one screen pixel apart, then refines locally.
 */
export function nearestOnPath(
  points: PathPoint[],
  closed: boolean,
  p: Vec2,
  zoom: number,
): { segment: number; t: number; distance: number } {
  if (points.length < 2) return { segment: -1, t: 0, distance: Infinity }
  const segments = closed ? points.length : points.length - 1
  let best = { segment: 0, t: 0, distance: Infinity }
  for (let s = 0; s < segments; s++) {
    const a = points[s]!
    const b = points[(s + 1) % points.length]!
    const rough = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * zoom))
    const steps = Math.min(rough, 256)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const q = sampleSeg(a, b, t)
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (d < best.distance) best = { segment: s, t, distance: d }
    }
  }
  // Refine around the best sample with a fine local scan.
  const a = points[best.segment]!
  const b = points[(best.segment + 1) % points.length]!
  const span = 1 / Math.min(256, Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * zoom)))
  for (let i = -100; i <= 100; i++) {
    const t = Math.min(1, Math.max(0, best.t + (i / 100) * span))
    const q = sampleSeg(a, b, t)
    const d = Math.hypot(q.x - p.x, q.y - p.y)
    if (d < best.distance) best = { segment: best.segment, t, distance: d }
  }
  return best
}

/** Absolute position of a handle, or null when the handle is absent. */
export function handleAbs(p: PathPoint, which: 'in' | 'out'): Vec2 | null {
  const h = which === 'in' ? p.handleIn : p.handleOut
  return h ? { x: p.x + h.x, y: p.y + h.y } : null
}

/**
 * SVG path data for the points. Handles are stored relative to their anchor,
 * so a segment becomes a cubic when either end contributes a handle, and a
 * straight line otherwise.
 *
 * A closed path is joined back to its first point: with a curve when the last
 * point's out-handle or the first point's in-handle exists, otherwise with Z
 * alone (Z already draws the straight line back to the start).
 */
export function pathToSvgD(points: PathPoint[], closed: boolean): string {
  if (points.length < 2) return ''
  const first = points[0]!
  const parts: string[] = [`M ${n(first.x)} ${n(first.y)}`]
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!
    const cur = points[i]!
    const out = handleAbs(prev, 'out')
    const inn = handleAbs(cur, 'in')
    if (out || inn) {
      const c1 = out ?? { x: prev.x, y: prev.y }
      const c2 = inn ?? { x: cur.x, y: cur.y }
      parts.push(`C ${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(cur.x)} ${n(cur.y)}`)
    } else {
      parts.push(`L ${n(cur.x)} ${n(cur.y)}`)
    }
  }
  if (closed) {
    const last = points[points.length - 1]!
    const out = handleAbs(last, 'out')
    const inn = handleAbs(first, 'in')
    if (out || inn) {
      const c1 = out ?? { x: last.x, y: last.y }
      const c2 = inn ?? { x: first.x, y: first.y }
      parts.push(`C ${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(first.x)} ${n(first.y)}`)
    }
    parts.push('Z')
  }
  return parts.join(' ')
}
