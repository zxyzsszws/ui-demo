import { memo, type ReactElement } from 'react'
import { pathToSvgD } from '@/editor/model/bezier'
import type {
  Doc,
  LineNode,
  Paint,
  PathNode,
  SceneNode,
  Stroke,
  TextNode,
} from '@/editor/model/types'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

const TEXT_ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const

// Attribute objects use React's camelCase names; React maps them to the hyphenated SVG attributes.
function paintAttrs(paint: Paint | null): Record<string, string> {
  if (!paint) return { fill: 'none', pointerEvents: 'all' }
  return paint.opacity === 1
    ? { fill: paint.color }
    : { fill: paint.color, fillOpacity: n(paint.opacity) }
}

function strokeAttrs(stroke: Stroke | null): Record<string, string> {
  if (!stroke) return {}
  const attrs: Record<string, string> = {
    stroke: stroke.color,
    strokeWidth: n(stroke.width),
    strokeLinecap: stroke.cap,
    strokeLinejoin: stroke.join,
  }
  if (stroke.opacity !== 1) attrs.strokeOpacity = n(stroke.opacity)
  if (stroke.dash && stroke.dash.length > 0) {
    attrs.strokeDasharray = stroke.dash.map(n).join(' ')
  }
  return attrs
}

/** Paint and opacity attributes; attributes with no visual effect are omitted. */
function nodePaintAttrs(node: SceneNode): Record<string, string> {
  const attrs: Record<string, string> = paintAttrs(node.fill)
  if (node.opacity !== 1) attrs.opacity = n(node.opacity)
  return { ...attrs, ...strokeAttrs(node.stroke) }
}

/** Every node is drawn in local space: the origin sits at the node box's top-left corner. */
export function nodeTransform(node: SceneNode): string {
  const base = `translate(${n(node.x)} ${n(node.y)})`
  return node.rotation
    ? `${base} rotate(${n(node.rotation)} ${n(node.width / 2)} ${n(node.height / 2)})`
    : base
}

function LineShape({ node }: { node: LineNode }) {
  const [x1, y1, x2, y2] = node.points
  return <line x1={n(x1)} y1={n(y1)} x2={n(x2)} y2={n(y2)} />
}

function PathShape({ node }: { node: PathNode }) {
  return <path d={pathToSvgD(node.points, node.closed)} />
}

function TextShape({ node }: { node: TextNode }) {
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
}

function shapeFor(node: Exclude<SceneNode, { type: 'group' }>): ReactElement {
  switch (node.type) {
    case 'rect':
      return <rect width={n(node.width)} height={n(node.height)} rx={n(node.cornerRadius)} />
    case 'ellipse':
      return (
        <ellipse
          cx={n(node.width / 2)}
          cy={n(node.height / 2)}
          rx={n(node.width / 2)}
          ry={n(node.height / 2)}
        />
      )
    case 'line':
      return <LineShape node={node} />
    case 'path':
      return <PathShape node={node} />
    case 'text':
      return <TextShape node={node} />
  }
}

type Leaf = Exclude<SceneNode, { type: 'group' }>

/**
 * A leaf node as a <g data-node-id> carrying the transform and the paint,
 * wrapped around the shape itself.
 *
 * Props are the node object and nothing else: Immer keeps the object identity
 * of every untouched node across edits, so memo skips every unchanged leaf.
 */
export const ShapeNode = memo(function ShapeNode({ node }: { node: Leaf }) {
  if (!node.visible) return null
  return (
    <g data-node-id={node.id} transform={nodeTransform(node)} {...nodePaintAttrs(node)}>
      {shapeFor(node)}
    </g>
  )
})

type Renderable = { node: SceneNode; doc: Doc; visible: ReadonlySet<string> }

/**
 * A group as a plain <g> with no id, so a click always resolves to the leaf
 * shape under the cursor. Its children are rendered in childrenByParent order;
 * hidden nodes and nodes outside the visible set are skipped.
 */
export const GroupNodeView = memo(function GroupNodeView({ node, doc, visible }: Renderable) {
  if (!node.visible || node.type !== 'group') return null
  const kids = doc.childrenByParent[node.id] ?? []
  return (
    <g>
      {kids.map((id) => {
        const child = doc.nodes[id]
        if (!child || !visible.has(id)) return null
        return child.type === 'group' ? (
          <GroupNodeView key={id} node={child} doc={doc} visible={visible} />
        ) : (
          <ShapeNode key={id} node={child} />
        )
      })}
    </g>
  )
})
