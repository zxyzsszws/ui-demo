import type { PathPoint, Vec2 } from './types'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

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
