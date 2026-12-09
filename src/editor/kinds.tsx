import type { ReactElement } from 'react'
import { pathToSvgD } from './model/bezier'
import { SIDES, arrowDirections, connectorPoints, curveControls, endPosition, freeEnd } from './model/connector'
import { newId } from './model/ids'
import { LABEL_FONT, layoutLabel } from './model/label'
import { SHAPE_NAMES, shapePath } from './model/shapes'
import type {
  AnchorSide,
  ConnectorEnd,
  ConnectorNode,
  Doc,
  EllipseNode,
  GroupNode,
  LineNode,
  NodeType,
  PathNode,
  RectNode,
  SceneNode,
  ShapeType,
  TextNode,
  Vec2,
} from './model/types'

/**
 * The node-kind registry: the single place that describes what a node type
 * is. Adding a kind means declaring its interface in `model/types.ts` and
 * adding one entry here — the renderer, the SVG exporter, the file validator
 * and the resize rules all read this registry instead of switching on `type`.
 *
 * The registry is exhaustive over `NodeType`, so a new member of the union
 * fails to compile until it has an entry.
 */

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const TEXT_ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const

/** The node interface a kind describes. */
export type NodeOf<K extends NodeType> = Extract<SceneNode, { type: K }>

/** A patch being assembled for a node; a kind's scale rule adds its own fields. */
export type NodePatch = Record<string, unknown>

export interface NodeKind<K extends NodeType> {
  type: K
  /** A new node with this kind's defaults; `partial` overrides them. */
  create(partial: Partial<NodeOf<K>> & { x: number; y: number }): NodeOf<K>
  /** The shape in the node's local space (origin at the box corner); null for containers. */
  render(node: NodeOf<K>): ReactElement | null
  /** The shape as standalone SVG markup in world space; '' when it draws nothing. */
  toSvg(doc: Doc, node: NodeOf<K>): string
  /** Scale the extras that follow the node size (corner radius, font size, ...). */
  scale?(node: NodeOf<K>, patch: NodePatch, factor: number): void
  /** True when the node owns children and its bounds derive from them. */
  container?: boolean
  /** True when the node can carry text inside it (see `model/label`). */
  labelable?: boolean
  /** Extra checks on an imported node of this kind; false rejects the file. */
  validate?(raw: Record<string, unknown>): boolean
}

/** Style attributes, geometry-first ordering is enforced by each kind. */
function styleAttrs(node: SceneNode): string {
  const parts: string[] = []
  if (node.fill) {
    parts.push(`fill="${node.fill.color}"`)
    if (node.fill.opacity !== 1) parts.push(`fill-opacity="${n(node.fill.opacity)}"`)
  } else {
    parts.push('fill="none"')
  }
  if (node.stroke) {
    parts.push(`stroke="${node.stroke.color}"`)
    parts.push(`stroke-width="${n(node.stroke.width)}"`)
    if (node.stroke.opacity !== 1) parts.push(`stroke-opacity="${n(node.stroke.opacity)}"`)
    if (node.stroke.dash && node.stroke.dash.length > 0) {
      parts.push(`stroke-dasharray="${node.stroke.dash.map(n).join(' ')}"`)
    }
    parts.push(`stroke-linecap="${node.stroke.cap}"`)
    parts.push(`stroke-linejoin="${node.stroke.join}"`)
  }
  if (node.opacity !== 1) parts.push(`opacity="${n(node.opacity)}"`)
  return parts.join(' ')
}

