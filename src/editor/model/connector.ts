import { rotatePoint } from './geometry'
import type {
  AnchorSide,
  ConnectorEnd,
  ConnectorNode,
  Doc,
  Rect,
  SceneNode,
  Vec2,
} from './types'

/** The edges a connector end can attach to, in the order the anchors are drawn. */
export const SIDES: readonly AnchorSide[] = ['top', 'right', 'bottom', 'left']

/**
 * The edge midpoints of a node box in world space. Rotation is applied about
 * the box centre, so a rotated node still offers the midpoints it actually
 * shows on the canvas.
 */
export function sidePoints(node: SceneNode): Record<AnchorSide, Vec2> {
  const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 }
  const points: Record<AnchorSide, Vec2> = {
    top: { x: center.x, y: node.y },
    right: { x: node.x + node.width, y: center.y },
    bottom: { x: center.x, y: node.y + node.height },
    left: { x: node.x, y: center.y },
  }
  if (!node.rotation) return points
  return {
    top: rotatePoint(points.top, center, node.rotation),
    right: rotatePoint(points.right, center, node.rotation),
    bottom: rotatePoint(points.bottom, center, node.rotation),
    left: rotatePoint(points.left, center, node.rotation),
  }
}

/** The edge whose midpoint is nearest to `at`. */
export function nearestSide(node: SceneNode, at: Vec2): AnchorSide {
  const points = sidePoints(node)
  let best: AnchorSide = 'top'
  let bestDistance = Infinity
  for (const side of SIDES) {
    const p = points[side]
    const distance = Math.hypot(p.x - at.x, p.y - at.y)
    if (distance < bestDistance) {
      best = side
      bestDistance = distance
    }
  }
  return best
}

/** An end attached to `node` on the edge nearest to `at`. */
export function bindEnd(node: SceneNode, at: Vec2): ConnectorEnd {
  const side = nearestSide(node, at)
  const p = sidePoints(node)[side]
  return { nodeId: node.id, side, x: p.x, y: p.y }
}

/** An end floating at `at`. */
export function freeEnd(at: Vec2): ConnectorEnd {
  return { nodeId: null, side: null, x: at.x, y: at.y }
}

/** Whether a node can hold a connector end. */
export function isBindable(node: SceneNode | undefined): node is SceneNode {
  return node !== undefined && node.type !== 'connector'
}

/**
 * Where an end sits in world space. Bound ends have their x/y refreshed from
 * the node they are attached to on every document change (see syncConnectors),
 * so nothing here needs the document.
 */
export function endPosition(end: ConnectorEnd): Vec2 {
  return { x: end.x, y: end.y }
}

/** Both endpoints of a connector, in world space. */
export function connectorPoints(node: ConnectorNode): [Vec2, Vec2] {
  return [endPosition(node.from), endPosition(node.to)]
}

/** The box that tightly holds both endpoints. */
export function connectorBox(node: ConnectorNode): Rect {
  const [a, b] = connectorPoints(node)
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  }
}

/**
 * Re-derive every connector: resolve each bound end against the node it is
 * attached to, then tighten the node box around the two endpoints. Runs after
 * every document mutation, so moving, resizing or rotating a shape moves the
 * connectors attached to it. A connector never rotates.
 */
export function syncConnectors(doc: Doc): void {
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'connector') continue
    for (const end of [node.from, node.to]) {
      const target = end.nodeId ? doc.nodes[end.nodeId] : undefined
      // A floating end (or one whose node is gone) keeps its stored position.
      if (!target || !end.side) continue
      const p = sidePoints(target)[end.side]
      end.x = p.x
      end.y = p.y
    }
    const box = connectorBox(node)
    node.x = box.x
    node.y = box.y
    node.width = box.width
    node.height = box.height
    node.rotation = 0
  }
}

/** The connectors that would lose an end if any of `ids` disappeared. */
export function connectorsBoundTo(doc: Doc, ids: ReadonlySet<string>): string[] {
  const out: string[] = []
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== 'connector') continue
    const from = node.from.nodeId
    const to = node.to.nodeId
    if ((from && ids.has(from)) || (to && ids.has(to))) out.push(node.id)
  }
  return out
}
