import { useEffect, useRef, useState } from 'react'
import { exportJson, importJson } from '@/editor/io/fileIO'
import { downloadText } from '@/editor/io/download'
import { buildSvg } from '@/editor/io/exportSvg'
import { exportPng } from '@/editor/io/exportPng'
import { downloadBlob } from '@/editor/io/download'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'

/**
 * The export dropdown: SVG / PNG / JSON out, JSON in. role=menu with
 * menuitem buttons, arrow-key navigation and Escape to close.
 */
export function ExportMenu() {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [open])

  const doc = () => useDocumentStore.getState().doc
  const ids = () => {
    const sel = useSelectionStore.getState().selectedIds
    return sel.length > 0 ? sel : undefined
  }

  const run = (fn: () => void | Promise<void>): void => {
    setOpen(false)
    void fn()
  }

  const onImportFile = async (file: File): Promise<void> => {
    try {
      const next = importJson(await file.text())
      useDocumentStore.getState().loadDoc(next)
      useSelectionStore.getState().clear()
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : '文件格式不正确')
    }
  }

  return (
    <div className="export-menu">
      <button
        type="button"
        aria-label="导出"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        导出
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="导出菜单"
          className="export-dropdown"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false)
              return
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])
              const i = items.indexOf(document.activeElement as HTMLButtonElement)
              const next = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]
              next?.focus()
            }
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false)
          }}
        >
          <button type="button" role="menuitem" onClick={() => run(() => downloadText('设计.svg', buildSvg(doc(), { ids: ids() }), 'image/svg+xml'))}>
            导出 SVG
          </button>
          <button type="button" role="menuitem" onClick={() => run(async () => downloadBlob('设计.png', await exportPng(doc(), { ids: ids() })))}>
            导出 PNG
          </button>
          <button type="button" role="menuitem" onClick={() => run(() => downloadText('设计.json', exportJson(doc()), 'application/json'))}>
            导出 JSON
          </button>
          <button type="button" role="menuitem" onClick={() => run(() => fileRef.current?.click())}>
            导入 JSON
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        aria-label="导入 JSON 文件"
        className="visually-hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void onImportFile(file)
          e.target.value = ''
        }}
      />
      {error && (
        <span role="alert" className="export-error">
          {error}
        </span>
      )}
    </div>
  )
}
