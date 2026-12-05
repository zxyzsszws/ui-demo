import {
  deleteAnchors,
  insertAnchor,
  mirrorHandle,
  nearestOnPath,
  toggleSmooth,
} from '@/editor/model/bezier'
import { rotatePoint } from '@/editor/model/geometry'
import { fitPathBox } from '@/editor/model/pathBox'
import type { NodeId, PathPoint, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useUIStore } from '@/editor/store/uiStore'

/**
 * Run one path mutation as a single history step.
 *
 * The document stores anchors relative to the node box. `fn` receives them as
 * world positions and returns world positions, so it can take the world
 * coordinates the pointer produces; the box is then tightened around the
 * anchors without moving them on the canvas.
 */
function edit(
  pathId: NodeId,
  fn: (points: PathPoint[], closed: boolean) => { points: PathPoint[]; closed?: boolean } | null,
): void {
  const store = useDocumentStore.getState()
  store.begin('路径编辑')
  try {
    store.mutate((draft) => {
      const n = draft.nodes[pathId]
      if (n?.type !== 'path') return
      // Anchors are box-relative and the node may be rotated, so the world
      // position of an anchor includes the rotation about the box centre.
      const center = { x: n.x + n.width / 2, y: n.y + n.height / 2 }
      const world = n.points.map((p) => {
        const abs = rotatePoint({ x: n.x + p.x, y: n.y + p.y }, center, n.rotation)
        return { ...p, x: abs.x, y: abs.y }
      })
      const result = fn(world, n.closed)
      if (!result) return
      const fitted = fitPathBox(
        { x: n.x, y: n.y, width: n.width, height: n.height },
        result.points,
        n.rotation,
      )
      n.points = fitted.points
      if (result.closed !== undefined) n.closed = result.closed
      n.x = fitted.box.x
      n.y = fitted.box.y
      n.width = fitted.box.width
      n.height = fitted.box.height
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
  // The document holds box-relative anchors; the search runs in world space.
  const center = { x: n.x + n.width / 2, y: n.y + n.height / 2 }
  const world = n.points.map((p) => {
    const abs = rotatePoint({ x: n.x + p.x, y: n.y + p.y }, center, n.rotation)
    return { ...p, x: abs.x, y: abs.y }
  })
  const hit = nearestOnPath(world, n.closed, at, zoom)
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
