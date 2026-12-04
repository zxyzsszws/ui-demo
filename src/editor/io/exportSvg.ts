import { pathToSvgD } from '@/editor/model/bezier'
import { bboxOf, unionRects } from '@/editor/model/geometry'
import { ROOT, type Doc, type NodeId, type Rect, type SceneNode } from '@/editor/model/types'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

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

const TEXT_ANCHOR = { left: 'start', center: 'middle', right: 'end' } as const

function nodeSvg(doc: Doc, node: SceneNode): string {
  if (!node.visible) return ''
  const style = styleAttrs(node)
  switch (node.type) {
    case 'rect':
      return `<rect x="${n(node.x)}" y="${n(node.y)}" width="${n(node.width)}" height="${n(node.height)}" rx="${n(node.cornerRadius)}"${rotateAttr(node)} ${style}/>`
    case 'ellipse':
      return `<ellipse cx="${n(node.x + node.width / 2)}" cy="${n(node.y + node.height / 2)}" rx="${n(node.width / 2)}" ry="${n(node.height / 2)}"${rotateAttr(node)} ${style}/>`
    case 'line': {
      const [x1, y1, x2, y2] = node.points
      return `<line x1="${n(node.x + x1)}" y1="${n(node.y + y1)}" x2="${n(node.x + x2)}" y2="${n(node.y + y2)}"${rotateAttr(node)} ${style}/>`
    }
    case 'path': {
      // Shift the path data into world space by translating the points.
      const shifted = node.points.map((p) => ({ ...p, x: p.x + node.x, y: p.y + node.y }))
      return `<path d="${pathToSvgD(shifted, node.closed)}"${rotateAttr(node)} ${style}/>`
    }
    case 'text': {
      const lines = node.text.split('\n')
      const anchorX = node.align === 'center' ? node.x + node.width / 2 : node.align === 'right' ? node.x + node.width : node.x
      const tspans = lines
        .map((line, i) => `<tspan x="${n(anchorX)}"${i > 0 ? ' dy="1em"' : ''}>${esc(line)}</tspan>`)
        .join('')
      return `<text x="${n(anchorX)}" y="${n(node.y)}" font-family="${esc(node.fontFamily)}" font-size="${n(node.fontSize)}" font-weight="${node.fontWeight}" text-anchor="${TEXT_ANCHOR[node.align]}" dominant-baseline="text-before-edge"${rotateAttr(node)} ${style}>${tspans}</text>`
    }
    case 'group': {
      const kids = (doc.childrenByParent[node.id] ?? [])
        .map((id) => doc.nodes[id])
        .filter((c): c is SceneNode => c !== undefined)
        .map((c) => nodeSvg(doc, c))
        .filter((s) => s !== '')
      if (kids.length === 0) return ''
      const opacity = node.opacity !== 1 ? ` opacity="${n(node.opacity)}"` : ''
      return `<g${opacity}>${kids.join('')}</g>`
    }
  }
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
