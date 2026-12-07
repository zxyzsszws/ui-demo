import { bindEnd, bindTargetAt, freeEnd } from '@/editor/model/connector'
import { createConnector } from '@/editor/model/factory'
import { normalizeRect } from '@/editor/model/geometry'
import type { ConnectorEnd, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { DRAG_THRESHOLD, type Tool, type WorldEvent } from './toolRegistry'

function travel(from: Vec2, to: Vec2): number {
  return Math.hypot(to.x - from.x, to.y - from.y)
}

/**
 * Connector creation: press on a shape (or empty space), drag, release on
 * another shape. Each end binds to the edge nearest to where the pointer
 * went; an end released on empty space floats there. Hovering a shape shows
 * its four anchors. After creating, the tool switches back to select with the
 * new connector selected.
 */
export function makeConnectorTool(): Tool {
  let active = false
  let pointerId = -1
  let startScreen: Vec2 = { x: 0, y: 0 }
  let from: ConnectorEnd = freeEnd({ x: 0, y: 0 })

  const reset = (): void => {
    active = false
    pointerId = -1
    useUIStore.getState().setDraft(null)
    useSelectionStore.getState().setHovered(null)
  }

  /** The end the pointer is over: bound to the shape under it, or floating. */
  const endAt = (e: WorldEvent): ConnectorEnd => {
    const doc = useDocumentStore.getState().doc
    const target = bindTargetAt(doc, e.hitIds, e.hitId)
    return target ? bindEnd(target, e.world) : freeEnd(e.world)
  }

  return {
    cursor: 'crosshair',

    onPointerDown(e) {
      if (active) return
      active = true
      pointerId = e.pointerId
      startScreen = e.screen
      from = endAt(e)
    },

    onPointerMove(e) {
      if (!active) {
        // Hovering a shape shows the anchors a connector can start from.
        const doc = useDocumentStore.getState().doc
        const target = bindTargetAt(doc, e.hitIds, e.hitId)
        useSelectionStore.getState().setHovered(target ? target.id : null)
        return
      }
      if (e.pointerId !== pointerId) return
      const start = { x: from.x, y: from.y }
      useUIStore.getState().setDraft({
        kind: 'connector',
        rect: normalizeRect(start, e.world),
        points: [start, e.world],
      })
    },

    onPointerUp(e) {
      if (!active || e.pointerId !== pointerId) return
      const dragged = travel(startScreen, e.screen) >= DRAG_THRESHOLD
      const to = endAt(e)
      reset()
      // A press without a drag, or a line from a point back to itself, draws nothing.
      if (!dragged) return
      if (from.nodeId !== null && from.nodeId === to.nodeId && from.side === to.side) return

      const node = createConnector({ x: 0, y: 0, from, to })
      const store = useDocumentStore.getState()
      store.begin('创建连线')
      try {
        store.addNode(node)
      } finally {
        store.end()
      }
      useSelectionStore.getState().select([node.id])
      useUIStore.getState().setTool('select')
    },

    onDeactivate: reset,
  }
}
