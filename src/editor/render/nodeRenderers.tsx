import type { ReactElement } from 'react'
import { pathToSvgD } from '@/editor/model/bezier'
import type { LeafType } from '@/editor/model/nodeKinds'
import type { LineNode, PathNode, RectNode, SceneNode, TextNode, EllipseNode } from '@/editor/model/types'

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

/** One drawing function per leaf kind; adding a kind here is enforced by the type. */
export const RENDERERS: Record<LeafType, (node: Leaf) => ReactElement> = {
  rect: (node) => <RectShape node={node as RectNode} />,
  ellipse: (node) => <EllipseShape node={node as EllipseNode} />,
  line: (node) => <LineShape node={node as LineNode} />,
  path: (node) => <PathShape node={node as PathNode} />,
  text: (node) => <TextShape node={node as TextNode} />,
}
