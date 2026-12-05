import { createGroup } from '@/editor/model/factory'
import { newId } from '@/editor/model/ids'
import { ROOT, type Doc, type NodeId, type SceneNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useSelectionStore } from '@/editor/store/selectionStore'

/** Run `fn` inside one history transaction. */
function transaction(label: string, fn: (draft: Doc) => void): void {
  const store = useDocumentStore.getState()
  store.begin(label)
  try {
    store.mutate(fn)
  } finally {
    store.end()
  }
}

/** The parent key of a node ('root' for top-level). */
function parentKey(doc: Doc, id: NodeId): NodeId {
  return doc.nodes[id]?.parentId ?? ROOT
}

/** Ids in the order they appear across their levels, filtered to existing nodes. */
function existing(doc: Doc, ids: NodeId[]): NodeId[] {
  return ids.filter((id) => doc.nodes[id])
}

/** Move ids to the end (front) or start (back) of their own level, keeping relative order. */
function reorderLevel(ids: NodeId[], toFront: boolean): void {
  const doc = useDocumentStore.getState().doc
  const wanted = new Set(existing(doc, ids))
  if (wanted.size === 0) return
  // Group by level so each level reorders independently.
  const levels = new Map<NodeId, NodeId[]>()
  for (const id of wanted) {
    const key = parentKey(doc, id)
    if (!levels.has(key)) levels.set(key, [])
    levels.get(key)!.push(id)
  }
  let changed = false
  transaction(toFront ? '置顶' : '置底', (draft) => {
    for (const key of levels.keys()) {
      const list = draft.childrenByParent[key] ?? []
      const rest = list.filter((id) => !wanted.has(id))
      // Keep the moved ids in their current relative order.
      const ordered = list.filter((id) => wanted.has(id))
      const next = toFront ? [...rest, ...ordered] : [...ordered, ...rest]
      if (next.some((id, i) => id !== list[i])) changed = true
      draft.childrenByParent[key] = next
    }
  })
  if (!changed) {
    // Nothing moved: drop the empty transaction by undoing it is wrong; instead
    // the transaction recorded no change because mutate produced an equal doc?
    // Immer still creates a new doc when arrays are reassigned, so pop it here.
    useDocumentStore.getState().undo()
  }
}

export function bringToFront(ids: NodeId[]): void {
  reorderLevel(ids, true)
}

export function sendToBack(ids: NodeId[]): void {
  reorderLevel(ids, false)
}

/** Step ids one slot toward the front/back within their level. */
function step(ids: NodeId[], dir: 1 | -1): void {
  const doc = useDocumentStore.getState().doc
  const wanted = new Set(existing(doc, ids))
  if (wanted.size === 0) return
  let changed = false
  transaction(dir === 1 ? '上移一层' : '下移一层', (draft) => {
    const levels = new Set<NodeId>()
    for (const id of wanted) levels.add(parentKey(draft, id))
    for (const key of levels) {
      const list = [...(draft.childrenByParent[key] ?? [])]
      // Walk in the direction of travel so swaps don't cascade.
      const indices = list
        .map((id, i) => (wanted.has(id) ? i : -1))
        .filter((i) => i >= 0)
      if (dir === 1) indices.reverse()
      for (const i of indices) {
        const j = i + dir
        if (j < 0 || j >= list.length || wanted.has(list[j]!)) continue
        ;[list[i], list[j]] = [list[j]!, list[i]!]
        changed = true
      }
      draft.childrenByParent[key] = list
    }
  })
  if (!changed) useDocumentStore.getState().undo()
}

export function bringForward(ids: NodeId[]): void {
  step(ids, 1)
}

export function sendBackward(ids: NodeId[]): void {
  step(ids, -1)
}

/**
 * Group the ids (≥2, same or mixed levels are taken as-is) under a new group
 * inserted at the highest selected position of the first selected node's
 * level. Children keep their original relative order. Returns the group id.
 */
export function groupNodes(ids: NodeId[]): NodeId | null {
  const doc = useDocumentStore.getState().doc
  const wanted = existing(doc, ids)
  if (wanted.length < 2) return null
  const gid = newId('g')
  transaction('分组', (draft) => {
    const key = parentKey(draft, wanted[0]!)
    const list = draft.childrenByParent[key] ?? []
    // Highest position among the selected nodes that live on this level.
    const positions = wanted
      .filter((id) => parentKey(draft, id) === key)
      .map((id) => list.indexOf(id))
      .filter((i) => i >= 0)
    const ordered = list.filter((id) => wanted.includes(id))
    const rest = list.filter((id) => !wanted.includes(id))
    // Nodes from other levels join the group too, appended in document order.
    const outsiders = wanted.filter((id) => parentKey(draft, id) !== key)
    for (const id of outsiders) {
      const oldKey = parentKey(draft, id)
      draft.childrenByParent[oldKey] = (draft.childrenByParent[oldKey] ?? []).filter((x) => x !== id)
    }
    const children = [...ordered, ...outsiders]
    const group = createGroup({ id: gid, x: 0, y: 0 })
    group.parentId = key === ROOT ? null : key
    draft.nodes[gid] = group
    draft.childrenByParent[gid] = children
    for (const id of children) {
      const n = draft.nodes[id]
      if (n) n.parentId = gid
    }
    // The group takes the topmost selected node's slot: count how many
    // non-selected nodes sit below that position in the original list. With
    // [a,b,c] and a,c selected, maxPos=2, rest below = [b] → insert at 1 →
    // [b, g]. With [c,g2] and both selected, rest below = [] → insert at 0.
    const remaining = rest
    const maxPos = positions.length > 0 ? Math.max(...positions) : -1
    const insertAt = list.slice(0, maxPos + 1).filter((id) => !wanted.includes(id)).length
    const clamped = Math.max(0, Math.min(insertAt, remaining.length))
    draft.childrenByParent[key] = [...remaining.slice(0, clamped), gid, ...remaining.slice(clamped)]
  })
  useSelectionStore.getState().select([gid])
  return gid
}

