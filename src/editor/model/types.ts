export type NodeId = string

export type NodeType = 'rect' | 'ellipse' | 'line' | 'path' | 'text' | 'group'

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

export type SceneNode =
  | RectNode
  | EllipseNode
  | LineNode
  | PathNode
  | TextNode
  | GroupNode

export interface Doc {
  nodes: Record<NodeId, SceneNode>
  childrenByParent: Record<ParentId, NodeId[]>
  pageBounds?: { width: number; height: number }
}

export function emptyDoc(): Doc {
  return { nodes: {}, childrenByParent: { [ROOT]: [] } }
}
