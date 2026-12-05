import type {
  ArrowHead,
  ConnectorNode,
  EllipseNode,
  GroupNode,
  LineNode,
  PathNode,
  RectNode,
  SceneNode,
  TextNode,
} from './types'

let counter = 0

export function newId(prefix = 'n'): string {
  counter += 1
  return `${prefix}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function resetIdCounter(): void {
  counter = 0
}

type Defaults = Omit<SceneNode, 'type' | 'id' | 'name' | 'x' | 'y'>

function base(partial: { x: number; y: number } & Partial<SceneNode>): Defaults {
  return {
    id: '',
    parentId: null,
    name: '',
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: { type: 'solid', color: '#4C8DFF', opacity: 1 },
    stroke: null,
    ...partial,
  } as Defaults
}

export function createRect(partial: Partial<RectNode> & { x: number; y: number }): RectNode {
  return {
    ...base(partial),
    id: partial.id ?? newId(),
    name: partial.name ?? '矩形',
    type: 'rect',
    cornerRadius: partial.cornerRadius ?? 0,
    ...partial,
  } as RectNode
}

export function createEllipse(
  partial: Partial<EllipseNode> & { x: number; y: number },
): EllipseNode {
  return {
    ...base(partial),
    id: partial.id ?? newId(),
    name: partial.name ?? '椭圆',
    type: 'ellipse',
    ...partial,
  } as EllipseNode
}

export function createLine(partial: Partial<LineNode> & { x: number; y: number }): LineNode {
  return {
    ...base(partial),
    id: partial.id ?? newId(),
    name: partial.name ?? '直线',
    type: 'line',
    fill: partial.fill ?? null,
    stroke: partial.stroke ?? {
      color: '#E6E6E6',
      width: 2,
      opacity: 1,
      dash: null,
      cap: 'butt',
      join: 'miter',
    },
    points: partial.points ?? [0, 0, 100, 0],
    ...partial,
  } as LineNode
}

export function createPath(partial: Partial<PathNode> & { x: number; y: number }): PathNode {
  return {
    ...base(partial),
    id: partial.id ?? newId(),
    name: partial.name ?? '路径',
    type: 'path',
    points: partial.points ?? [],
    closed: partial.closed ?? false,
    ...partial,
  } as PathNode
}

export function createText(partial: Partial<TextNode> & { x: number; y: number }): TextNode {
  return {
    ...base(partial),
    id: partial.id ?? newId(),
    name: partial.name ?? '文本',
    type: 'text',
    fill: partial.fill ?? { type: 'solid', color: '#E6E6E6', opacity: 1 },
    text: partial.text ?? '文本',
    fontSize: partial.fontSize ?? 16,
    fontFamily: partial.fontFamily ?? 'Inter',
    fontWeight: partial.fontWeight ?? 400,
    align: partial.align ?? 'left',
    lineHeight: partial.lineHeight ?? 1.4,
    autoWidth: partial.autoWidth ?? true,
    ...partial,
  } as TextNode
}

export function createGroup(partial: Partial<GroupNode> & { x: number; y: number }): GroupNode {
  return {
    ...base(partial),
    id: partial.id ?? newId(),
    name: partial.name ?? '组',
    type: 'group',
    fill: null,
    stroke: null,
    width: partial.width ?? 0,
    height: partial.height ?? 0,
    ...partial,
  } as GroupNode
}

/**
 * A connector between shapes. Its box starts empty; the store keeps it in
 * sync with the derived line so selection and hit testing follow the ends.
 */
export function createConnector(
  partial: Partial<ConnectorNode> & { x: number; y: number },
): ConnectorNode {
  return {
    ...base(partial),
    id: partial.id ?? newId(),
    name: partial.name ?? '连线',
    type: 'connector',
    fill: null,
    stroke: partial.stroke ?? {
      color: '#E6E6E6',
      width: 2,
      opacity: 1,
      dash: null,
      cap: 'butt',
      join: 'miter',
    },
    from: partial.from ?? { point: { x: partial.x, y: partial.y } },
    to: partial.to ?? { point: { x: partial.x, y: partial.y } },
    arrow: partial.arrow ?? ('none' as ArrowHead),
    ...partial,
  } as ConnectorNode
}
