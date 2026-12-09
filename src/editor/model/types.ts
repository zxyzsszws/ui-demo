export type NodeId = string

/**
 * The flowchart shapes the palette offers.
 *
 * Each one is a plain shape node: the base fields plus its type, with the
 * outline drawn by the kind registry (see `model/shapes.ts`).
 */
export type ShapeType =
  | 'roundRect'
  | 'diamond'
  | 'parallelogram'
  | 'trapezoid'
  | 'hexagon'
  | 'prepare'
  | 'cylinder'
  | 'document'
  | 'card'
  | 'manualInput'
  | 'storage'
  | 'display'

export type NodeType =
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'path'
  | 'text'
  | 'group'
  | 'connector'
  | ShapeType

export const ROOT = 'root'
export type ParentId = NodeId | typeof ROOT

export type Vec2 = { x: number; y: number }
export type Rect = { x: number; y: number; width: number; height: number }

export type Paint = { type: 'solid'; color: string; opacity: number }

export type Stroke = {
  color: string
  width: number
  opacity: number
  dash: number[] | null
  cap: 'butt' | 'round' | 'square'
  join: 'miter' | 'round' | 'bevel'
}

export type PathPoint = {
  x: number
  y: number
  handleIn: Vec2 | null
  handleOut: Vec2 | null
}

export interface BaseNode {
  id: NodeId
  type: NodeType
  parentId: NodeId | null
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  visible: boolean
  locked: boolean
  fill: Paint | null
  stroke: Stroke | null
  /** Text drawn inside the shape, centred in its box; only kinds that declare it use it. */
  label?: NodeLabel
}

/** The text inside a shape: wrapped to the shape's width, centred, clipped to its height. */
export interface NodeLabel {
  text: string
  fontSize: number
  /** Explicit colour; null picks black or white by contrast with the fill. */
  color: string | null
}

export interface RectNode extends BaseNode {
  type: 'rect'
  cornerRadius: number
}

export interface EllipseNode extends BaseNode {
  type: 'ellipse'
}

/** A flowchart shape node: the base fields and its type, nothing more. */
export interface ShapeNode<T extends ShapeType> extends BaseNode {
  type: T
}

export interface LineNode extends BaseNode {
  type: 'line'
  points: [number, number, number, number]
}

export interface PathNode extends BaseNode {
  type: 'path'
  points: PathPoint[]
  closed: boolean
}

export type TextAlign = 'left' | 'center' | 'right'

export interface TextNode extends BaseNode {
  type: 'text'
  text: string
  fontSize: number
  fontFamily: string
  fontWeight: number
  align: TextAlign
  lineHeight: number
  autoWidth: boolean
}

export interface GroupNode extends BaseNode {
  type: 'group'
}

/** The edges of a node box a connector end can attach to. */
export type AnchorSide = 'top' | 'right' | 'bottom' | 'left'

/**
 * One end of a connector. `nodeId`/`side` are the binding and the source of
 * truth; `x`/`y` is the world position, kept in sync with the bound node on
 * every document change so rendering never needs the document.
 */
export interface ConnectorEnd {
  /** The node this end is attached to; null when the end floats. */
  nodeId: NodeId | null
  /** Which edge midpoint of that node; null when the end floats. */
  side: AnchorSide | null
  x: number
  y: number
}

export type ConnectorArrow = 'none' | 'end' | 'both'

/** How the line between the two ends is drawn. */
export type ConnectorCurve = 'straight' | 'curved'

export interface ConnectorNode extends BaseNode {
  type: 'connector'
  from: ConnectorEnd
  to: ConnectorEnd
  arrow: ConnectorArrow
  curve: ConnectorCurve
}

export type SceneNode =
  | RectNode
  | EllipseNode
  | LineNode
  | PathNode
  | TextNode
  | GroupNode
  | ConnectorNode
  | { [K in ShapeType]: ShapeNode<K> }[ShapeType]

export interface Doc {
  nodes: Record<NodeId, SceneNode>
  childrenByParent: Record<ParentId, NodeId[]>
  pageBounds?: { width: number; height: number }
}

export function emptyDoc(): Doc {
  return { nodes: {}, childrenByParent: { [ROOT]: [] } }
}
