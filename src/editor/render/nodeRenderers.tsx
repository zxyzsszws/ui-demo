import type { ReactElement } from 'react'
import { pathToSvgD } from '@/editor/model/bezier'
import { arrowHeadPath, arrowLength, connectorEndpoints } from '@/editor/model/connector'
import { labelColorFor, labelLayout } from '@/editor/model/label'
import { isLabelable, type LeafType } from '@/editor/model/nodeKinds'
import type {
  ConnectorNode,
  Doc,
  EllipseNode,
  LineNode,
  PathNode,
  RectNode,
  SceneNode,
  TextNode,
} from '@/editor/model/types'

/**
 * How each leaf kind draws inside its transformed group. Kept apart from the
 * model registry in `model/nodeKinds.ts` because rendering needs React while
 * the model must stay plain data; the Record type makes the compiler demand an
 * entry here for every kind the model knows about.
 */

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

const TEXT_ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const

function RectShape({ node }: { node: RectNode }) {
  return <rect width={n(node.width)} height={n(node.height)} rx={n(node.cornerRadius)} />
}

function EllipseShape({ node }: { node: EllipseNode }) {
  return (
    <ellipse
      cx={n(node.width / 2)}
      cy={n(node.height / 2)}
      rx={n(node.width / 2)}
      ry={n(node.height / 2)}
    />
  )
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

type Leaf = Exclude<SceneNode, { type: 'group' }>

/**
 * A shape's label, drawn in the node's local space (the group is already
 * translated to the box origin) and centred in the box. `pointerEvents="none"`
 * keeps clicks landing on the shape, so a label never becomes a hit target.
 */
function NodeLabel({ node }: { node: Exclude<Leaf, ConnectorNode> }) {
  if (!node.label || node.label.text === '') return null
  // Local space: the box starts at 0,0, so pass a box of the node's size.
  const local = { x: 0, y: 0, width: node.width, height: node.height }
  const layout = labelLayout(local, node.label)
  const firstLineY = layout.y - layout.height / 2 + layout.lineHeight / 2
  const color = labelColorFor(node.fill, node.label.color)
  return (
    <text
      data-label={true}
      pointerEvents="none"
      x={n(layout.x)}
      y={n(firstLineY)}
      fill={color}
      stroke="none"
      fontSize={n(node.label.fontSize)}
      fontFamily="Inter"
      fontWeight={400}
      textAnchor="middle"
      dominantBaseline="central"
      style={{ userSelect: 'none' }}
    >
      {layout.lines.map((line, i) => (
        <tspan key={i} x={n(layout.x)} y={n(firstLineY + i * layout.lineHeight)}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

/**
 * How each kind draws. Connector is absent: it needs the whole document to
 * resolve its endpoints, so it has its own component in ShapeNode instead.
 * The Record type still forces a renderer for every kind that has no such
 * extra dependency, so a new kind cannot be forgotten here.
 */
type DocumentFreeKind = Exclude<LeafType, 'connector'>

export const RENDERERS: Record<DocumentFreeKind, (node: Leaf) => ReactElement> = {
  rect: (node) => <RectShape node={node as RectNode} />,
  ellipse: (node) => <EllipseShape node={node as EllipseNode} />,
  line: (node) => <LineShape node={node as LineNode} />,
  path: (node) => <PathShape node={node as PathNode} />,
  text: (node) => <TextShape node={node as TextNode} />,
}

/** The shape plus its label, for the kinds that carry one. */
export function ShapeWithLabel({ node }: { node: Exclude<Leaf, ConnectorNode> }) {
  return (
    <>
      {RENDERERS[node.type](node)}
      {isLabelable(node) && <NodeLabel node={node} />}
    </>
  )
}

/** Connector drawing, given the document its endpoints resolve against. */
export function ConnectorShape({ node, doc }: { node: ConnectorNode; doc: Doc }) {
  // The connector's own group is translated to its box origin, so the derived
  // world endpoints are drawn back in that local space.
  const ends = connectorEndpoints(node.from, node.to, doc.nodes)
  if (!ends) return <line x1={0} y1={0} x2={0} y2={0} />
  const [a, b] = ends
  const size = arrowLength(node.stroke?.width ?? 2)
  const color = node.stroke?.color ?? '#E6E6E6'
  const local = (p: { x: number; y: number }) => ({ x: p.x - node.x, y: p.y - node.y })
  return (
    <>
      <line
        x1={n(a.x - node.x)}
        y1={n(a.y - node.y)}
        x2={n(b.x - node.x)}
        y2={n(b.y - node.y)}
      />
      {(node.arrow === 'end' || node.arrow === 'both') && (
        <path data-arrow="end" d={arrowHeadPath(local(b), local(a), size)} fill={color} stroke="none" />
      )}
      {node.arrow === 'both' && (
        <path data-arrow="start" d={arrowHeadPath(local(a), local(b), size)} fill={color} stroke="none" />
      )}
    </>
  )
}
