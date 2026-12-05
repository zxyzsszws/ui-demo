export type NodeId = string

export type NodeType = 'rect' | 'ellipse' | 'line' | 'path' | 'text' | 'connector' | 'group'

export const ROOT = 'root'
export type ParentId = NodeId | typeof ROOT

export type Vec2 = { x: number; y: number }
export type Rect = { x: number; y: number; width: number; height: number }

export type Paint = { type: 'solid'; color: string; opacity: number }

/**
 * Text carried inside a shape and drawn at its centre. It is a property of the
 * node rather than a child, so clicking the shape always selects the shape.
 * `color: 'auto'` picks black or white from the fill for contrast.
 */
export interface TextLabel {
  text: string
  fontSize: number
  color: string
}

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
  /** Text drawn inside the shape, centred; absent when the shape has none. */
  label?: TextLabel
}

export interface RectNode extends BaseNode {
  type: 'rect'
  cornerRadius: number
}

export interface EllipseNode extends BaseNode {
  type: 'ellipse'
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

export type ConnectorSide = 'top' | 'right' | 'bottom' | 'left'

/** One end of a connector: attached to a node's side, or a free world point. */
export type ConnectorEnd = { nodeId: NodeId; side: ConnectorSide } | { point: Vec2 }

export type ArrowHead = 'none' | 'end' | 'both'

/**
 * A connector between shapes. Its geometry is derived from the ends, never
 * stored: a bound end follows its node's side midpoint as that node moves,
 * scales and rotates. The node box is kept in sync with the derived line so
 * selection outlines and hit testing stay correct.
 */
export interface ConnectorNode extends BaseNode {
  type: 'connector'
  from: ConnectorEnd
  to: ConnectorEnd
  arrow: ArrowHead
}

export type SceneNode =
  | RectNode
  | EllipseNode
  | LineNode
  | PathNode
  | TextNode
  | ConnectorNode
  | GroupNode

export interface Doc {
  nodes: Record<NodeId, SceneNode>
  childrenByParent: Record<ParentId, NodeId[]>
  pageBounds?: { width: number; height: number }
}

export function emptyDoc(): Doc {
  return { nodes: {}, childrenByParent: { [ROOT]: [] } }
}
