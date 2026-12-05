import { memo } from 'react'
import { isContainer, isLabelable, renderShape } from '@/editor/kinds'
import { LABEL_FONT, layoutLabel } from '@/editor/model/label'
import type { Doc, Paint, SceneNode, Stroke } from '@/editor/model/types'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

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

/**
 * The text inside a shape, centred in the node's local box. It never takes
 * pointer events, so a click anywhere on the shape selects the shape.
 */
function LabelShape({ node }: { node: SceneNode }) {
  const label = node.label
  if (!label) return null
  const { lines, lineHeight, color } = layoutLabel(node, label)
  if (lines.length === 0) return null
  const top = (node.height - lines.length * lineHeight) / 2
  return (
    <text
      data-label
      fontSize={n(label.fontSize)}
      fontFamily={LABEL_FONT.fontFamily}
      fontWeight={LABEL_FONT.fontWeight}
      textAnchor="middle"
      dominantBaseline="text-before-edge"
      fill={color}
      stroke="none"
      pointerEvents="none"
    >
      {lines.map((line, i) => (
        <tspan key={i} x={n(node.width / 2)} y={n(top + i * lineHeight)}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

/**
 * A leaf node as a <g data-node-id> carrying the transform and the paint,
 * wrapped around the shape its kind renders.
 *
 * Props are the node object and nothing else: Immer keeps the object identity
 * of every untouched node across edits, so memo skips every unchanged leaf.
 */
export const ShapeNode = memo(function ShapeNode({ node }: { node: SceneNode }) {
  if (!node.visible || isContainer(node)) return null
  return (
    <g data-node-id={node.id} transform={nodeTransform(node)} {...nodePaintAttrs(node)}>
      {renderShape(node)}
      {isLabelable(node) && <LabelShape node={node} />}
    </g>
  )
})

type Renderable = { node: SceneNode; doc: Doc; visible: ReadonlySet<string> }

/**
 * A container as a plain <g> with no id, so a click always resolves to the
 * leaf shape under the cursor. Its children are rendered in childrenByParent
 * order; hidden nodes and nodes outside the visible set are skipped.
 */
export const GroupNodeView = memo(function GroupNodeView({ node, doc, visible }: Renderable) {
  if (!node.visible || !isContainer(node)) return null
  const kids = doc.childrenByParent[node.id] ?? []
  return (
    <g>
      {kids.map((id) => {
        const child = doc.nodes[id]
        if (!child || !visible.has(id)) return null
        return isContainer(child) ? (
          <GroupNodeView key={id} node={child} doc={doc} visible={visible} />
        ) : (
          <ShapeNode key={id} node={child} />
        )
      })}
    </g>
  )
})