/**
 * Dissolve the given groups: children return to the group's level at its
 * position, in order. Returns the dissolved group ids. Nested groups survive
 * one level at a time.
 */
export function ungroupNodes(ids: NodeId[]): NodeId[] {
  const doc = useDocumentStore.getState().doc
  const groups = existing(doc, ids).filter((id) => doc.nodes[id]?.type === 'group')
  if (groups.length === 0) return []
  const released: NodeId[] = []
  transaction('解组', (draft) => {
    for (const gid of groups) {
      const key = parentKey(draft, gid)
      const list = draft.childrenByParent[key] ?? []
      const at = list.indexOf(gid)
      const children = draft.childrenByParent[gid] ?? []
      for (const id of children) {
        const n = draft.nodes[id]
        if (n) n.parentId = key === ROOT ? null : key
        released.push(id)
      }
      draft.childrenByParent[key] = [
        ...list.slice(0, at),
        ...children,
        ...list.slice(at + 1),
      ]
      delete draft.nodes[gid]
      delete draft.childrenByParent[gid]
    }
  })
  pruneStores(useDocumentStore.getState().doc)
  useSelectionStore.getState().select(released)
  return groups
}

/** Deep-copy nodes (with descendants), offset 10px, inserted after each original. */
export function duplicateNodes(ids: NodeId[]): NodeId[] {
  const doc = useDocumentStore.getState().doc
  const wanted = existing(doc, ids)
  if (wanted.length === 0) return []
  const copies: NodeId[] = []
  transaction('复制', (draft) => {
    /** New id of every cloned node, so a cloned connector can re-bind to its clones. */
    const remap = new Map<NodeId, NodeId>()
    const cloneTree = (srcId: NodeId, newParent: NodeId | null, offset: boolean): NodeId => {
      const src = draft.nodes[srcId]!
      const id = newId()
      const copy: SceneNode = {
        ...src,
        id,
        parentId: newParent,
        x: src.x + (offset ? 10 : 0),
        y: src.y + (offset ? 10 : 0),
      }
      draft.nodes[id] = copy
      remap.set(srcId, id)
      const kids = draft.childrenByParent[srcId] ?? []
      if (kids.length > 0) {
        draft.childrenByParent[id] = kids.map((kid) => cloneTree(kid, id, offset))
      }
      return id
    }
    for (const srcId of wanted) {
      // Skip nodes whose ancestor is also being duplicated (they come along).
      let p = draft.nodes[srcId]?.parentId ?? null
      let covered = false
      while (p) {
        if (wanted.includes(p)) {
          covered = true
          break
        }
        p = draft.nodes[p]?.parentId ?? null
      }
      if (covered) continue
      const key = parentKey(draft, srcId)
      const id = cloneTree(srcId, key === ROOT ? null : key, true)
      const list = draft.childrenByParent[key] ?? []
      const at = list.indexOf(srcId)
      draft.childrenByParent[key] = [...list.slice(0, at + 1), id, ...list.slice(at + 1)]
      copies.push(id)
    }
    // A connector copied together with the nodes it joins follows the copies;
    // one copied on its own keeps pointing at the originals.
    for (const id of remap.values()) {
      const copy = draft.nodes[id]
      if (copy?.type !== 'connector') continue
      for (const end of [copy.from, copy.to]) {
        const target = end.nodeId ? remap.get(end.nodeId) : undefined
        if (target) end.nodeId = target
      }
    }
  })
  useSelectionStore.getState().select(copies)
  return copies
}

/** Whether `ancestorId` is `id` itself or contains it at any depth. */
function isOrContains(doc: Doc, ancestorId: NodeId, id: NodeId): boolean {
  if (ancestorId === id) return true
  let p = doc.nodes[id]?.parentId ?? null
  while (p) {
    if (p === ancestorId) return true
    p = doc.nodes[p]?.parentId ?? null
  }
  return false
}

/**
 * Move `dragId` relative to `targetId`: before/after on the target's level,
 * or inside the target group (appended at the end). Refuses moves that would
 * put a group inside its own subtree.
 */
export function reorderNodes(
  dragId: NodeId,
  targetId: NodeId,
  position: 'before' | 'after' | 'inside',
): void {
  const doc = useDocumentStore.getState().doc
  if (!doc.nodes[dragId] || !doc.nodes[targetId] || dragId === targetId) return
  if (position === 'inside' && doc.nodes[targetId]?.type !== 'group') return
  if (isOrContains(doc, dragId, targetId)) return
  transaction('重排', (draft) => {
    const oldKey = parentKey(draft, dragId)
    draft.childrenByParent[oldKey] = (draft.childrenByParent[oldKey] ?? []).filter(
      (id) => id !== dragId,
    )
    const newKey = position === 'inside' ? targetId : parentKey(draft, targetId)
    const list = draft.childrenByParent[newKey] ?? []
    let next: NodeId[]
    if (position === 'inside') {
      next = [...list, dragId]
    } else {
      const at = list.indexOf(targetId)
      const insert = position === 'before' ? at : at + 1
      next = [...list.slice(0, insert), dragId, ...list.slice(insert)]
    }
    draft.childrenByParent[newKey] = next
    const n = draft.nodes[dragId]
    if (n) n.parentId = newKey === ROOT ? null : newKey
  })
}
