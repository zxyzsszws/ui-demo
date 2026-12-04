import {
  deleteAnchors,
  insertAnchor,
  mirrorHandle,
  nearestOnPath,
  toggleSmooth,
} from '@/editor/model/bezier'
import type { NodeId, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useUIStore } from '@/editor/store/uiStore'

/** Run one path mutation as a single history step. */
function edit(pathId: NodeId, fn: (points: import('@/editor/model/types').PathPoint[], closed: boolean) => { points: import('@/editor/model/types').PathPoint[]; closed?: boolean } | null): void {
  const store = useDocumentStore.getState()
  store.begin('路径编辑')
  try {
    store.mutate((draft) => {
      const n = draft.nodes[pathId]
      if (n?.type !== 'path') return
      const result = fn(n.points, n.closed)
      if (!result) return
      n.points = result.points
      if (result.closed !== undefined) n.closed = result.closed
      if (n.points.length > 0) {
        const xs = n.points.map((p) => p.x)
        const ys = n.points.map((p) => p.y)
        n.x = Math.min(...xs)
        n.y = Math.min(...ys)
        n.width = Math.max(...xs) - n.x
        n.height = Math.max(...ys) - n.y
      }
    })
  } finally {
    store.end()
  }
  // A path with fewer than two points cannot render: remove it and clean up.
  const doc = useDocumentStore.getState().doc
  const n = doc.nodes[pathId]
  if (n?.type === 'path' && n.points.length < 2) {
    useDocumentStore.getState().removeNodes([pathId])
    pruneStores(useDocumentStore.getState().doc)
  }
}

/** Move an anchor to an absolute world position; handles stay relative. */
export function moveAnchor(pathId: NodeId, index: number, to: Vec2): void {
  edit(pathId, (points) => {
    const p = points[index]
    if (!p) return null
    const next = [...points]
    next[index] = { ...p, x: to.x, y: to.y }
    return { points: next }
  })
}

/** Drag one handle to an absolute point, mirroring the other unless alt. */
export function moveHandle(pathId: NodeId, index: number, which: 'in' | 'out', to: Vec2, breakSymmetry: boolean): void {
  edit(pathId, (points) => ({ points: mirrorHandle(points, index, which, to, breakSymmetry) }))
}

/** Insert an anchor at the path point nearest to `at`. */
export function insertAnchorAt(pathId: NodeId, at: Vec2): void {
  const doc = useDocumentStore.getState().doc
  const n = doc.nodes[pathId]
  if (n?.type !== 'path') return
  const zoom = useUIStore.getState().viewport.zoom
  const hit = nearestOnPath(n.points, n.closed, at, zoom)
  if (hit.segment < 0) return
  edit(pathId, (points) => ({ points: insertAnchor(points, hit.segment, hit.t) }))
}

/** Delete the currently selected anchors; removes the node below two points. */
export function deleteSelectedAnchors(pathId: NodeId): void {
  const indices = useUIStore.getState().anchorSelection
  if (indices.length === 0) return
  edit(pathId, (points) => ({ points: deleteAnchors(points, indices) }))
  useUIStore.getState().setAnchorSelection([])
}

/** Toggle an anchor between corner and smooth. */
export function toggleAnchorSmooth(pathId: NodeId, index: number): void {
  edit(pathId, (points) => ({ points: toggleSmooth(points, index) }))
}

/** Replace the anchor selection in the ui store. */
export function setAnchorSelection(indices: number[]): void {
  useUIStore.getState().setAnchorSelection(indices)
}
