import { isLabelable } from '@/editor/model/nodeKinds'
import type { Doc } from '@/editor/model/types'
import { useSelectionStore } from './selectionStore'
import { useUIStore } from './uiStore'

/** Whether the node's text can be edited in place: its own text or its label. */
function editableText(node: Doc['nodes'][string] | undefined): boolean {
  if (!node) return false
  return node.type === 'text' || isLabelable(node)
}

/** Drop references to nodes that no longer exist (or changed type) after any doc change. */
export function pruneStores(doc: Doc): void {
  useSelectionStore.getState().prune(doc)

  const ui = useUIStore.getState()
  const patch: {
    editingTextId?: null
    pathEditingId?: null
    anchorSelection?: number[]
  } = {}

  if (ui.editingTextId && !editableText(doc.nodes[ui.editingTextId])) {
    patch.editingTextId = null
  }

  let pathId = ui.pathEditingId
  if (pathId && doc.nodes[pathId]?.type !== 'path') {
    patch.pathEditingId = null
    pathId = null
  }

  if (!pathId) {
    if (ui.anchorSelection.length > 0) patch.anchorSelection = []
  } else {
    const node = doc.nodes[pathId]
    if (node?.type === 'path') {
      const count = node.points.length
      const next = ui.anchorSelection.filter((i) => Number.isInteger(i) && i >= 0 && i < count)
      if (next.length !== ui.anchorSelection.length) patch.anchorSelection = next
    }
  }

  if (Object.keys(patch).length > 0) useUIStore.setState(patch)
}