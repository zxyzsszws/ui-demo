import { bboxOf, unionRects } from '@/editor/model/geometry'
import type { NodeId, Rect } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'

export type AlignEdge = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

/**
 * Align the selection to one edge of its union bounding box. Positions are
 * adjusted through the axis-aligned box so rotated nodes land correctly:
 * the node's own x/y shifts by the same amount its AABB edge moves.
 */
export function alignNodes(ids: NodeId[], edge: AlignEdge): void {
  const doc = useDocumentStore.getState().doc
  const nodes = ids.map((id) => doc.nodes[id]).filter((n) => n !== undefined)
  if (nodes.length < 2) return
  const boxes = nodes.map((n) => ({ id: n.id, box: bboxOf(n) }))
  const union = unionRects(boxes.map((b) => b.box))!

  const store = useDocumentStore.getState()
  store.begin('对齐')
  try {
    store.mutate((draft) => {
      for (const { id, box } of boxes) {
        const n = draft.nodes[id]
        if (!n) continue
        switch (edge) {
          case 'left':
            n.x += union.x - box.x
            break
          case 'right':
            n.x += union.x + union.width - (box.x + box.width)
            break
          case 'hcenter':
            n.x += union.x + union.width / 2 - (box.x + box.width / 2)
            break
          case 'top':
            n.y += union.y - box.y
            break
          case 'bottom':
            n.y += union.y + union.height - (box.y + box.height)
            break
          case 'vcenter':
            n.y += union.y + union.height / 2 - (box.y + box.height / 2)
            break
        }
      }
    })
  } finally {
    store.end()
  }
}

/**
 * Distribute the selection with equal gaps along an axis. The outermost
 * nodes stay fixed; the rest are placed so every gap between adjacent boxes
 * is the same. Needs at least three nodes.
 */
export function distributeNodes(ids: NodeId[], axis: 'h' | 'v'): void {
  const doc = useDocumentStore.getState().doc
  const items = ids
    .map((id) => doc.nodes[id])
    .filter((n) => n !== undefined)
    .map((n) => ({ id: n.id, box: bboxOf(n) }))
  if (items.length < 3) return

  const start = (r: Rect): number => (axis === 'h' ? r.x : r.y)
  const size = (r: Rect): number => (axis === 'h' ? r.width : r.height)
  items.sort((a, b) => start(a.box) - start(b.box))

  const first = items[0]!
  const last = items[items.length - 1]!
  const span = start(last.box) + size(last.box) - start(first.box)
  const totalSize = items.reduce((sum, it) => sum + size(it.box), 0)
  const gap = (span - totalSize) / (items.length - 1)

  const store = useDocumentStore.getState()
  store.begin('分布')
  try {
    store.mutate((draft) => {
      let cursor = start(first.box)
      for (const { id, box } of items) {
        const n = draft.nodes[id]
        if (n) {
          const delta = cursor - start(box)
          if (axis === 'h') n.x += delta
          else n.y += delta
        }
        cursor += size(box) + gap
      }
    })
  } finally {
    store.end()
  }
}
