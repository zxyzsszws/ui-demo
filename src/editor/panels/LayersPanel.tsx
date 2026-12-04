import { useEffect, useRef, useState } from 'react'
import { ROOT, type NodeId } from '@/editor/model/types'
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
import { LayerRow } from './LayerRow'

interface MenuState {
  x: number
  y: number
}

/**
 * The layer tree, topmost layer first (childrenByParent reversed), children
 * under their group. Clicking a row selects exactly that node — the panel is
 * not bound by the canvas's outermost-group rule, and locked nodes are
 * selectable here. Rows drag to reorder; right-click opens structure actions.
 */
export function LayersPanel() {
  const doc = useDocumentStore((s) => s.doc)
  const selectedIds = useSelectionStore((s) => s.selectedIds)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (menu) menuRef.current?.focus()
  }, [menu])

  const act = (fn: () => void): void => {
    setMenu(null)
    fn()
  }

  const removeSelection = (): void => {
    const store = useDocumentStore.getState()
    store.removeNodes(selectedIds)
    pruneStores(useDocumentStore.getState().doc)
  }

  const renderLevel = (parentId: NodeId, depth: number): React.ReactNode => {
    const kids = doc.childrenByParent[parentId] ?? []
    // Reverse: the last child is the topmost layer and lists first.
    return [...kids].reverse().map((id) => {
      const node = doc.nodes[id]
      if (!node) return null
      return (
        <div key={id}>
          <LayerRow
            node={node}
            depth={depth}
            onContextMenu={(_id, x, y) => setMenu({ x, y })}
          />
          {node.type === 'group' && renderLevel(id, depth + 1)}
        </div>
      )
    })
  }

  const anyGroup = selectedIds.some((id) => doc.nodes[id]?.type === 'group')

  return (
    <div role="tree" aria-label="图层" className="layers-panel">
      {renderLevel(ROOT, 1)}
      {menu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="图层操作"
          tabIndex={-1}
          className="layer-menu"
          style={{ left: menu.x, top: menu.y }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMenu(null)
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setMenu(null)
          }}
        >
          <button type="button" role="menuitem" onClick={() => act(() => bringToFront(selectedIds))}>置顶</button>
          <button type="button" role="menuitem" onClick={() => act(() => bringForward(selectedIds))}>上移一层</button>
          <button type="button" role="menuitem" onClick={() => act(() => sendBackward(selectedIds))}>下移一层</button>
          <button type="button" role="menuitem" onClick={() => act(() => sendToBack(selectedIds))}>置底</button>
          <button type="button" role="menuitem" disabled={selectedIds.length < 2} onClick={() => act(() => void groupNodes(selectedIds))}>分组</button>
          <button type="button" role="menuitem" disabled={!anyGroup} onClick={() => act(() => void ungroupNodes(selectedIds))}>解组</button>
          <button type="button" role="menuitem" onClick={() => act(() => void duplicateNodes(selectedIds))}>复制</button>
          <button type="button" role="menuitem" onClick={() => act(removeSelection)}>删除</button>
        </div>
      )}
    </div>
  )
}