/** Rotation about the node's own center, in world coordinates. */
function rotateAttr(node: SceneNode): string {
  if (!node.rotation) return ''
  const cx = node.x + node.width / 2
  const cy = node.y + node.height / 2
  return ` transform="rotate(${n(node.rotation)} ${n(cx)} ${n(cy)})"`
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

const rect: NodeKind<'rect'> = {
  type: 'rect',
  labelable: true,
  create(partial) {
    return {
      ...base(partial),
      id: partial.id ?? newId(),
      name: partial.name ?? '矩形',
      type: 'rect',
      cornerRadius: partial.cornerRadius ?? 0,
      ...partial,
    } as RectNode
  },
  render(node) {
    return <rect width={n(node.width)} height={n(node.height)} rx={n(node.cornerRadius)} />
  },
  toSvg(_doc, node) {
    return `<rect x="${n(node.x)}" y="${n(node.y)}" width="${n(node.width)}" height="${n(node.height)}" rx="${n(node.cornerRadius)}"${rotateAttr(node)} ${styleAttrs(node)}/>`
  },
  scale(node, patch, factor) {
    patch.cornerRadius = node.cornerRadius * factor
  },
}

const ellipse: NodeKind<'ellipse'> = {
  type: 'ellipse',
  labelable: true,
  create(partial) {
    return {
      ...base(partial),
      id: partial.id ?? newId(),
      name: partial.name ?? '椭圆',
      type: 'ellipse',
      ...partial,
    } as EllipseNode
  },
  render(node) {
    return (
      <ellipse
        cx={n(node.width / 2)}
        cy={n(node.height / 2)}
        rx={n(node.width / 2)}
        ry={n(node.height / 2)}
      />
    )
  },
  toSvg(_doc, node) {
    return `<ellipse cx="${n(node.x + node.width / 2)}" cy="${n(node.y + node.height / 2)}" rx="${n(node.width / 2)}" ry="${n(node.height / 2)}"${rotateAttr(node)} ${styleAttrs(node)}/>`
  },
}

const line: NodeKind<'line'> = {
  type: 'line',
  create(partial) {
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
  },
  render(node) {
    const [x1, y1, x2, y2] = node.points
    return <line x1={n(x1)} y1={n(y1)} x2={n(x2)} y2={n(y2)} />
  },
  toSvg(_doc, node) {
    const [x1, y1, x2, y2] = node.points
    return `<line x1="${n(node.x + x1)}" y1="${n(node.y + y1)}" x2="${n(node.x + x2)}" y2="${n(node.y + y2)}"${rotateAttr(node)} ${styleAttrs(node)}/>`
  },
}

const path: NodeKind<'path'> = {
  type: 'path',
  labelable: true,
  create(partial) {
    return {
      ...base(partial),
      id: partial.id ?? newId(),
      name: partial.name ?? '路径',
      type: 'path',
      points: partial.points ?? [],
      closed: partial.closed ?? false,
      ...partial,
    } as PathNode
  },
  render(node) {
    return <path d={pathToSvgD(node.points, node.closed)} />
  },
  toSvg(_doc, node) {
    // Shift the path data into world space by translating the points.
    const shifted = node.points.map((p) => ({ ...p, x: p.x + node.x, y: p.y + node.y }))
    return `<path d="${pathToSvgD(shifted, node.closed)}"${rotateAttr(node)} ${styleAttrs(node)}/>`
  },
}

const text: NodeKind<'text'> = {
  type: 'text',
  create(partial) {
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
  },
  render(node) {
    const lineHeight = node.fontSize * node.lineHeight
    return (
      <text
        fontSize={n(node.fontSize)}
        fontFamily={node.fontFamily}
        fontWeight={node.fontWeight}
        textAnchor={TEXT_ANCHOR[node.align]}
        dominantBaseline="text-before-edge"
      >
        {node.text.split('\n').map((line, i) => (
          <tspan key={i} x={0} y={n(i * lineHeight)}>
            {line}
          </tspan>
        ))}
      </text>
    )
  },
  toSvg(_doc, node) {
    const lines = node.text.split('\n')
    const anchorX =
      node.align === 'center'
        ? node.x + node.width / 2
        : node.align === 'right'
          ? node.x + node.width
          : node.x
    const tspans = lines
      .map((line, i) => `<tspan x="${n(anchorX)}"${i > 0 ? ' dy="1em"' : ''}>${esc(line)}</tspan>`)
      .join('')
    return `<text x="${n(anchorX)}" y="${n(node.y)}" font-family="${esc(node.fontFamily)}" font-size="${n(node.fontSize)}" font-weight="${node.fontWeight}" text-anchor="${TEXT_ANCHOR[node.align]}" dominant-baseline="text-before-edge"${rotateAttr(node)} ${styleAttrs(node)}>${tspans}</text>`
  },
  scale(node, patch, factor) {
    patch.fontSize = node.fontSize * factor
  },
}

const group: NodeKind<'group'> = {
  type: 'group',
  container: true,
  create(partial) {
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
  },
  // A group draws nothing itself: the canvas renders its children as a plain <g>.
  render() {
    return null
  },
  toSvg(doc, node) {
    const kids = (doc.childrenByParent[node.id] ?? [])
      .map((id) => doc.nodes[id])
      .filter((c): c is SceneNode => c !== undefined)
      .map((c) => nodeToSvg(doc, c))
      .filter((s) => s !== '')
    if (kids.length === 0) return ''
    const opacity = node.opacity !== 1 ? ` opacity="${n(node.opacity)}"` : ''
    return `<g${opacity}>${kids.join('')}</g>`
  },
}

/** Arrowhead length in world units: grows with the stroke so it stays visible. */
function arrowSize(strokeWidth: number): number {
  return Math.max(10, strokeWidth * 4)
}

/** The three corners of an arrowhead with its tip at `tip`, pointing along `dir`. */
function arrowPoints(tip: Vec2, dir: Vec2, size: number): string {
  const base = { x: tip.x - dir.x * size, y: tip.y - dir.y * size }
  const half = size / 2
  const left = { x: base.x - dir.y * half, y: base.y + dir.x * half }
  const right = { x: base.x + dir.y * half, y: base.y - dir.x * half }
  return [tip, left, right].map((p) => `${n(p.x)},${n(p.y)}`).join(' ')
}

/** The endpoints in the node's local space (origin at the box corner). */
function localPoints(node: ConnectorNode): [Vec2, Vec2] {
  const [from, to] = connectorPoints(node)
  return [
    { x: from.x - node.x, y: from.y - node.y },
    { x: to.x - node.x, y: to.y - node.y },
  ]
}

/**
 * Path data for a curved connector, in the node's local space by default and
 * in world space when `world` is set.
 */
function curveD(node: ConnectorNode, world = false): string {
  const a = endPosition(node.from)
  const b = endPosition(node.to)
  const [c1, c2] = curveControls(node.from, node.to)
  const shift = world ? { x: 0, y: 0 } : { x: node.x, y: node.y }
  const p = (v: Vec2): string => `${n(v.x - shift.x)} ${n(v.y - shift.y)}`
  return `M ${p(a)} C ${p(c1)} ${p(c2)} ${p(b)}`
}

function isEnd(v: unknown): v is ConnectorEnd {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return (
    (o.nodeId === null || typeof o.nodeId === 'string') &&
    (o.side === null || SIDES.includes(o.side as AnchorSide)) &&
    typeof o.x === 'number' &&
    Number.isFinite(o.x) &&
    typeof o.y === 'number' &&
    Number.isFinite(o.y)
  )
}

const connector: NodeKind<'connector'> = {
  type: 'connector',
  create(partial) {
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
      from: partial.from ?? freeEnd({ x: partial.x, y: partial.y }),
      to: partial.to ?? freeEnd({ x: partial.x + 100, y: partial.y }),
      arrow: partial.arrow ?? 'none',
      curve: partial.curve ?? 'straight',
      ...partial,
    } as ConnectorNode
  },
  render(node) {
    const [from, to] = localPoints(node)
    const width = node.stroke?.width ?? 2
    const color = node.stroke?.color ?? '#E6E6E6'
    const size = arrowSize(width)
    const dirs = arrowDirections(node)
    const hitWidth = n(Math.max(10, width + 8))
    const curved = node.curve === 'curved'
    const line = curved ? (
      <path d={curveD(node)} fill="none" />
    ) : (
      <line x1={n(from.x)} y1={n(from.y)} x2={n(to.x)} y2={n(to.y)} />
    )
    const hit = curved ? (
      <path
        d={curveD(node)}
        fill="none"
        stroke="transparent"
        strokeWidth={hitWidth}
        pointerEvents="stroke"
      />
    ) : (
      <line
        x1={n(from.x)}
        y1={n(from.y)}
        x2={n(to.x)}
        y2={n(to.y)}
        stroke="transparent"
        strokeWidth={hitWidth}
        pointerEvents="stroke"
      />
    )
    return (
      <>
        {/* A transparent fat line keeps a thin connector easy to hit. */}
        {hit}
        {line}
        {dirs.to && node.arrow !== 'none' && (
          <polygon points={arrowPoints(to, dirs.to, size)} fill={color} stroke="none" />
        )}
        {dirs.from && node.arrow === 'both' && (
          <polygon points={arrowPoints(from, dirs.from, size)} fill={color} stroke="none" />
        )}
      </>
    )
  },
  toSvg(_doc, node) {
    const [from, to] = connectorPoints(node)
    const color = node.stroke?.color ?? '#E6E6E6'
    const size = arrowSize(node.stroke?.width ?? 2)
    const dirs = arrowDirections(node)
    const parts = [
      node.curve === 'curved'
        ? `<path d="${curveD(node, true)}"${rotateAttr(node)} ${styleAttrs(node)}/>`
        : `<line x1="${n(from.x)}" y1="${n(from.y)}" x2="${n(to.x)}" y2="${n(to.y)}"${rotateAttr(node)} ${styleAttrs(node)}/>`,
    ]
    if (dirs.to && node.arrow !== 'none') {
      parts.push(`<polygon points="${arrowPoints(to, dirs.to, size)}" fill="${color}"/>`)
    }
    if (dirs.from && node.arrow === 'both') {
      parts.push(`<polygon points="${arrowPoints(from, dirs.from, size)}" fill="${color}"/>`)
    }
    return parts.join('')
  },
  validate(raw) {
    return (
      isEnd(raw.from) &&
      isEnd(raw.to) &&
      (raw.arrow === 'none' || raw.arrow === 'end' || raw.arrow === 'both') &&
      (raw.curve === undefined || raw.curve === 'straight' || raw.curve === 'curved')
    )
  },
}

