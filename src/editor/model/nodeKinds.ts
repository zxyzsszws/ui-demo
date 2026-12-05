import { pathToSvgD } from './bezier'
import { connectorEndpoints } from './connector'
import { createConnector, createEllipse, createLine, createPath, createRect, createText } from './factory'
import type {
  ConnectorNode,
  Doc,
  EllipseNode,
  LineNode,
  NodeType,
  PathNode,
  RectNode,
  SceneNode,
  TextNode,
} from './types'

/**
 * The document a kind may need to resolve geometry. A connector derives its
 * endpoints from the nodes it is bound to, so it needs the whole document;
 * every other kind only needs its own node and ignores this.
 */
export type KindContext = { doc: Doc }

/**
 * One definition per leaf node kind. Every place that used to switch on
 * `node.type` — SVG export, import validation, creation, resize scaling —
 * reads from here instead, so adding a kind means adding one entry.
 */
export interface NodeKindDefinition<T extends SceneNode = SceneNode> {
  readonly type: T['type']
  /** Build the node with the factory defaults for this kind. */
  create: (partial: Partial<T> & { x: number; y: number }) => T
  /** The SVG element name this kind draws as. */
  readonly element: string
  /** The element's geometry attributes in world coordinates, e.g. `x="1" y="2"`. */
  geometryAttrs: (node: T, ctx: KindContext) => string
  /** Text content of the element, already escaped; most kinds have none. */
  content?: (node: T) => string
  /** Scale the kind's own numeric extras (corner radius, font size) by a resize factor. */
  scaleExtras?: (node: T, patch: Record<string, unknown>, factor: number) => void
}

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** Escape text content for inclusion in SVG markup. */
const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const TEXT_ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const

/** The x coordinate text anchors at, from the node's alignment. */
function textAnchorX(node: TextNode): number {
  return node.align === 'center'
    ? node.x + node.width / 2
    : node.align === 'right'
      ? node.x + node.width
      : node.x
}

/** Keeps each entry typed to its own node type while they share one dictionary. */
function defineKind<T extends SceneNode>(def: NodeKindDefinition<T>): NodeKindDefinition<T> {
  return def
}

const rect = defineKind<RectNode>({
  type: 'rect',
  create: createRect,
  element: 'rect',
  geometryAttrs: (node) =>
    `x="${n(node.x)}" y="${n(node.y)}" width="${n(node.width)}" height="${n(node.height)}" rx="${n(node.cornerRadius)}"`,
  scaleExtras: (node, patch, factor) => {
    patch.cornerRadius = node.cornerRadius * factor
  },
})

const ellipse = defineKind<EllipseNode>({
  type: 'ellipse',
  create: createEllipse,
  element: 'ellipse',
  geometryAttrs: (node) =>
    `cx="${n(node.x + node.width / 2)}" cy="${n(node.y + node.height / 2)}" rx="${n(node.width / 2)}" ry="${n(node.height / 2)}"`,
})

const line = defineKind<LineNode>({
  type: 'line',
  create: createLine,
  element: 'line',
  geometryAttrs: (node) => {
    const [x1, y1, x2, y2] = node.points
    return `x1="${n(node.x + x1)}" y1="${n(node.y + y1)}" x2="${n(node.x + x2)}" y2="${n(node.y + y2)}"`
  },
})

const path = defineKind<PathNode>({
  type: 'path',
  create: createPath,
  element: 'path',
  geometryAttrs: (node) => {
    // Shift the path data into world space by translating the anchors.
    const shifted = node.points.map((p) => ({ ...p, x: p.x + node.x, y: p.y + node.y }))
    return `d="${pathToSvgD(shifted, node.closed)}"`
  },
})

const text = defineKind<TextNode>({
  type: 'text',
  create: createText,
  element: 'text',
  geometryAttrs: (node) =>
    `x="${n(textAnchorX(node))}" y="${n(node.y)}" font-family="${esc(node.fontFamily)}" font-size="${n(node.fontSize)}" font-weight="${node.fontWeight}" text-anchor="${TEXT_ANCHOR[node.align]}" dominant-baseline="text-before-edge"`,
  content: (node) =>
    node.text
      .split('\n')
      .map((l, i) => `<tspan x="${n(textAnchorX(node))}"${i > 0 ? ' dy="1em"' : ''}>${esc(l)}</tspan>`)
      .join(''),
  scaleExtras: (node, patch, factor) => {
    patch.fontSize = node.fontSize * factor
  },
})

const connector = defineKind<ConnectorNode>({
  type: 'connector',
  create: createConnector,
  element: 'line',
  geometryAttrs: (node, ctx) => {
    // Endpoints are derived from the bound nodes; a dangling bound node draws
    // nothing, and the store drops such connectors on the next change.
    const ends = connectorEndpoints(node.from, node.to, ctx.doc.nodes)
    if (!ends) return 'x1="0" y1="0" x2="0" y2="0"'
    const [a, b] = ends
    return `x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}"`
  },
})

/** Every leaf kind, keyed by type. A new kind must be added here. */
export const NODE_KINDS = { rect, ellipse, line, path, text, connector } as const
export type LeafType = keyof typeof NODE_KINDS

/** The leaf kinds that have a registry entry. */
export const LEAF_TYPES = Object.keys(NODE_KINDS) as LeafType[]

/** Every node type, group included, for import validation. */
export const NODE_TYPES: readonly NodeType[] = [...LEAF_TYPES, 'group']

/** Whether a value names a node type this build understands. */
export function isNodeType(value: unknown): value is NodeType {
  return typeof value === 'string' && (NODE_TYPES as readonly string[]).includes(value)
}

/** The definition for a leaf node's type. */
export function kindOf<T extends LeafType>(type: T): (typeof NODE_KINDS)[T] {
  return NODE_KINDS[type]
}

/** Create a leaf node of `type` through its registry entry. */
export function createNode(
  type: LeafType,
  partial: { x: number; y: number } & Record<string, unknown>,
): SceneNode {
  const def = NODE_KINDS[type] as NodeKindDefinition
  return def.create(partial as never)
}

/** SVG geometry attributes for a leaf node, in world coordinates. */
export function nodeGeometrySvg(
  node: Exclude<SceneNode, { type: 'group' }>,
  ctx: KindContext,
): string {
  return (NODE_KINDS[node.type] as NodeKindDefinition).geometryAttrs(node, ctx)
}

/** The element name and content a leaf node exports as. */
export function nodeElement(node: Exclude<SceneNode, { type: 'group' }>): {
  element: string
  content: string
} {
  const def = NODE_KINDS[node.type] as NodeKindDefinition
  return { element: def.element, content: def.content?.(node) ?? '' }
}

/** Scale a node's kind-specific extras into `patch`, if the kind has any. */
export function scaleNodeExtras(
  node: SceneNode,
  patch: Record<string, unknown>,
  factor: number,
): void {
  if (node.type === 'group') return
  const def = NODE_KINDS[node.type] as NodeKindDefinition
  def.scaleExtras?.(node, patch, factor)
}
