import { bindEnd, bindTargetAt, freeEnd } from '@/editor/model/connector'
import { normalizeRect } from '@/editor/model/geometry'
import { marqueeSelect, resolveSelectionTarget } from '@/editor/model/hit'
import type { HandleId } from '@/editor/model/transform'
import type { NodeId, Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { DRAG_THRESHOLD, type Tool, type WorldEvent } from './toolRegistry'
import {
  beginTransform,
  endTransform,
  updateTransform,
  type TransformSession,
} from './transformTool'

export type { WorldEvent } from './toolRegistry'

/** How far the pointer moved from the press point, in screen pixels. */
function travel(from: Vec2, to: Vec2): number {
  return Math.hypot(to.x - from.x, to.y - from.y)
}

type Mode =
  | 'none'
  | 'pending-marquee'
  | 'marquee'
  | 'pending-move'
  | 'pending-transform'
  | 'transform'
  | 'pending-end'
  | 'end'

/**
 * Selection and transformation by pointer.
 *
 * - Press on a shape selects it (the outermost group by default, the direct
 *   child inside an entered group); Shift toggles it instead. Dragging past
 *   the threshold moves the selection.
 * - Press on a transform handle resizes or rotates the selection.
 * - Press on a connector end handle and drag to re-bind that end.
 * - Press on empty space clears the selection (Shift keeps it) and, once the
 *   pointer travels past the drag threshold, starts a marquee. Releasing a
 *   marquee selects what it covers, replacing or (Shift) adding.
 *
 * Every drag is one history step: the transaction opens when the drag
 * actually starts and closes on release or deactivation.
 */
export function makeSelectTool(): Tool {
  let mode: Mode = 'none'
  let pointerId = -1
  let startWorld: Vec2 = { x: 0, y: 0 }
  let startScreen: Vec2 = { x: 0, y: 0 }
  let additive = false
  let base: NodeId[] = []
  let pressedTarget: NodeId | null = null
  let pressedHandle: HandleId | null = null
  let pressedEnd: 'from' | 'to' | null = null
  let endNodeId: NodeId | null = null
  let endTxOpen = false
  let shiftToggleOff = false
  let session: TransformSession | null = null

  const cancel = (): void => {
    if (session) {
      endTransform()
      session = null
    }
    if (endTxOpen) {
      useDocumentStore.getState().end()
      endTxOpen = false
    }
    mode = 'none'
    pointerId = -1
    pressedTarget = null
    pressedHandle = null
    pressedEnd = null
    endNodeId = null
    shiftToggleOff = false
    useUIStore.getState().setMarquee(null)
    useSelectionStore.getState().setHovered(null)
  }

  /** Write the dragged connector end: floating at `at`, or bound to `target`. */
  const writeEnd = (at: Vec2, e: WorldEvent | null): void => {
    if (!endNodeId || !pressedEnd) return
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[endNodeId]
    const bindTo = e ? bindTargetAt(doc, e.hitIds, e.hitId) : undefined
    const end = bindTo ? bindEnd(bindTo, at) : freeEnd(at)
    if (!node || node.type !== 'connector') return
    useDocumentStore.getState().mutate((draft) => {
      const n = draft.nodes[endNodeId!]
      if (n?.type === 'connector') n[pressedEnd!] = end
    })
  }

  return {
    cursor: 'default',

    onPointerDown(e) {
      if (mode !== 'none') return
      pointerId = e.pointerId
      startWorld = e.world
      startScreen = e.screen
      const selection = useSelectionStore.getState()
      const doc = useDocumentStore.getState().doc

      if (e.handleId) {
        // A handle press transforms the existing selection; no selection change.
        pressedHandle = e.handleId
        mode = 'pending-transform'
        return
      }

      if (e.endId && selection.selectedIds.length === 1) {
        // Dragging one end of the selected connector re-binds that end.
        const node = doc.nodes[selection.selectedIds[0]!]
        if (node?.type === 'connector') {
          pressedEnd = e.endId
          endNodeId = node.id
          mode = 'pending-end'
          return
        }
      }

      if (e.hitId) {
        const target = resolveSelectionTarget(e.hitId, doc, selection.enteredGroupId)
        pressedTarget = target
        if (e.shift) {
          // Toggling off happens on release only if no drag follows, so a
          // shift-drag of a selected shape keeps the whole selection.
          if (target && selection.selectedIds.includes(target)) {
            shiftToggleOff = true
          } else if (target) {
            selection.toggle(target)
          }
        } else if (!target || !selection.selectedIds.includes(target)) {
          selection.select(target ? [target] : [])
        }
        // A connector is selected but never moved: its ends follow the shapes
        // it joins, and only its end handles change anything.
        const connectorOnly =
          target !== null &&
          doc.nodes[target]?.type === 'connector' &&
          selection.selectedIds.length === 1 &&
          selection.selectedIds[0] === target
        mode = target && !connectorOnly ? 'pending-move' : 'none'
        if (!target || connectorOnly) pointerId = -1
        return
      }

      if (!e.shift) selection.clear()
      mode = 'pending-marquee'
      additive = e.shift
      base = additive ? [...useSelectionStore.getState().selectedIds] : []
    },

    onPointerMove(e) {
      if (mode === 'none' || e.pointerId !== pointerId) return
      const past = travel(startScreen, e.screen) >= DRAG_THRESHOLD

      if (mode === 'pending-marquee') {
        if (!past) return
        mode = 'marquee'
      } else if (mode === 'pending-move') {
        if (!past) return
        session = beginTransform('move', startWorld)
        if (!session) {
          cancel()
          return
        }
        mode = 'transform'
      } else if (mode === 'pending-transform') {
        if (!past) return
        const kind = pressedHandle!.startsWith('rotate-') ? 'rotate' : 'resize'
        session = beginTransform(kind, startWorld, pressedHandle ?? undefined)
        if (!session) {
          cancel()
          return
        }
        mode = 'transform'
      } else if (mode === 'pending-end') {
        if (!past) return
        useDocumentStore.getState().begin('调整连线')
        endTxOpen = true
        mode = 'end'
      }

      if (mode === 'end') {
        // The end floats under the pointer until the release binds it; the shape
        // it would land on shows its anchors so the drop target is visible.
        writeEnd(e.world, null)
        const target = bindTargetAt(useDocumentStore.getState().doc, e.hitIds, e.hitId)
        useSelectionStore.getState().setHovered(target ? target.id : null)
        return
      }
      if (mode === 'marquee') {
        useUIStore.getState().setMarquee(normalizeRect(startWorld, e.world))
        return
      }
      if (mode === 'transform' && session) {
        updateTransform(session, e)
      }
    },

    onPointerUp(e) {
      if (mode === 'none' || e.pointerId !== pointerId) return
      const wasMarquee = mode === 'marquee'
      const wasPendingMove = mode === 'pending-move'
      const wasEnd = mode === 'end'
      const doc = useDocumentStore.getState().doc

      if (wasMarquee) {
        const rect = normalizeRect(startWorld, e.world)
        const hits = marqueeSelect(doc, rect, useSelectionStore.getState().enteredGroupId)
        // An additive marquee unions with the existing selection; a node already selected stays in once.
        const merged = additive ? [...new Set([...base, ...hits])] : hits
        useSelectionStore.getState().select(merged)
      } else if (wasEnd) {
        // Released over a shape: that end binds to its nearest edge.
        writeEnd(e.world, e)
      } else if (wasPendingMove && shiftToggleOff && pressedTarget) {
        // A shift-click (no drag) on an already-selected shape toggles it off.
        useSelectionStore.getState().toggle(pressedTarget)
      }

      cancel()
      pruneStores(useDocumentStore.getState().doc)
    },

    onDeactivate: cancel,
  }
}