/** The text inside a shape, centred in its box and rotated with the shape. */
function labelSvg(node: SceneNode): string {
  const label = node.label
  if (!label) return ''
  const { lines, lineHeight, color } = layoutLabel(node, label)
  if (lines.length === 0) return ''
  const x = node.x + node.width / 2
  const top = node.y + (node.height - lines.length * lineHeight) / 2
  const tspans = lines
    .map((line, i) => `<tspan x="${n(x)}" y="${n(top + i * lineHeight)}">${esc(line)}</tspan>`)
    .join('')
  return `<text font-family="${LABEL_FONT.fontFamily}" font-size="${n(label.fontSize)}" font-weight="${LABEL_FONT.fontWeight}" text-anchor="middle" dominant-baseline="text-before-edge" fill="${color}"${rotateAttr(node)}>${tspans}</text>`
}

/**
 * A kind whose outline comes from the shape registry.
 *
 * Every flowchart shape is a plain node — the base fields and its type — so
 * they share one creation and drawing path; only the outline differs.
 */
function shapeKind<K extends ShapeType>(type: K): NodeKind<K> {
  return {
    type,
    labelable: true,
    create(partial) {
      const given = partial as { id?: string; name?: string }
      const defaults = base(partial as unknown as { x: number; y: number } & Partial<SceneNode>)
      return {
        ...defaults,
        id: given.id ?? newId(),
        name: given.name ?? SHAPE_NAMES[type],
        type,
        ...partial,
      } as unknown as NodeOf<K>
    },
    render(node) {
      const scene = node as unknown as SceneNode
      return <path d={shapePath(type, scene.width, scene.height)} />
    },
    toSvg(_doc, node) {
      const scene = node as unknown as SceneNode
      return `<path d="${shapePath(type, scene.width, scene.height, scene.x, scene.y)}"${rotateAttr(scene)} ${styleAttrs(scene)}/>`
    },
  }
}

