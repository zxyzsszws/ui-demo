import { normalizeRect } from '@/editor/model/geometry'
import { marqueeSelect, resolveSelectionTarget } from '@/editor/model/hit'
import type { NodeId, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { DRAG_THRESHOLD, type Tool } from './toolRegistry'
export type { WorldEvent } from './toolRegistry'

/** How far the pointer moved from the press point, in screen pixels. */
function travel(from: Vec2, to: Vec2): number {
  return Math.hypot(to.x - from.x, to.y - from.y)
}

type Mode = 'none' | 'pending' | 'marquee'

/**
 * Selection by pointer.
 *
 * - Press on a shape selects it (the outermost group by default, the direct
 *   child inside an entered group); Shift toggles it instead.
 * - Press on empty space clears the selection (Shift keeps it) and, once the
 *   pointer travels past the drag threshold, starts a marquee.
 * - Releasing a marquee selects what it covers: replacing the selection, or
 *   adding to it with Shift.
 *
 * Moving a pressed shape is left to the transform step; this tool only
 * records that the press was on a shape and waits for the release.
 */
export function makeSelectTool(): Tool {
  let mode: Mode = 'none'
  let pointerId = -1
  let startWorld: Vec2 = { x: 0, y: 0 }
  let startScreen: Vec2 = { x: 0, y: 0 }
  let additive = false
  let base: NodeId[] = []

  const cancel = (): void => {
    mode = 'none'
    pointerId = -1
    useUIStore.getState().setMarquee(null)
  }

  return {
    cursor: 'default',

    onPointerDown(e) {
      if (mode !== 'none') return
      pointerId = e.pointerId
      startWorld = e.world
      startScreen = e.screen
      const selection = useSelectionStore.getState()

      if (e.hitId) {
        const doc = useDocumentStore.getState().doc
        const target = resolveSelectionTarget(
          e.hitId,
          doc,
          useSelectionStore.getState().enteredGroupId,
        )
        if (e.shift) {
          if (target) selection.toggle(target)
        } else {
          selection.select(target ? [target] : [])
        }
        // A press on a shape never becomes a marquee; the transform step takes over on drag.
        mode = 'none'
        pointerId = -1
        return
      }

      if (!e.shift) selection.clear()
      mode = 'pending'
      additive = e.shift
      base = additive ? [...useSelectionStore.getState().selectedIds] : []
    },

    onPointerMove(e) {
      if (mode === 'none' || e.pointerId !== pointerId) return
      if (mode === 'pending') {
        if (travel(startScreen, e.screen) < DRAG_THRESHOLD) return
        mode = 'marquee'
      }
      useUIStore.getState().setMarquee(normalizeRect(startWorld, e.world))
    },

    onPointerUp(e) {
      if (mode === 'none' || e.pointerId !== pointerId) return
      const wasMarquee = mode === 'marquee'
      const doc = useDocumentStore.getState().doc
      cancel()
      if (wasMarquee) {
        const rect = normalizeRect(startWorld, e.world)
        const hits = marqueeSelect(doc, rect, useSelectionStore.getState().enteredGroupId)
        // An additive marquee unions with the existing selection; a node already selected stays in once.
        const merged = additive ? [...new Set([...base, ...hits])] : hits
        useSelectionStore.getState().select(merged)
      }
      pruneStores(doc)
    },

    onDeactivate: cancel,
  }
}
