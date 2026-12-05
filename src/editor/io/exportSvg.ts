import { arrowHeadPath, arrowLength, connectorEndpoints } from '@/editor/model/connector'
import { bboxOf, unionRects } from '@/editor/model/geometry'
import { nodeElement, nodeGeometrySvg, nodeLabelSvg } from '@/editor/model/nodeKinds'
import {
  ROOT,
  type ConnectorNode,
  type Doc,
  type NodeId,
  type Rect,
  type SceneNode,
} from '@/editor/model/types'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** Style attributes, geometry-first ordering is enforced by each caller. */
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

function nodeSvg(doc: Doc, node: SceneNode): string {
  if (!node.visible) return ''
  if (node.type === 'group') {
    const kids = (doc.childrenByParent[node.id] ?? [])
      .map((id) => doc.nodes[id])
      .filter((c): c is SceneNode => c !== undefined)
      .map((c) => nodeSvg(doc, c))
      .filter((s) => s !== '')
    if (kids.length === 0) return ''
    const opacity = node.opacity !== 1 ? ` opacity="${n(node.opacity)}"` : ''
    return `<g${opacity}>${kids.join('')}</g>`
  }
  // The kind registry supplies the element and its geometry; transform and
  // paint are common to every leaf and stay here so their order is uniform.
  const { element, content } = nodeElement(node)
  const geometry = nodeGeometrySvg(node, { doc })
  const base = `<${element} ${geometry}${rotateAttr(node)} ${styleAttrs(node)}>${content}</${element}>`
  const label = nodeLabelSvg(node)
  return node.type === 'connector' ? base + connectorArrows(doc, node) : base + label
}

/**
 * Arrow heads for a connector, in world coordinates. They are drawn as plain
 * filled paths rather than SVG markers so the exported file needs no <defs>
 * and every renderer shows the same head.
 */
function connectorArrows(doc: Doc, node: ConnectorNode): string {
  if (node.arrow === 'none') return ''
  const ends = connectorEndpoints(node.from, node.to, doc.nodes)
  if (!ends) return ''
  const [a, b] = ends
  const size = arrowLength(node.stroke?.width ?? 2)
  const color = node.stroke?.color ?? '#E6E6E6'
  const head = (tip: typeof a, from: typeof a): string =>
    `<path d="${arrowHeadPath(tip, from, size)}" fill="${color}" stroke="none"/>`
  const parts: string[] = []
  if (node.arrow === 'end' || node.arrow === 'both') parts.push(head(b, a))
  if (node.arrow === 'both') parts.push(head(a, b))
  return parts.join('')
}

/** The content box: the selection's union when ids are given, else all visible top-level nodes. */
function contentBox(doc: Doc, ids?: NodeId[]): Rect {
  const source = ids && ids.length > 0
    ? ids.map((id) => doc.nodes[id]).filter((c): c is SceneNode => c !== undefined && c.visible)
    : (doc.childrenByParent[ROOT] ?? [])
        .map((id) => doc.nodes[id])
        .filter((c): c is SceneNode => c !== undefined && c.visible)
  const box = unionRects(source.map(bboxOf))
  if (!box) return { x: 0, y: 0, width: 1, height: 1 }
  return {
    x: box.x,
    y: box.y,
    width: Math.max(box.width, 1),
    height: Math.max(box.height, 1),
  }
}

export interface BuildSvgOptions {
  /** Export only these nodes (and their descendants); default is everything visible. */
  ids?: NodeId[]
  /** Extra space around the viewBox on every side. */
  padding?: number
}

/**
 * Build a clean, standalone SVG from the document — no editor metadata, no
 * viewport transform, styles inlined as attributes. Attribute order is
 * geometry → transform → style. String assembly only; never touches the DOM.
 */
export function buildSvg(doc: Doc, opts: BuildSvgOptions = {}): string {
  const padding = opts.padding ?? 0
  const box = contentBox(doc, opts.ids)
  const vx = box.x - padding
  const vy = box.y - padding
  const vw = box.width + padding * 2
  const vh = box.height + padding * 2

  const roots = opts.ids && opts.ids.length > 0
    ? opts.ids
    : (doc.childrenByParent[ROOT] ?? [])
  const body = roots
    .map((id) => doc.nodes[id])
    .filter((c): c is SceneNode => c !== undefined)
    .map((c) => nodeSvg(doc, c))
    .filter((s) => s !== '')
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(vx)} ${n(vy)} ${n(vw)} ${n(vh)}" width="${n(vw)}" height="${n(vh)}">${body}</svg>`
}
