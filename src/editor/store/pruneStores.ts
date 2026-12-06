import { isLabelable } from '@/editor/kinds'
import type { Doc } from '@/editor/model/types'
import { useSelectionStore } from './selectionStore'
import { useUIStore } from './uiStore'

/** Drop references to nodes that no longer exist (or changed type) after any doc change. */
export function pruneStores(doc: Doc): void {
  useSelectionStore.getState().prune(doc)

  const ui = useUIStore.getState()
  const patch: {
    editingTextId?: null
    pathEditingId?: null
    anchorSelection?: number[]
  } = {}

  // Text editing targets either a text node or the label inside a shape.
  const edited = ui.editingTextId ? doc.nodes[ui.editingTextId] : undefined
  if (ui.editingTextId && edited?.type !== 'text' && !(edited && isLabelable(edited))) {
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