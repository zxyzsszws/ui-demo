import type { Vec2 } from '@/editor/model/types'
import { useUIStore } from '@/editor/store/uiStore'
import type { Tool } from './toolRegistry'

/**
 * Panning: dragging moves the canvas under the pointer, in screen pixels, so
 * the content follows the cursor exactly at any zoom. The canvas also routes
 * the middle mouse button to this tool for the length of one drag, which is
 * why panning never has to change the active tool.
 */
export function makeHandTool(): Tool {
  let active = false
  let pointerId = -1
  let last: Vec2 = { x: 0, y: 0 }

  const reset = (): void => {
    active = false
    pointerId = -1
  }

  return {
    cursor: 'grab',

    onPointerDown(e) {
      if (active) return
      active = true
      pointerId = e.pointerId
      last = e.screen
    },

    onPointerMove(e) {
      if (!active || e.pointerId !== pointerId) return
      const { viewport, setViewport } = useUIStore.getState()
      setViewport({
        ...viewport,
        tx: viewport.tx + (e.screen.x - last.x),
        ty: viewport.ty + (e.screen.y - last.y),
      })
      last = e.screen
    },

    onPointerUp(e) {
      if (e.pointerId !== pointerId) return
      reset()
    },

    onDeactivate: reset,
  }
}
