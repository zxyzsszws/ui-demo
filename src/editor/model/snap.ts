import type { Rect, Vec2 } from './types'

/** A smart guide line: axis 'x' is a vertical line at x=position spanning y from..to. */
export interface Guide {
  axis: 'x' | 'y'
  position: number
  from: number
  to: number
}

/** Snap threshold in screen pixels; divided by zoom for world units. */
const THRESHOLD_PX = 8

/** The three snap lines of a box on one axis: start, center, end. */
function lines(r: Rect, axis: 'x' | 'y'): number[] {
  const start = axis === 'x' ? r.x : r.y
  const size = axis === 'x' ? r.width : r.height
  return [start, start + size / 2, start + size]
}

/**
 * Find the best snap adjustment for `moving` against `candidates`.
 *
 * Every pair of the six lines (left/center/right × top/middle/bottom) is
 * compared; a pair within 8 screen pixels (8/zoom world units) snaps. Each
 * axis keeps only its nearest match. The returned guides span both boxes so
 * the line visibly connects them. Linear scan — fine at this scale (spec §9).
 */
export function computeSnap(
  moving: Rect,
  candidates: Rect[],
  zoom: number,
): { delta: Vec2; guides: Guide[] } {
  const threshold = THRESHOLD_PX / zoom
  const delta: Vec2 = { x: 0, y: 0 }
  const guides: Guide[] = []

  for (const axis of ['x', 'y'] as const) {
    let best: { diff: number; position: number; candidate: Rect } | null = null
    for (const cand of candidates) {
      for (const m of lines(moving, axis)) {
        for (const c of lines(cand, axis)) {
          const diff = c - m
          if (Math.abs(diff) > threshold) continue
          if (!best || Math.abs(diff) < Math.abs(best.diff)) {
            best = { diff, position: c, candidate: cand }
          }
        }
      }
    }
    if (!best) continue
    if (axis === 'x') delta.x = best.diff
    else delta.y = best.diff
    // Span the guide across both boxes on the other axis.
    const otherStart = axis === 'x' ? Math.min(moving.y, best.candidate.y) : Math.min(moving.x, best.candidate.x)
    const otherEnd =
      axis === 'x'
        ? Math.max(moving.y + moving.height, best.candidate.y + best.candidate.height)
        : Math.max(moving.x + moving.width, best.candidate.x + best.candidate.width)
    guides.push({ axis, position: best.position, from: otherStart, to: otherEnd })
  }

  return { delta, guides }
}
