import { ArrowCounterClockwise, ArrowClockwise, Minus, Plus } from '@phosphor-icons/react'
import { runCommand } from '@/editor/keyboard/shortcuts'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'
import { ExportMenu } from './ExportMenu'

/**
 * The top bar: undo/redo (disabled with the stacks), zoom percentage with
 * in/out buttons, and the export menu.
 */
export function TopBar() {
  // Subscribe to the doc so canUndo/canRedo re-evaluate after every change.
  useDocumentStore((s) => s.doc)
  const zoom = useUIStore((s) => s.viewport.zoom)
  const store = useDocumentStore.getState()

  return (
    <header className="topbar" data-testid="topbar">
      <div className="topbar-group">
        <button
          type="button"
          aria-label="撤销"
          title="撤销 (Cmd/Ctrl+Z)"
          disabled={!store.canUndo()}
          onClick={() => runCommand('edit.undo')}
        >
          <ArrowCounterClockwise size={16} />
        </button>
        <button
          type="button"
          aria-label="重做"
          title="重做 (Shift+Cmd/Ctrl+Z)"
          disabled={!store.canRedo()}
          onClick={() => runCommand('edit.redo')}
        >
          <ArrowClockwise size={16} />
        </button>
      </div>
      <div className="topbar-group topbar-zoom">
        <button type="button" aria-label="缩小" title="缩小" onClick={() => runCommand('view.zoomOut')}>
          <Minus size={16} />
        </button>
        <span data-testid="zoom-display" className="zoom-display">
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" aria-label="放大" title="放大" onClick={() => runCommand('view.zoomIn')}>
          <Plus size={16} />
        </button>
      </div>
      <div className="topbar-spacer" />
      <ExportMenu />
    </header>
  )
}
