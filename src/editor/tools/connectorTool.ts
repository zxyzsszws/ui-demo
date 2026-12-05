import { nearestSide } from '@/editor/model/connector'
import { createConnector } from '@/editor/model/factory'
import type { ConnectorEnd, NodeId, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import type { Tool } from './toolRegistry'

/** The node a press/release lands on, if it is a shape a connector can attach to. */
function attachableNode(hitId: NodeId | null): NodeId | null {
  if (!hitId) return null
  const node = useDocumentStore.getState().doc.nodes[hitId]
  if (!node || node.locked || !node.visible) return null
  // Groups and connectors have no meaningful side to attach to.
  if (node.type === 'group' || node.type === 'connector') return null
  return node.id
}

/**
 * The connector tool: press on a shape and drag to another shape to link them.
 *
 * Each end binds to the side of its shape that faces the pointer, so the line
 * leaves and enters the shapes at their nearest edges. Releasing on empty
 * canvas leaves that end free at the release point. A drag that does not start
 * on a shape, or that starts and ends on the same shape, creates nothing.
 */
export function makeConnectorTool(): Tool {
  let fromNode: NodeId | null = null
  let fromPoint: Vec2 = { x: 0, y: 0 }
  let active = false

  const reset = (): void => {
    fromNode = null
    active = false
    useUIStore.getState().setDraft(null)
  }

  return {
    cursor: 'crosshair',

    onPointerDown(e) {
      if (active) return
      const nodeId = attachableNode(e.hitId)
      if (!nodeId) return
      active = true
      fromNode = nodeId
      fromPoint = e.world
    },

    onPointerMove(e) {
      if (!active || !fromNode) return
      // Preview the line from the bound shape to the pointer.
      const node = useDocumentStore.getState().doc.nodes[fromNode]
      if (!node) return
      const start = { x: node.x + node.width / 2, y: node.y + node.height / 2 }
      useUIStore.getState().setDraft({
        kind: 'line',
        rect: {
          x: Math.min(start.x, e.world.x),
          y: Math.min(start.y, e.world.y),
          width: Math.abs(e.world.x - start.x),
          height: Math.abs(e.world.y - start.y),
        },
      })
    },

    onPointerUp(e) {
      if (!active || !fromNode) return
      const startId = fromNode
      reset()

      const endNode = attachableNode(e.hitId)
      if (endNode === startId) return

      const doc = useDocumentStore.getState().doc
      const startNode = doc.nodes[startId]
      if (!startNode) return

      const from: ConnectorEnd = { nodeId: startId, side: nearestSide(startNode, fromPoint) }
      const to: ConnectorEnd = endNode
        ? { nodeId: endNode, side: nearestSide(doc.nodes[endNode]!, e.world) }
        : { point: e.world }

      const connector = createConnector({ x: e.world.x, y: e.world.y, from, to })
      const store = useDocumentStore.getState()
      store.begin('创建连线')
      try {
        store.addNode(connector)
      } finally {
        store.end()
      }
      useSelectionStore.getState().select([connector.id])
      useUIStore.getState().setTool('select')
    },

    onDeactivate: reset,
  }
}
