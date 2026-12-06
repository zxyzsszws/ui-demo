import { produce } from 'immer'
import { create } from 'zustand'
import { isContainer } from '@/editor/kinds'
import { connectorsBoundTo, syncConnectors } from '@/editor/model/connector'
import { bboxOf, unionRects } from '@/editor/model/geometry'
import { ROOT, type Doc, type NodeId, type Rect, type SceneNode } from '@/editor/model/types'

interface HistoryEntry {
  doc: Doc
  label: string
}

const MAX_HISTORY = 100

let undoStack: HistoryEntry[] = []
let redoStack: HistoryEntry[] = []
let txDepth = 0
let txBase: Doc | null = null
let txLabel = ''

export interface DocumentState {
  doc: Doc
  begin: (label: string) => void
  end: () => void
  mutate: (fn: (draft: Doc) => void) => void
  addNode: (node: SceneNode, parentId?: NodeId | null) => void
  removeNodes: (ids: NodeId[]) => void
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean
  historyDepth: () => number
  loadDoc: (doc: Doc) => void
}

function syncGroupBounds(doc: Doc): void {
  const compute = (id: NodeId): Rect | null => {
    const node = doc.nodes[id]
    if (!node) return null
    if (!isContainer(node)) return bboxOf(node)
    const kids = doc.childrenByParent[id] ?? []
    const rects: Rect[] = []
    for (const kid of kids) {
      const r = compute(kid)
      if (r) rects.push(r)
    }
    const union = unionRects(rects)
    if (!union) {
      node.width = 0
      node.height = 0
      return { x: node.x, y: node.y, width: 0, height: 0 }
    }
    node.x = union.x
    node.y = union.y
    node.width = union.width
    node.height = union.height
    return union
  }
  for (const id of doc.childrenByParent[ROOT] ?? []) compute(id)
}

function collectDescendants(doc: Doc, id: NodeId, out: NodeId[]): void {
  const kids = doc.childrenByParent[id] ?? []
  for (const kid of kids) {
    out.push(kid)
    collectDescendants(doc, kid, out)
  }
}

export const useDocumentStore = create<DocumentState>()((set, get) => ({
  doc: { nodes: {}, childrenByParent: { [ROOT]: [] } },

  begin(label) {
    if (txDepth === 0) {
      txBase = get().doc
      txLabel = label
      redoStack = []
    }
    txDepth += 1
  },

  end() {
    if (txDepth === 0) return
    txDepth -= 1
    if (txDepth > 0) return
    const base = txBase
    txBase = null
    if (!base) return
    if (base !== get().doc) {
      undoStack.push({ doc: base, label: txLabel })
      if (undoStack.length > MAX_HISTORY) undoStack.shift()
    }
  },

  mutate(fn) {
    const next = produce(get().doc, (draft) => {
      fn(draft)
      syncGroupBounds(draft)
      syncConnectors(draft)
    })
    if (next !== get().doc) set({ doc: next })
  },

  addNode(node, parentId = null) {
    get().begin('添加图形')
    try {
      get().mutate((draft) => {
        const key = parentId ?? ROOT
        draft.nodes[node.id] = { ...node, parentId } as SceneNode
        const list = draft.childrenByParent[key] ?? []
        draft.childrenByParent[key] = [...list, node.id]
      })
    } finally {
      get().end()
    }
  },

  removeNodes(ids) {
    get().begin('删除')
    try {
      get().mutate((draft) => {
        const doomed = new Set<NodeId>()
        for (const id of ids) {
          if (!draft.nodes[id]) continue
          doomed.add(id)
          const kids: NodeId[] = []
          collectDescendants(draft, id, kids)
          for (const kid of kids) doomed.add(kid)
        }
        // A connector whose bound node disappears goes with it.
        for (const id of connectorsBoundTo(draft, doomed)) doomed.add(id)
        for (const id of doomed) {
          const node = draft.nodes[id]
          if (!node) continue
          delete draft.nodes[id]
          delete draft.childrenByParent[id]
          const parentKey = node.parentId ?? ROOT
          const list = draft.childrenByParent[parentKey]
          if (list) draft.childrenByParent[parentKey] = list.filter((x) => x !== id)
        }
      })
    } finally {
      get().end()
    }
  },

  undo() {
    if (txDepth > 0) return
    const entry = undoStack.pop()
    if (!entry) return
    redoStack.push({ doc: get().doc, label: entry.label })
    set({ doc: entry.doc })
  },

  redo() {
    if (txDepth > 0) return
    const entry = redoStack.pop()
    if (!entry) return
    undoStack.push({ doc: get().doc, label: entry.label })
    set({ doc: entry.doc })
  },

  canUndo() {
    return undoStack.length > 0
  },

  canRedo() {
    return redoStack.length > 0
  },

  historyDepth() {
    return undoStack.length
  },

  loadDoc(doc) {
    undoStack = []
    redoStack = []
    txDepth = 0
    txBase = null
    // Derived geometry (group bounds, connector ends) travels with the file;
    // the next mutation re-derives it.
    set({ doc })
  },
}))
