import { KINDS } from '@/editor/kinds'
import type {
  ConnectorNode,
  EllipseNode,
  GroupNode,
  LineNode,
  PathNode,
  RectNode,
  ShapeNode,
  ShapeType,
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

/** A rounded rectangle: the flowchart's start and end symbol. */
export function createRoundRect(
  partial: Partial<ShapeNode<'roundRect'>> & { x: number; y: number },
): ShapeNode<'roundRect'> {
  return KINDS.roundRect.create(partial)
}

/** A diamond: the flowchart's decision symbol. */
export function createDiamond(
  partial: Partial<ShapeNode<'diamond'>> & { x: number; y: number },
): ShapeNode<'diamond'> {
  return KINDS.diamond.create(partial)
}

/** A parallelogram: the flowchart's input and output symbol. */
export function createParallelogram(
  partial: Partial<ShapeNode<'parallelogram'>> & { x: number; y: number },
): ShapeNode<'parallelogram'> {
  return KINDS.parallelogram.create(partial)
}

/** A trapezoid: the flowchart's manual operation symbol. */
export function createTrapezoid(
  partial: Partial<ShapeNode<'trapezoid'>> & { x: number; y: number },
): ShapeNode<'trapezoid'> {
  return KINDS.trapezoid.create(partial)
}

/** A hexagon: the flowchart's preparation symbol. */
export function createHexagon(
  partial: Partial<ShapeNode<'hexagon'>> & { x: number; y: number },
): ShapeNode<'hexagon'> {
  return KINDS.hexagon.create(partial)
}

/** An uneven hexagon: the flowchart's preparation symbol. */
export function createPrepare(
  partial: Partial<ShapeNode<'prepare'>> & { x: number; y: number },
): ShapeNode<'prepare'> {
  return KINDS.prepare.create(partial)
}

/** A cylinder: the flowchart's database symbol. */
export function createCylinder(
  partial: Partial<ShapeNode<'cylinder'>> & { x: number; y: number },
): ShapeNode<'cylinder'> {
  return KINDS.cylinder.create(partial)
}

/** A page with a wavy bottom: the flowchart's document symbol. */
export function createDocument(
  partial: Partial<ShapeNode<'document'>> & { x: number; y: number },
): ShapeNode<'document'> {
  return KINDS.document.create(partial)
}

/** A rectangle with a folded corner: the flowchart's card symbol. */
export function createCard(
  partial: Partial<ShapeNode<'card'>> & { x: number; y: number },
): ShapeNode<'card'> {
  return KINDS.card.create(partial)
}

/** A rectangle with a slanted left edge: the flowchart's manual input symbol. */
export function createManualInput(
  partial: Partial<ShapeNode<'manualInput'>> & { x: number; y: number },
): ShapeNode<'manualInput'> {
  return KINDS.manualInput.create(partial)
}

/** A rectangle split in two: the flowchart's stored data symbol. */
export function createStorage(
  partial: Partial<ShapeNode<'storage'>> & { x: number; y: number },
): ShapeNode<'storage'> {
  return KINDS.storage.create(partial)
}

/** A rectangle with a wavy top: the flowchart's display symbol. */
export function createDisplay(
  partial: Partial<ShapeNode<'display'>> & { x: number; y: number },
): ShapeNode<'display'> {
  return KINDS.display.create(partial)
}

/**
 * Create any flowchart shape from the registry.
 *
 * The shape kinds share one creation path, so a caller that only knows the
 * kind at runtime — the shape tool, the palette — does not need a switch.
 */
export function createShape<K extends ShapeType>(
  kind: K,
  partial: Partial<ShapeNode<K>> & { x: number; y: number },
): ShapeNode<K> {
  const create = KINDS[kind].create as unknown as (
    p: Partial<ShapeNode<K>> & { x: number; y: number },
  ) => ShapeNode<K>
  return create(partial)
}
