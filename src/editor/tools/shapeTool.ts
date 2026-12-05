import { createEllipse, createRect } from '@/editor/model/factory'
import { rectFromDrag } from '@/editor/model/shapeDraft'
import type { Rect, SceneNode, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { DRAG_THRESHOLD, type Tool } from './toolRegistry'

export type ShapeKind = 'rect' | 'ellipse'

/** Size of the shape a plain click (no drag) creates. */
const CLICK_SIZE = 100

function travel(from: Vec2, to: Vec2): number {
  return Math.hypot(to.x - from.x, to.y - from.y)
}

/** The node a completed drag (or click) describes, in world coordinates. */
function nodeFor(kind: ShapeKind, start: Vec2, end: Vec2, dragged: boolean, shift: boolean, alt: boolean): SceneNode {
  const rect: Rect = dragged
    ? rectFromDrag(start, end, { shift, alt })
    : { x: start.x, y: start.y, width: CLICK_SIZE, height: CLICK_SIZE }
  return kind === 'rect'
    ? createRect({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })
    : createEllipse({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })
}

/**
 * Drag-to-create for rect and ellipse.
 *
 * While dragging, only a draft preview lives in the ui store; the document
 * is untouched until release. A press that never travels past the drag
 * threshold is a click and creates a default-size shape at the press point.
 * After creating, the tool switches back to select with the new node selected.
 */
export function makeShapeTool(kind: ShapeKind): Tool {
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

  const preview = (e: { world: Vec2; shift: boolean; alt: boolean }): void => {
    useUIStore.getState().setDraft({
      kind,
      rect: rectFromDrag(start, e.world, { shift: e.shift, alt: e.alt }),
    })
  }

  return {
    cursor: 'crosshair',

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
      preview(e)
    },

    onPointerUp(e) {
      if (!active || e.pointerId !== pointerId) return
      const wasDragged = dragged
      const end = e.world
      const shift = e.shift
      const alt = e.alt
      reset()
      const node = nodeFor(kind, start, end, wasDragged, shift, alt)
      const store = useDocumentStore.getState()
      store.begin('创建图形')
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