/** Every kind, keyed by its node type. */
export const KINDS: { [K in NodeType]: NodeKind<K> } = {
  rect,
  ellipse,
  line,
  path,
  text,
  group,
  connector,
  roundRect: shapeKind('roundRect'),
  diamond: shapeKind('diamond'),
  parallelogram: shapeKind('parallelogram'),
  trapezoid: shapeKind('trapezoid'),
  hexagon: shapeKind('hexagon'),
  prepare: shapeKind('prepare'),
  cylinder: shapeKind('cylinder'),
  document: shapeKind('document'),
  card: shapeKind('card'),
  manualInput: shapeKind('manualInput'),
  storage: shapeKind('storage'),
  display: shapeKind('display'),
}

/** The known node types, derived from the registry. */
export const NODE_TYPES: readonly NodeType[] = Object.keys(KINDS) as NodeType[]

/** Whether `v` names a registered kind. */
export function isNodeType(v: unknown): v is NodeType {
  return typeof v === 'string' && NODE_TYPES.includes(v as NodeType)
}

/**
 * The kind of a node, widened so a node of any type can be dispatched. Each
 * entry only ever receives nodes of its own type, which the registry's
 * exhaustiveness guarantees.
 */
function kindOf(node: SceneNode): NodeKind<NodeType> {
  return KINDS[node.type] as NodeKind<NodeType>
}

/** Whether the node owns children, so its bounds derive from them. */
export function isContainer(node: SceneNode): boolean {
  return kindOf(node).container === true
}

/** Whether the node can carry text inside it. */
export function isLabelable(node: SceneNode): boolean {
  return kindOf(node).labelable === true
}

/** Build a node of `type` with that kind's defaults. */
export function createNode<K extends NodeType>(
  type: K,
  partial: Partial<NodeOf<K>> & { x: number; y: number },
): NodeOf<K> {
  return KINDS[type].create(partial)
}

/** The node's shape in its own local space; null for containers. */
export function renderShape(node: SceneNode): ReactElement | null {
  return kindOf(node).render(node)
}

/** The node's standalone SVG markup, or '' when it is hidden. */
export function nodeToSvg(doc: Doc, node: SceneNode): string {
  if (!node.visible) return ''
  const label = isLabelable(node) && node.label ? labelSvg(node) : ''
  return kindOf(node).toSvg(doc, node) + label
}

/** Scale the kind-specific extras that follow the node size. */
export function scaleNodeExtras(node: SceneNode, patch: NodePatch, factor: number): void {
  kindOf(node).scale?.(node, patch, factor)
}

/** The extra checks a kind declares for an imported node; true when it passes. */
export function validateNodeData(type: NodeType, raw: Record<string, unknown>): boolean {
  return KINDS[type].validate?.(raw) ?? true
}
