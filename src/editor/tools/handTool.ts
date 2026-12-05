import type { Vec2 } from '@/editor/model/types'
import type { Viewport } from '@/editor/model/viewport'
import { useUIStore } from '@/editor/store/uiStore'
import type { Tool } from './toolRegistry'

/**
 * Pan tool: drag anywhere to move the canvas. The pan is applied in screen
 * space (the cursor stays glued to the point it grabbed), so it behaves the
 * same at every zoom level. The active tool and selection are untouched.
 */
export function makeHandTool(): Tool {
  let active = false
  let pointerId = -1
  let startScreen: Vec2 = { x: 0, y: 0 }
  let startViewport: Viewport = { tx: 0, ty: 0, zoom: 1 }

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
      startScreen = e.screen
      startViewport = useUIStore.getState().viewport
    },

    onPointerMove(e) {
      if (!active || e.pointerId !== pointerId) return
      useUIStore.getState().setViewport({
        tx: startViewport.tx + (e.screen.x - startScreen.x),
        ty: startViewport.ty + (e.screen.y - startScreen.y),
        zoom: startViewport.zoom,
      })
    },

    onPointerUp(e) {
      if (!active || e.pointerId !== pointerId) return
      reset()
    },

    onDeactivate: reset,
  }
}
