import { nodeToSvg } from '@/editor/kinds'
import { bboxOf, unionRects } from '@/editor/model/geometry'
import { ROOT, type Doc, type NodeId, type Rect, type SceneNode } from '@/editor/model/types'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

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
    .map((c) => nodeToSvg(doc, c))
    .filter((s) => s !== '')
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(vx)} ${n(vy)} ${n(vw)} ${n(vh)}" width="${n(vw)}" height="${n(vh)}">${body}</svg>`
}
