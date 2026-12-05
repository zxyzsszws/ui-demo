import { scaleNodeExtras } from '@/editor/kinds'
import { rotatePoint } from './geometry'
import type { NodeId, Rect, SceneNode, Vec2 } from './types'

export type HandleId =
  | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
  | 'rotate-nw' | 'rotate-ne' | 'rotate-se' | 'rotate-sw'

const CORNERS: HandleId[] = ['nw', 'ne', 'se', 'sw']
const SIDES: HandleId[] = ['n', 'e', 's', 'w']
const ROTATIONS: HandleId[] = ['rotate-nw', 'rotate-ne', 'rotate-se', 'rotate-sw']

/** Minimum node size after a resize; sizes never flip negative. */
const MIN_SIZE = 1

/**
 * Which handles the selection offers. Side handles do non-uniform scaling,
 * which shears rotated nodes and cannot be expressed for groups or mixed
 * selections, so those keep only the four corners (uniform) plus rotation.
 * A connector's geometry is derived from the nodes it joins, so it offers
 * no handles at all: only its two ends can be dragged.
 */
export function availableHandles(selection: SceneNode[]): HandleId[] {
  if (selection.length === 0) return []
  if (selection.some((n) => n.type === 'connector')) return []
  const uniformOnly =
    selection.length > 1 ||
    selection.some((n) => n.rotation !== 0 || n.type === 'group')
  const resize = uniformOnly ? CORNERS : [...CORNERS, ...SIDES].sort(handleOrder)
  return [...resize, ...ROTATIONS]
}

