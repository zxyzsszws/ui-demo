import { bboxOf, unionRects } from '@/editor/model/geometry'
import { clampZoom, fitViewport, zoomAt } from '@/editor/model/viewport'
import { ROOT } from '@/editor/model/types'
import { isLabelable } from '@/editor/kinds'
import {
  bringForward,
  bringToFront,
  duplicateNodes,
  groupNodes,
  sendBackward,
  sendToBack,
  ungroupNodes,
} from '@/editor/ops/structure'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore, type ToolKind } from '@/editor/store/uiStore'

export type Command =
  | 'tool.select' | 'tool.rect' | 'tool.ellipse' | 'tool.pen' | 'tool.text' | 'tool.connector'
  | 'edit.undo' | 'edit.redo' | 'edit.duplicate' | 'edit.delete' | 'edit.group' | 'edit.ungroup'
  | 'order.front' | 'order.back' | 'order.forward' | 'order.backward'
  | 'view.fit' | 'view.zoom100' | 'view.zoomIn' | 'view.zoomOut'
  | 'edit.enterPath' | 'edit.escape'

const TOOLS: Record<string, Command> = {
  v: 'tool.select',
  r: 'tool.rect',
  o: 'tool.ellipse',
  p: 'tool.pen',
  t: 'tool.text',
  c: 'tool.connector',
}

/**
 * Map a keydown to a command. Cmd and Ctrl are equivalent. Inside editable
 * elements only Escape passes through, so typing never triggers shortcuts.
 * Modifier-only presses return null.
 */
export function resolveCommand(e: KeyboardEvent, ctx: { targetIsEditable: boolean }): Command | null {
  if (e.key === 'Escape') return 'edit.escape'
  if (ctx.targetIsEditable) return null
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return null

  const mod = e.metaKey || e.ctrlKey
  const k = e.key.toLowerCase()

  if (mod) {
    switch (k) {
      case 'z':
        return e.shiftKey ? 'edit.redo' : 'edit.undo'
      case 'd':
        return 'edit.duplicate'
      case 'g':
        return e.shiftKey ? 'edit.ungroup' : 'edit.group'
      case ']':
        return e.shiftKey ? 'order.front' : 'order.forward'
      case '[':
        return e.shiftKey ? 'order.back' : 'order.backward'
      case '0':
        return 'view.fit'
      case '1':
        return 'view.zoom100'
      case '=':
      case '+':
        return 'view.zoomIn'
      case '-':
        return 'view.zoomOut'
      default:
        return null
    }
  }

  if (e.key === 'Delete' || e.key === 'Backspace') return 'edit.delete'
  if (e.key === 'Enter' || e.key === 'F2') return 'edit.enterPath'
  if (!e.shiftKey && TOOLS[k]) return TOOLS[k]!
  // Shift+letter still selects the tool (V with caps lock etc.).
  if (TOOLS[k] && !['z'].includes(k)) return TOOLS[k]!
  return null
}

/** The viewport size the canvas last measured; view commands need it. */
let viewportSize = { width: 800, height: 600 }

export function setViewportSize(size: { width: number; height: number }): void {
  viewportSize = size
}

/** Execute a command by calling stores and ops; no logic lives here. */
export function runCommand(cmd: Command): void {
  const ui = useUIStore.getState()
  const selection = useSelectionStore.getState()
  const docStore = useDocumentStore.getState()

  if (cmd.startsWith('tool.')) {
    ui.setTool(cmd.slice(5) as ToolKind)
    return
  }

  switch (cmd) {
    case 'edit.undo':
      docStore.undo()
      pruneStores(useDocumentStore.getState().doc)
      return
    case 'edit.redo':
      docStore.redo()
      pruneStores(useDocumentStore.getState().doc)
      return
    case 'edit.duplicate':
      duplicateNodes(selection.selectedIds)
      return
    case 'edit.delete':
      docStore.removeNodes(selection.selectedIds)
      pruneStores(useDocumentStore.getState().doc)
      return
    case 'edit.group':
      groupNodes(selection.selectedIds)
      return
    case 'edit.ungroup':
      ungroupNodes(selection.selectedIds)
      return
    case 'order.front':
      bringToFront(selection.selectedIds)
      return
    case 'order.back':
      sendToBack(selection.selectedIds)
      return
    case 'order.forward':
      bringForward(selection.selectedIds)
      return
    case 'order.backward':
      sendBackward(selection.selectedIds)
      return
    case 'view.fit': {
      const doc = useDocumentStore.getState().doc
      const nodes = (doc.childrenByParent[ROOT] ?? [])
        .map((id) => doc.nodes[id])
        .filter((n): n is import('@/editor/model/types').SceneNode => n !== undefined && n.visible)
      const box = unionRects(nodes.map(bboxOf))
      if (box) ui.setViewport(fitViewport(box, viewportSize))
      return
    }
    case 'view.zoom100': {
      const center = { x: viewportSize.width / 2, y: viewportSize.height / 2 }
      ui.setViewport(zoomAt(ui.viewport, center, 1))
      return
    }
    case 'view.zoomIn':
    case 'view.zoomOut': {
      const center = { x: viewportSize.width / 2, y: viewportSize.height / 2 }
      const factor = cmd === 'view.zoomIn' ? 1.25 : 0.8
      ui.setViewport(zoomAt(ui.viewport, center, clampZoom(ui.viewport.zoom * factor)))
      return
    }
    case 'edit.enterPath': {
      // Enter / F2 start editing whatever the selection holds in place: a
      // path's anchors, or the text inside a shape.
      const id = selection.selectedIds[0]
      const node = id ? useDocumentStore.getState().doc.nodes[id] : undefined
      if (node?.type === 'path') {
        ui.setPathEditing(node.id)
      } else if (node && isLabelable(node)) {
        selection.select([node.id])
        ui.setEditingText(node.id)
      }
      return
    }
    case 'edit.escape':
      if (ui.editingTextId) return // the textarea handles its own Escape
      if (ui.pathEditingId) {
        ui.setPathEditing(null)
        return
      }
      if (selection.enteredGroupId) {
        selection.enterGroup(null)
        return
      }
      selection.clear()
      return
  }
}
