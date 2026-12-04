import { Eye, EyeSlash, Lock, LockOpen } from '@phosphor-icons/react'
import { useState } from 'react'
import type { SceneNode } from '@/editor/model/types'
import { reorderNodes } from '@/editor/ops/structure'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'

export interface LayerRowProps {
  node: SceneNode
  /** 1-based tree depth; indents 12px per level. */
  depth: number
  /** Open the row's context menu at the pointer position. */
  onContextMenu?: (id: string, x: number, y: number) => void
}

/** One layer row: name (double-click to rename), visibility and lock toggles. */
export function LayerRow({ node, depth, onContextMenu }: LayerRowProps) {
  const selected = useSelectionStore((s) => s.selectedIds.includes(node.id))
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState('')

  const toggle = (field: 'visible' | 'locked'): void => {
    const store = useDocumentStore.getState()
    store.begin(field === 'visible' ? '显隐' : '锁定')
    try {
      store.mutate((d) => {
        const n = d.nodes[node.id]
        if (n) n[field] = !n[field]
      })
    } finally {
      store.end()
    }
  }

  const commitRename = (): void => {
    setRenaming(false)
    const name = draft.trim()
    if (!name || name === node.name) return
    const store = useDocumentStore.getState()
    store.begin('重命名')
    try {
      store.mutate((d) => {
        const n = d.nodes[node.id]
        if (n) n.name = name
      })
    } finally {
      store.end()
    }
  }

  return (
    <div
      role="treeitem"
      aria-level={depth}
      aria-selected={selected}
      tabIndex={0}
      className="layer-row"
      data-layer-id={node.id}
      style={{ paddingLeft: `${depth * 12}px` }}
      draggable={!renaming}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-layer-id', node.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-layer-id')) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
        }
      }}
      onDrop={(e) => {
        const dragId = e.dataTransfer.getData('application/x-layer-id')
        if (!dragId || dragId === node.id) return
        e.preventDefault()
        const rect = e.currentTarget.getBoundingClientRect()
        const ratio = (e.clientY - rect.top) / rect.height
        // Rows list topmost first, so the visual upper half of a row is the
        // layer ABOVE it in z-order: drop there → after in childrenByParent.
        // Groups accept an inside drop in their middle band.
        const position =
          node.type === 'group' && ratio > 0.25 && ratio < 0.75
            ? 'inside'
            : ratio <= 0.5
              ? 'after'
              : 'before'
        reorderNodes(dragId, node.id, position)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        if (!useSelectionStore.getState().selectedIds.includes(node.id)) {
          useSelectionStore.getState().select([node.id])
        }
        onContextMenu?.(node.id, e.clientX, e.clientY)
      }}
      onClick={() => useSelectionStore.getState().select([node.id])}
      onKeyDown={(e) => {
        if (renaming) return
        if (e.key === 'Enter') {
          e.preventDefault()
          setDraft(node.name)
          setRenaming(true)
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const all = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]'))
          const i = all.indexOf(e.currentTarget)
          const next = all[i + (e.key === 'ArrowDown' ? 1 : -1)]
          next?.focus()
        }
      }}
    >
      {renaming ? (
        <input
          className="layer-rename"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onBlur={commitRename}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') commitRename()
            else if (e.key === 'Escape') setRenaming(false)
          }}
        />
      ) : (
        <span
          className="layer-name"
          onDoubleClick={(e) => {
            e.stopPropagation()
            setDraft(node.name)
            setRenaming(true)
          }}
        >
          {node.name}
        </span>
      )}
      <button
        type="button"
        className="layer-toggle"
        aria-label={`${node.visible ? '隐藏' : '显示'} ${node.name}`}
        title={node.visible ? '隐藏' : '显示'}
        onClick={(e) => {
          e.stopPropagation()
          toggle('visible')
        }}
      >
        {node.visible ? <Eye size={16} /> : <EyeSlash size={16} />}
      </button>
      <button
        type="button"
        className="layer-toggle"
        aria-label={`${node.locked ? '解锁' : '锁定'} ${node.name}`}
        title={node.locked ? '解锁' : '锁定'}
        onClick={(e) => {
          e.stopPropagation()
          toggle('locked')
        }}
      >
        {node.locked ? <Lock size={16} /> : <LockOpen size={16} />}
      </button>
    </div>
  )
}
