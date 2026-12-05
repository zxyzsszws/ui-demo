import { createPath } from '@/editor/model/factory'
import { fitPathBox } from '@/editor/model/pathBox'
import type { NodeId, PathPoint, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { DRAG_THRESHOLD, type Tool } from './toolRegistry'

/** Screen-pixel radius around the first anchor that closes the path. */
const CLOSE_PX = 8

function travel(from: Vec2, to: Vec2): number {
  return Math.hypot(to.x - from.x, to.y - from.y)
}

/**
 * The pen: clicks add corner points, press-drag pulls symmetric bezier
 * handles, clicking the first point closes the path. Enter/Esc finish,
 * Backspace removes the last point (and the path when it empties). The whole
 * session is one history step; the node only exists in the document once the
 * first point is placed.
 */
export function makePenTool(): Tool {
  let pathId: NodeId | null = null
  let pressed = false
  let pointerId = -1
  let startScreen: Vec2 = { x: 0, y: 0 }
  let dragged = false
  let open = false

  /**
   * The anchors of the path being drawn, as world positions. The document
   * stores them relative to the node box, so the tool converts on the way out.
   */
  const points = (): PathPoint[] => {
    if (!pathId) return []
    const n = useDocumentStore.getState().doc.nodes[pathId]
    if (n?.type !== 'path') return []
    return n.points.map((p) => ({ ...p, x: n.x + p.x, y: n.y + p.y }))
  }

  /**
   * Store the anchors (world positions) and tighten the node box around them,
   * so the path is drawn exactly where the pointer went.
   */
  const writePoints = (next: PathPoint[], closed?: boolean): void => {
    if (!pathId) return
    useDocumentStore.getState().mutate((draft) => {
      const n = draft.nodes[pathId!]
      if (n?.type !== 'path') return
      const fitted = fitPathBox(
        { x: n.x, y: n.y, width: n.width, height: n.height },
        next,
        n.rotation,
      )
      n.points = fitted.points
      n.x = fitted.box.x
      n.y = fitted.box.y
      n.width = fitted.box.width
      n.height = fitted.box.height
      if (closed !== undefined) n.closed = closed
    })
  }

  const finish = (): void => {
    useUIStore.getState().setPenPreview(null)
    if (open) {
      useDocumentStore.getState().end()
      open = false
    }
    if (pathId) {
      const doc = useDocumentStore.getState().doc
      const n = doc.nodes[pathId]
      if (n?.type === 'path' && n.points.length < 2) {
        useDocumentStore.getState().removeNodes([pathId])
        pruneStores(useDocumentStore.getState().doc)
      } else if (n) {
        useSelectionStore.getState().select([pathId])
      }
    }
    pathId = null
    pressed = false
    // The pen stays active: the next click starts a new path. Leaving it would
    // force a tool switch between every path, which is the opposite of drawing.
  }

  return {
    cursor: 'crosshair',

    onPointerDown(e) {
      if (pressed) return
      pressed = true
      pointerId = e.pointerId
      startScreen = e.screen
      dragged = false

      const zoom = useUIStore.getState().viewport.zoom
      const pts = points()
      // Clicking near the first anchor closes the path instead of adding.
      if (pathId && pts.length >= 3) {
        const first = pts[0]!
        if (travel(first, e.world) <= CLOSE_PX / zoom) {
          writePoints(pts, true)
          pressed = false
          finish()
          return
        }
      }

      if (!pathId) {
        const node = createPath({ x: e.world.x, y: e.world.y, width: 0, height: 0, points: [] })
        pathId = node.id
        useDocumentStore.getState().begin('钢笔路径')
        open = true
        useDocumentStore.getState().addNode(node)
      }
      writePoints([...pts, { x: e.world.x, y: e.world.y, handleIn: null, handleOut: null }])
    },

    onPointerMove(e) {
      // Rubber-band segment from the last anchor to the cursor, so the user
      // sees where the next point will connect before committing to it.
      if (!pressed && pathId) {
        const last = points().at(-1)
        useUIStore
          .getState()
          .setPenPreview(last ? { from: { x: last.x, y: last.y }, to: e.world } : null)
      }
      if (!pressed || e.pointerId !== pointerId || !pathId) return
      if (!dragged && travel(startScreen, e.screen) < DRAG_THRESHOLD) return
      dragged = true
      const pts = [...points()]
      const last = pts[pts.length - 1]
      if (!last) return
      const rel = { x: e.world.x - last.x, y: e.world.y - last.y }
      pts[pts.length - 1] = { ...last, handleOut: rel, handleIn: { x: -rel.x || 0, y: -rel.y || 0 } }
      writePoints(pts)
    },

    onPointerUp(e) {
      if (!pressed || e.pointerId !== pointerId) return
      pressed = false
    },

    onKeyDown(e) {
      if (e.key === 'Enter' || e.key === 'Escape') {
        finish()
        return true
      }
      if (e.key === 'Backspace' && pathId) {
        const pts = points()
        const next = pts.slice(0, -1)
        if (next.length === 0) {
          useDocumentStore.getState().removeNodes([pathId])
          if (open) {
            useDocumentStore.getState().end()
            open = false
          }
          pathId = null
          pruneStores(useDocumentStore.getState().doc)
        } else {
          writePoints(next)
        }
        return true
      }
      return false
    },

    onDeactivate() {
      if (pathId) finish()
      else useUIStore.getState().setPenPreview(null)
    },
  }
}
