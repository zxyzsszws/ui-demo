import { KINDS } from '@/editor/kinds'
import type {
  ConnectorNode,
  EllipseNode,
  GroupNode,
  LineNode,
  PathNode,
  RectNode,
  TextNode,
} from './types'

/**
 * The typed creation API over the kind registry: one wrapper per kind, so
 * callers keep the concise `createRect({ x, y })` form while every default
 * lives in the registry entry.
 */

export function createRect(partial: Partial<RectNode> & { x: number; y: number }): RectNode {
  return KINDS.rect.create(partial)
}

export function createEllipse(
  partial: Partial<EllipseNode> & { x: number; y: number },
): EllipseNode {
  return KINDS.ellipse.create(partial)
}

export function createLine(partial: Partial<LineNode> & { x: number; y: number }): LineNode {
  return KINDS.line.create(partial)
}

export function createPath(partial: Partial<PathNode> & { x: number; y: number }): PathNode {
  return KINDS.path.create(partial)
}

export function createText(partial: Partial<TextNode> & { x: number; y: number }): TextNode {
  return KINDS.text.create(partial)
}

export function createGroup(partial: Partial<GroupNode> & { x: number; y: number }): GroupNode {
  return KINDS.group.create(partial)
}

export function createConnector(
  partial: Partial<ConnectorNode> & { x: number; y: number },
): ConnectorNode {
  return KINDS.connector.create(partial)
}
