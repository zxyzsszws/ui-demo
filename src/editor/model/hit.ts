import { bboxOf, rectsIntersect } from './geometry'
import { ROOT, type Doc, type NodeId, type Rect, type SceneNode } from './types'

/**
 * Whether a click on `id` can start a selection. Locked and hidden nodes are
 * never selectable from the canvas, and neither is anything below a locked or
 * hidden group.
 */
function isSelectable(doc: Doc, id: NodeId): boolean {
  let current: NodeId | null = id
  // Walk up so a locked or hidden ancestor vetoes the whole branch.
  while (current !== null) {
    const node: SceneNode | undefined = doc.nodes[current]
    if (!node || !node.visible || node.locked) return false
    current = node.parentId
  }
  return true
}

/**
 * The node a canvas click on `hitId` selects.
 *
 * By default that is the outermost group containing the hit (Figma's
 * behaviour). While a group is entered, a click inside it selects the
 * direct child of that group instead. Returns null when nothing selectable
 * was clicked (locked or hidden nodes, unknown ids).
 */
export function resolveSelectionTarget(
  hitId: NodeId,
  doc: Doc,
  enteredGroupId: NodeId | null,
): NodeId | null {
  if (!doc.nodes[hitId] || !isSelectable(doc, hitId)) return null

  if (enteredGroupId && doc.nodes[enteredGroupId]?.type === 'group') {
    // Climb until the parent is the entered group, or leave it on the way up.
    let current: NodeId = hitId
    while (true) {
      const parentId = doc.nodes[current]?.parentId ?? null
      if (parentId === enteredGroupId) return current
      if (parentId === null) break
      current = parentId
    }
  }

  let target: NodeId = hitId
  let parentId = doc.nodes[hitId]!.parentId
  while (parentId !== null) {
    target = parentId
    parentId = doc.nodes[parentId]?.parentId ?? null
  }
  return target
}

/**
 * The selectable targets whose axis-aligned bounding box intersects `rect`.
 *
 * Every target follows the same rule as a click (see
 * resolveSelectionTarget): inside an entered group it is the direct child
 * of that group, anywhere else it is a top-level node. Locked and hidden
 * nodes are skipped. The result keeps document order, bottom-most first.
 */
export function marqueeSelect(doc: Doc, rect: Rect, enteredGroupId: NodeId | null): NodeId[] {
  const entered =
    enteredGroupId && doc.nodes[enteredGroupId]?.type === 'group' ? enteredGroupId : null

  // Candidates in layer order. The entered group contributes its own children,
  // at the group's position in the list, instead of itself.
  const candidates: NodeId[] = []
  for (const id of doc.childrenByParent[ROOT] ?? []) {
    if (id === entered) candidates.push(...(doc.childrenByParent[entered] ?? []))
    else candidates.push(id)
  }

  const out: NodeId[] = []
  for (const id of candidates) {
    const node = doc.nodes[id]
    if (!node || !rectsIntersect(bboxOf(node), rect)) continue
    const target = resolveSelectionTarget(id, doc, enteredGroupId)
    if (target === id) out.push(id)
  }
  return out
}
