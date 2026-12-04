import { Eye, EyeSlash, Lock, LockOpen } from '@phosphor-icons/react'
import { useState } from 'react'
import type { SceneNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'

export interface LayerRowProps {
  node: SceneNode
  /** 1-based tree depth; indents 12px per level. */
  depth: number
}

/** One layer row: name (double-click to rename), visibility and lock toggles. */
export function LayerRow({ node, depth }: LayerRowProps) {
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
