import { useMemo, useRef } from 'react'
import { bboxOf, rectsIntersect } from '@/editor/model/geometry'
import { ROOT, type Doc, type NodeId, type Rect } from '@/editor/model/types'
import type { Viewport } from '@/editor/model/viewport'

/** Below this many visible nodes everything is rendered; culling costs more than it saves. */
export const CULL_THRESHOLD = 1000
/** Screen pixels of slack around the viewport so nodes sliding in are already rendered. */
const MARGIN_PX = 200

/**
 * Ids of the visible nodes in tree order (bottom-most first, children after
 * their group). A hidden group hides its whole subtree.
 */
export function listVisibleIds(doc: Doc): NodeId[] {
  const out: NodeId[] = []
  const walk = (parentId: NodeId): void => {
    const kids = doc.childrenByParent[parentId]
    if (!kids) return
    for (const id of kids) {
      const node = doc.nodes[id]
      if (!node || !node.visible) continue
      out.push(id)
      if (node.type === 'group') walk(id)
    }
  }
  walk(ROOT)
  return out
}

/** World rectangle covered by the viewport plus the screen-pixel margin. */
export function visibleWorldRect(
  viewport: Viewport,
  size: { width: number; height: number },
): Rect {
  const margin = MARGIN_PX / viewport.zoom
  return {
    x: -viewport.tx / viewport.zoom - margin,
    y: -viewport.ty / viewport.zoom - margin,
    width: size.width / viewport.zoom + margin * 2,
    height: size.height / viewport.zoom + margin * 2,
  }
}

/**
 * Ids of the nodes to render, in tree order.
 *
 * Below CULL_THRESHOLD visible nodes everything is returned. From the
 * threshold up, a leaf is dropped when its axis-aligned box misses the
 * viewport expanded by MARGIN_PX screen pixels. A group is kept when any of
 * its descendants is kept, so the tree structure stays intact. An unknown
 * viewport size (0×0, before first layout) keeps everything.
 */
export function visibleNodeIds(
  doc: Doc,
  viewport: Viewport,
  size: { width: number; height: number },
): NodeId[] {
  const ids = listVisibleIds(doc)
  if (ids.length < CULL_THRESHOLD || size.width <= 0 || size.height <= 0) return ids

  const area = visibleWorldRect(viewport, size)
  const keep = new Set<NodeId>()
  // Walk in reverse so every child is decided before its parent group.
  for (let i = ids.length - 1; i >= 0; i--) {
    const id = ids[i]!
    const node = doc.nodes[id]
    if (!node) continue
    const inArea =
      node.type === 'group' ? keep.has(id) : rectsIntersect(bboxOf(node), area)
    if (!inArea) continue
    keep.add(id)
    const parent = node.parentId
    if (parent) keep.add(parent)
  }
  return ids.filter((id) => keep.has(id))
}

/**
 * Memoised set form of visibleNodeIds, for membership tests while rendering.
 *
 * The returned set keeps its identity while its contents are unchanged: the
 * document object changes on every edit, but a set rebuilt then would make
 * every memoised child re-render, so identical contents reuse the old set.
 */
export function useVisibleNodeSet(
  doc: Doc,
  viewport: Viewport,
  size: { width: number; height: number },
): ReadonlySet<NodeId> {
  const next = useMemo(
    () => new Set(visibleNodeIds(doc, viewport, size)),
    [doc, viewport, size.width, size.height],
  )
  const ref = useRef<ReadonlySet<NodeId>>(next)
  if (!sameMembers(ref.current, next)) ref.current = next
  return ref.current
}

/** Whether two id sets hold exactly the same members. */
function sameMembers(a: ReadonlySet<NodeId>, b: ReadonlySet<NodeId>): boolean {
  if (a === b) return true
  if (a.size !== b.size) return false
  for (const id of a) if (!b.has(id)) return false
  return true
}
