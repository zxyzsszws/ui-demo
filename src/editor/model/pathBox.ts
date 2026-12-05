import { rotatePoint } from './geometry'
import type { PathPoint, Rect } from './types'

/**
 * Path anchors are stored relative to the node box's top-left corner, the same
 * local space every other node is drawn in. Tools work in world coordinates,
 * so this is the single place the two spaces meet.
 *
 * A node is drawn as `translate(x y) rotate(angle w/2 h/2)`, so the rotation
 * pivot is the centre of its own box. Re-anchoring changes x/y/width/height
 * and therefore moves the pivot. Working out the new origin from the pivot
 * keeps every anchor exactly where it already was on the canvas.
 */

/** A world position in the node's unrotated local space (origin at the box corner). */
function worldToLocal(world: PathPoint, box: Rect, rotation: number): PathPoint {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const p = rotatePoint({ x: world.x, y: world.y }, center, -rotation)
  return { ...world, x: p.x - box.x, y: p.y - box.y }
}

/**
 * Re-anchor a path: the anchors arrive as world positions, `box` is the node's
 * current box and `rotation` its current angle. Returns the box tightened
 * around all anchors and the anchors re-expressed relative to that box's
 * origin. Every anchor keeps the world position it already had; handles are
 * anchor-relative, so they carry over unchanged.
 */
export function fitPathBox(
  box: Rect,
  worldPoints: PathPoint[],
  rotation = 0,
): { box: Rect; points: PathPoint[] } {
  if (worldPoints.length === 0) return { box, points: [] }

  const local = worldPoints.map((p) => worldToLocal(p, box, rotation))
  const xs = local.map((p) => p.x)
  const ys = local.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const width = maxX - minX
  const height = maxY - minY

  // The new box centre, in the old local frame, has to move by d for the
  // rotated placement to land on the same world positions.
  const d = { x: (minX + maxX) / 2 - box.width / 2, y: (minY + maxY) / 2 - box.height / 2 }
  const oldCenter = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const shift = rotatePoint({ x: d.x, y: d.y }, { x: 0, y: 0 }, rotation)
  const center = { x: oldCenter.x + shift.x, y: oldCenter.y + shift.y }

  return {
    box: { x: center.x - width / 2, y: center.y - height / 2, width, height },
    points: local.map((p) => ({ ...p, x: p.x - minX, y: p.y - minY })),
  }
}