const ORDER: HandleId[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
function handleOrder(a: HandleId, b: HandleId): number {
  return ORDER.indexOf(a) - ORDER.indexOf(b)
}

/** Which edges of the box a resize handle moves. */
function edgesOf(handle: HandleId): { left: boolean; right: boolean; top: boolean; bottom: boolean } {
  return {
    left: handle.includes('w'),
    right: handle.includes('e'),
    top: handle.startsWith('n'),
    bottom: handle.startsWith('s'),
  }
}

type Patch = Partial<SceneNode> & Record<string, unknown>

/** Scale the visual extras: the stroke, plus whatever the node's kind declares. */
function scaleExtras(node: SceneNode, patch: Patch, sx: number, sy: number): void {
  const s = Math.max(sx, sy)
  if (node.stroke) {
    patch.stroke = {
      ...node.stroke,
      width: node.stroke.width * s,
      dash: node.stroke.dash ? node.stroke.dash.map((d) => d * s) : null,
    }
  }
  scaleNodeExtras(node, patch, s)
}

/**
 * Resize `nodes` inside `box` by dragging `handle` with world-space `delta`.
 *
 * The anchor is the opposite edge/corner (the box center with alt). Shift
 * keeps the box aspect ratio on corner handles. Sizes clamp at MIN_SIZE
 * instead of flipping. Every node's position and size scale with the box.
 * Returns per-node patches; group bounds are derived later by the store.
 */
export function applyResize(
  nodes: SceneNode[],
  box: Rect,
  handle: HandleId,
  delta: Vec2,
  opts: { shift: boolean; alt: boolean; scaleStroke: boolean },
): Map<NodeId, Patch> {
  const edges = edgesOf(handle)
  let left = box.x
  let right = box.x + box.width
  let top = box.y
  let bottom = box.y + box.height

  if (edges.left) left += delta.x
  if (edges.right) right += delta.x
  if (edges.top) top += delta.y
  if (edges.bottom) bottom += delta.y

  const isCorner = CORNERS.includes(handle)
  if (opts.shift && isCorner && box.width > 0 && box.height > 0) {
    // Uniform factor from the larger relative change, applied to both axes.
    const fx = (right - left) / box.width
    const fy = (bottom - top) / box.height
    const f = Math.abs(fx - 1) >= Math.abs(fy - 1) ? fx : fy
    const w = box.width * f
    const h = box.height * f
    if (edges.left) left = right - w
    else right = left + w
    if (edges.top) top = bottom - h
    else bottom = top + h
  }

  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  if (opts.alt) {
    // Mirror the moved edges about the center so it stays fixed.
    if (edges.left) right = 2 * cx - left
    if (edges.right) left = 2 * cx - right
    if (edges.top) bottom = 2 * cy - top
    if (edges.bottom) top = 2 * cy - bottom
  }

  // Clamp to the minimum size, keeping the anchored edge fixed.
  if (right - left < MIN_SIZE) {
    if (edges.left && !edges.right) left = right - MIN_SIZE
    else if (edges.right && !edges.left) right = left + MIN_SIZE
    else {
      const mid = (left + right) / 2
      left = mid - MIN_SIZE / 2
      right = mid + MIN_SIZE / 2
    }
  }
  if (bottom - top < MIN_SIZE) {
    if (edges.top && !edges.bottom) top = bottom - MIN_SIZE
    else if (edges.bottom && !edges.top) bottom = top + MIN_SIZE
    else {
      const mid = (top + bottom) / 2
      top = mid - MIN_SIZE / 2
      bottom = mid + MIN_SIZE / 2
    }
  }

  const newW = right - left
  const newH = bottom - top
  // A zero-size box has no scale to derive; grow from the minimum instead.
  const sx = box.width > 0 ? newW / box.width : newW / MIN_SIZE
  const sy = box.height > 0 ? newH / box.height : newH / MIN_SIZE

  const out = new Map<NodeId, Patch>()
  for (const node of nodes) {
    // Group bounds derive from children; connector ends derive from their nodes.
    if (node.type === 'group' || node.type === 'connector') continue
    const patch: Patch = {
      x: left + (node.x - box.x) * sx,
      y: top + (node.y - box.y) * sy,
      width: Math.max(MIN_SIZE, node.width * sx),
      height: Math.max(MIN_SIZE, node.height * sy),
    }
    if (opts.scaleStroke) scaleExtras(node, patch, sx, sy)
    out.set(node.id, patch)
  }
  return out
}

/** Snap an angle to the nearest multiple of 15°. */
function snap15(deg: number): number {
  return Math.round(deg / 15) * 15
}

/**
 * Rotate `nodes` by `deltaDeg` around `center`.
 *
 * A single leaf just gains the angle. Anything else (multi-selection, or a
 * group with its descendants) rotates each leaf's center position around the
 * shared center and adds the angle to the leaf; groups keep rotation 0
 * because their bounds are derived from children.
 */
export function applyRotate(
  nodes: SceneNode[],
  center: Vec2,
  deltaDeg: number,
  opts: { shift: boolean },
): Map<NodeId, Patch> {
  const out = new Map<NodeId, Patch>()
  const leaves = nodes.filter((n) => n.type !== 'group' && n.type !== 'connector')
  const single = nodes.length === 1 && leaves.length === 1

  for (const node of leaves) {
    const next = opts.shift ? snap15(node.rotation + deltaDeg) : node.rotation + deltaDeg
    const applied = next - node.rotation
    const patch: Patch = { rotation: next }
    if (!single) {
      const c = { x: node.x + node.width / 2, y: node.y + node.height / 2 }
      const moved = rotatePoint(c, center, applied)
      patch.x = moved.x - node.width / 2
      patch.y = moved.y - node.height / 2
    }
    out.set(node.id, patch)
  }
  for (const node of nodes) {
    if (node.type === 'group') out.set(node.id, { rotation: 0 })
  }
  return out
}

/**
 * Translate `nodes` by `delta` plus an optional snap adjustment. Groups are
 * skipped: moving a group means moving its children, and its bounds follow.
 */
export function applyMove(
  nodes: SceneNode[],
  delta: Vec2,
  opts: { snap: Vec2 | null },
): Map<NodeId, Patch> {
  const dx = delta.x + (opts.snap?.x ?? 0)
  const dy = delta.y + (opts.snap?.y ?? 0)
  const out = new Map<NodeId, Patch>()
  for (const node of nodes) {
    // Group bounds derive from children; connector ends derive from their nodes.
    if (node.type === 'group' || node.type === 'connector') continue
    out.set(node.id, { x: node.x + dx, y: node.y + dy })
  }
  return out
}
