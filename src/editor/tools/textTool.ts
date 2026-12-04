import { createText } from '@/editor/model/factory'
import { measureNode, type TextMeasurer } from '@/editor/model/text'
import { rectFromDrag } from '@/editor/model/shapeDraft'
import type { Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { DRAG_THRESHOLD, type Tool } from './toolRegistry'

function travel(from: Vec2, to: Vec2): number {
  return Math.hypot(to.x - from.x, to.y - from.y)
}

/**
 * Text placement. A click creates auto-width text at the point; a drag
 * creates a fixed-width box with the dragged width. Either way the new node
 * opens for inline editing and the tool switches back to select.
 */
export function makeTextTool(measurer?: TextMeasurer): Tool {
  let active = false
  let pointerId = -1
  let start: Vec2 = { x: 0, y: 0 }
  let startScreen: Vec2 = { x: 0, y: 0 }
  let dragged = false

  const reset = (): void => {
    active = false
    pointerId = -1
    dragged = false
    useUIStore.getState().setDraft(null)
  }

  return {
    cursor: 'text',

    onPointerDown(e) {
      if (active) return
      active = true
      pointerId = e.pointerId
      start = e.world
      startScreen = e.screen
      dragged = false
    },

    onPointerMove(e) {
      if (!active || e.pointerId !== pointerId) return
      if (!dragged && travel(startScreen, e.screen) < DRAG_THRESHOLD) return
      dragged = true
      useUIStore.getState().setDraft({
        kind: 'text',
        rect: rectFromDrag(start, e.world, { shift: e.shift, alt: e.alt }),
      })
    },

    onPointerUp(e) {
      if (!active || e.pointerId !== pointerId) return
      const wasDragged = dragged
      const end = e.world
      reset()
      const rect = wasDragged
        ? rectFromDrag(start, end, { shift: false, alt: false })
        : { x: start.x, y: start.y, width: 0, height: 0 }
      const node = createText({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        text: '',
        autoWidth: !wasDragged,
      })
      const size = measureNode(node, measurer)
      node.width = size.width
      node.height = size.height
      const store = useDocumentStore.getState()
      store.begin('创建文本')
      try {
        store.addNode(node)
      } finally {
        store.end()
      }
      useSelectionStore.getState().select([node.id])
      useUIStore.getState().setEditingText(node.id)
      useUIStore.getState().setTool('select')
    },

    onDeactivate: reset,
  }
}
