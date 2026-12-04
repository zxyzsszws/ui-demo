import { bboxOf, unionRects } from '@/editor/model/geometry'
import { computeSnap } from '@/editor/model/snap'
import {
  applyMove,
  applyResize,
  applyRotate,
  type HandleId,
} from '@/editor/model/transform'
import { ROOT, type Doc, type NodeId, type Rect, type SceneNode, type Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'

/** The selection plus the descendants of any selected group, in tree order. */
export function selectionWithDescendants(doc: Doc, ids: NodeId[]): SceneNode[] {
  const out: SceneNode[] = []
  const seen = new Set<NodeId>()
  const walk = (id: NodeId): void => {
    if (seen.has(id)) return
    seen.add(id)
    const node = doc.nodes[id]
    if (!node) return
    out.push(node)
    if (node.type === 'group') {
      for (const kid of doc.childrenByParent[id] ?? []) walk(kid)
    }
  }
  for (const id of ids) walk(id)
  return out
}

/** The union bounding box of the current selection, or null when empty. */
export function selectionBox(doc: Doc, ids: NodeId[]): Rect | null {
  const nodes = ids.map((id) => doc.nodes[id]).filter((n) => n !== undefined)
  return unionRects(nodes.map(bboxOf))
}

/** Write per-node patches into the document inside the caller's transaction. */
export function writePatches(patches: Map<NodeId, Partial<SceneNode>>): void {
  if (patches.size === 0) return
  useDocumentStore.getState().mutate((draft) => {
    for (const [id, patch] of patches) {
      const node = draft.nodes[id]
      if (node) Object.assign(node, patch)
    }
  })
}

export interface TransformSession {
  kind: 'move' | 'resize' | 'rotate'
  /** Selection ids at press time (groups included). */
  ids: NodeId[]
  /** Snapshot of the affected nodes at press time; deltas apply to this base. */
  base: SceneNode[]
  box: Rect
  startWorld: Vec2
  handle?: HandleId
  /** Angle from the box center to the press point, degrees. */
  startAngle?: number
}

/** Begin a transform session over the current selection. Opens the history transaction. */
export function beginTransform(
  kind: TransformSession['kind'],
  startWorld: Vec2,
  handle?: HandleId,
): TransformSession | null {
  const doc = useDocumentStore.getState().doc
  const ids = [...useSelectionStore.getState().selectedIds]
  const box = selectionBox(doc, ids)
  if (!box || ids.length === 0) return null
  const base = selectionWithDescendants(doc, ids)
  const session: TransformSession = { kind, ids, base, box, startWorld, handle }
  if (kind === 'rotate') {
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    session.startAngle = (Math.atan2(startWorld.y - cy, startWorld.x - cx) * 180) / Math.PI
  }
  useDocumentStore.getState().begin('变换')
  return session
}

/** Apply the pointer's current position to the session's base snapshot. */
export function updateTransform(session: TransformSession, e: { world: Vec2; shift: boolean; alt: boolean; meta: boolean }): void {
  const delta = { x: e.world.x - session.startWorld.x, y: e.world.y - session.startWorld.y }
  let patches: Map<NodeId, Partial<SceneNode>>
  switch (session.kind) {
    case 'move': {
      // Snap the moved selection box against visible, unlocked siblings.
      const doc = useDocumentStore.getState().doc
      const movedBox: Rect = {
        x: session.box.x + delta.x,
        y: session.box.y + delta.y,
        width: session.box.width,
        height: session.box.height,
      }
      const selected = new Set(session.ids)
      const level = doc.nodes[session.ids[0]!]?.parentId ?? ROOT
      const candidates = (doc.childrenByParent[level] ?? [])
        .filter((id) => !selected.has(id))
        .map((id) => doc.nodes[id])
        .filter((n): n is SceneNode => n !== undefined && n.visible && !n.locked)
        .map(bboxOf)
      const zoom = useUIStore.getState().viewport.zoom
      const snap = computeSnap(movedBox, candidates, zoom)
      useUIStore.getState().setGuides(snap.guides)
      patches = applyMove(session.base, delta, { snap: snap.delta })
      break
    }
    case 'resize':
      patches = applyResize(session.base, session.box, session.handle!, delta, {
        shift: e.shift,
        alt: e.alt,
        scaleStroke: e.meta,
      })
      break
    case 'rotate': {
      const cx = session.box.x + session.box.width / 2
      const cy = session.box.y + session.box.height / 2
      const angle = (Math.atan2(e.world.y - cy, e.world.x - cx) * 180) / Math.PI
      patches = applyRotate(session.base, { x: cx, y: cy }, angle - session.startAngle!, {
        shift: e.shift,
      })
      break
    }
  }
  writePatches(patches)
}

/** Close the session's history transaction and clear any guides. */
export function endTransform(): void {
  useDocumentStore.getState().end()
  useUIStore.getState().setGuides([])
}
