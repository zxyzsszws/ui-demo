import { normalizeRect } from './geometry'
import type { Rect, Vec2 } from './types'

/**
 * The rectangle a shape drag describes.
 *
 * Plain: normalized corner-to-corner. Shift: square with the larger side,
 * anchored at the start corner. Alt: grown symmetrically around the start
 * point. Both together: a centered square.
 */
export function rectFromDrag(
  start: Vec2,
  end: Vec2,
  opts: { shift: boolean; alt: boolean },
): Rect {
  let dx = end.x - start.x
  let dy = end.y - start.y
  if (opts.shift) {
    const side = Math.max(Math.abs(dx), Math.abs(dy))
    dx = Math.sign(dx || 1) * side
    dy = Math.sign(dy || 1) * side
  }
  if (opts.alt) {
    return normalizeRect(
      { x: start.x - dx, y: start.y - dy },
      { x: start.x + dx, y: start.y + dy },
    )
  }
  return normalizeRect(start, { x: start.x + dx, y: start.y + dy })
}

/**
 * The endpoints of a line drag in world coordinates. With shift the angle
 * snaps to the nearest multiple of 15°, keeping the dragged length.
 */
export function lineFromDrag(
  start: Vec2,
  end: Vec2,
  opts: { shift: boolean },
): [number, number, number, number] {
  if (!opts.shift) return [start.x, start.y, end.x, end.y]
  const dx = end.x - start.x
  const dy = end.y - start.y
  const len = Math.hypot(dx, dy)
  if (len === 0) return [start.x, start.y, start.x, start.y]
  const step = Math.PI / 12
  const angle = Math.round(Math.atan2(dy, dx) / step) * step
  return [start.x, start.y, start.x + len * Math.cos(angle), start.y + len * Math.sin(angle)]
}
