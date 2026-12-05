import { rotatePoint } from './geometry'
import type { ConnectorEnd, ConnectorSide, NodeId, SceneNode, Vec2 } from './types'

/** The four edges a connector can attach to, in the order the UI offers them. */
export const SIDES: readonly ConnectorSide[] = ['top', 'right', 'bottom', 'left']

/** A node that can be connected to: its box and, when rotated, its angle. */
type ConnectableNode = Pick<SceneNode, 'x' | 'y' | 'width' | 'height'> & { rotation?: number }

/** The middle of one side of a box, in world coordinates, rotation included. */
export function sideMidpoint(box: ConnectableNode, side: ConnectorSide): Vec2 {
  const { x, y, width, height } = box
  const local: Vec2 =
    side === 'top'
      ? { x: x + width / 2, y }
      : side === 'right'
        ? { x: x + width, y: y + height / 2 }
        : side === 'bottom'
          ? { x: x + width / 2, y: y + height }
          : { x, y: y + height / 2 }
  const rotation = box.rotation ?? 0
  if (!rotation) return local
  const center = { x: x + width / 2, y: y + height / 2 }
  return rotatePoint(local, center, rotation)
}

/** The side of the box whose midpoint is closest to `point`. */
export function nearestSide(box: ConnectableNode, point: Vec2): ConnectorSide {
  let best: ConnectorSide = 'top'
  let bestDistance = Infinity
  for (const side of SIDES) {
    const mid = sideMidpoint(box, side)
    const d = Math.hypot(mid.x - point.x, mid.y - point.y)
    if (d < bestDistance) {
      bestDistance = d
      best = side
    }
  }
  return best
}

/** Resolve one end to a world point, or null when its node is gone. */
function resolveEnd(end: ConnectorEnd, nodes: Record<NodeId, ConnectableNode>): Vec2 | null {
  if ('point' in end) return end.point
  const node = nodes[end.nodeId]
  return node ? sideMidpoint(node, end.side) : null
}

/**
 * The world-space endpoints of a connector, in order. Null when either bound
 * node no longer exists, which is the signal to drop the connector.
 */
export function connectorEndpoints(
  from: ConnectorEnd,
  to: ConnectorEnd,
  nodes: Record<NodeId, ConnectableNode>,
): [Vec2, Vec2] | null {
  const start = resolveEnd(from, nodes)
  const end = resolveEnd(to, nodes)
  if (!start || !end) return null
  return [start, end]
}

/** Arrow head length in world units, sized from the stroke width. */
export function arrowLength(strokeWidth: number): number {
  return Math.max(8, strokeWidth * 4)
}

/**
 * A triangular head at `tip`, pointing away from `from`, as an SVG path.
 * Shared by the canvas renderer and the exporter so both draw the same head.
 */
export function arrowHeadPath(tip: Vec2, from: Vec2, size: number): string {
  const round = (v: number): string => String(Math.round(v * 1000) / 1000)
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x)
  const bx = tip.x - Math.cos(angle) * size
  const by = tip.y - Math.sin(angle) * size
  const nx = Math.cos(angle + Math.PI / 2) * size * 0.45
  const ny = Math.sin(angle + Math.PI / 2) * size * 0.45
  return `M ${round(tip.x)} ${round(tip.y)} L ${round(bx + nx)} ${round(by + ny)} L ${round(bx - nx)} ${round(by - ny)} Z`
}
