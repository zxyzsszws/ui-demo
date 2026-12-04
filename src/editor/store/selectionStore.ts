import { create } from 'zustand'
import type { Doc, NodeId } from '@/editor/model/types'

export interface SelectionState {
  selectedIds: NodeId[]
  hoveredId: NodeId | null
  enteredGroupId: NodeId | null
  select: (ids: NodeId[]) => void
  toggle: (id: NodeId) => void
  clear: () => void
  setHovered: (id: NodeId | null) => void
  enterGroup: (id: NodeId | null) => void
  prune: (doc: Doc) => void
}

export const useSelectionStore = create<SelectionState>()((set, get) => ({
  selectedIds: [],
  hoveredId: null,
  enteredGroupId: null,

  select(ids) {
    set({ selectedIds: [...ids] })
  },

  toggle(id) {
    const cur = get().selectedIds
    set({
      selectedIds: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    })
  },

  clear() {
    set({ selectedIds: [] })
  },

  setHovered(id) {
    if (get().hoveredId !== id) set({ hoveredId: id })
  },

  enterGroup(id) {
    set({ enteredGroupId: id })
  },

  prune(doc) {
    const { selectedIds, hoveredId, enteredGroupId } = get()
    const next = selectedIds.filter((id) => doc.nodes[id])
    const patch: Partial<SelectionState> = {}
    if (next.length !== selectedIds.length) patch.selectedIds = next
    if (hoveredId && !doc.nodes[hoveredId]) patch.hoveredId = null
    if (enteredGroupId && doc.nodes[enteredGroupId]?.type !== 'group') {
      patch.enteredGroupId = null
    }
    if (Object.keys(patch).length > 0) set(patch)
  },
}))