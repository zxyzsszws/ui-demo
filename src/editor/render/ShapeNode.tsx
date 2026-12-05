import { memo } from 'react'
import type { ConnectorNode, Doc, Paint, SceneNode, Stroke } from '@/editor/model/types'
import { ConnectorShape, ShapeWithLabel } from './nodeRenderers'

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

type Leaf = Exclude<SceneNode, { type: 'group' }>

/**
 * A connector derives its geometry from the nodes it is bound to, so it is the
 * one leaf whose drawing depends on the document. Keeping it in its own
 * component means every other leaf keeps the node-only memo contract.
 */
export const ConnectorNodeView = memo(function ConnectorNodeView({
  node,
  doc,
}: {
  node: ConnectorNode
  doc: Doc
}) {
  if (!node.visible) return null
  return (
    <g data-node-id={node.id} transform={nodeTransform(node)} {...nodePaintAttrs(node)}>
      <ConnectorShape node={node} doc={doc} />
    </g>
  )
})

/**
 * A leaf node as a <g data-node-id> carrying the transform and the paint,
 * wrapped around the shape itself. The shape comes from the per-kind renderer
 * registry, so adding a kind does not touch this file.
 *
 * Props are the node object and nothing else: Immer keeps the object identity
 * of every untouched node across edits, so memo skips every unchanged leaf.
 * Connectors are excluded because they need the document; see ConnectorNodeView.
 */
export const ShapeNode = memo(function ShapeNode({ node }: { node: Exclude<Leaf, ConnectorNode> }) {
  if (!node.visible) return null
  return (
    <g data-node-id={node.id} transform={nodeTransform(node)} {...nodePaintAttrs(node)}>
      <ShapeWithLabel node={node} />
    </g>
  )
})

type Renderable = { node: SceneNode; doc: Doc; visible: ReadonlySet<string> }

/**
 * A group as a plain <g> with no id, so a click always resolves to the leaf
 * shape under the cursor. Its children are rendered in childrenByParent order;
 * hidden nodes and nodes outside the visible set are skipped.
 *
 * The dispatch is written out here rather than hidden in a shared wrapper: only
 * groups and connectors need the document, and handing it to an ordinary leaf
 * would make its memo re-run on every unrelated edit.
 */
export const GroupNodeView = memo(function GroupNodeView({ node, doc, visible }: Renderable) {
  if (!node.visible || node.type !== 'group') return null
  const kids = doc.childrenByParent[node.id] ?? []
  return (
    <g>
      {kids.map((id) => {
        const child = doc.nodes[id]
        if (!child || !visible.has(id)) return null
        if (child.type === 'group') {
          return <GroupNodeView key={id} node={child} doc={doc} visible={visible} />
        }
        if (child.type === 'connector') {
          return <ConnectorNodeView key={id} node={child} doc={doc} />
        }
        return <ShapeNode key={id} node={child} />
      })}
    </g>
  )
})
