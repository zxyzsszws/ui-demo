import { useEffect, useRef } from 'react'
import { measureNode } from '@/editor/model/text'
import type { TextNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useUIStore } from '@/editor/store/uiStore'

/**
 * Inline text editing: a transparent textarea over the node, styled to match
 * the SVG text (same font, size, line height, position). Typing updates the
 * node live inside one transaction; Escape or blur commits and closes,
 * Enter inserts a newline. Keystrokes never reach the canvas shortcuts.
 */
export function TextEditor() {
  const editingTextId = useUIStore((s) => s.editingTextId)
  const viewport = useUIStore((s) => s.viewport)
  const doc = useDocumentStore((s) => s.doc)
  const ref = useRef<HTMLTextAreaElement>(null)
  const open = useRef(false)

  const node = editingTextId ? doc.nodes[editingTextId] : undefined
  const textNode: TextNode | null = node?.type === 'text' ? node : null

  // Open the transaction when editing starts; close it on commit/unmount.
  useEffect(() => {
    if (!textNode) return
    useDocumentStore.getState().begin('编辑文本')
    open.current = true
    ref.current?.focus()
    ref.current?.select()
    return () => {
      if (open.current) {
        useDocumentStore.getState().end()
        open.current = false
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingTextId])

  // The edited node was deleted (or undo removed it): close quietly.
  useEffect(() => {
    if (editingTextId && !textNode) {
      useUIStore.getState().setEditingText(null)
      pruneStores(useDocumentStore.getState().doc)
    }
  }, [editingTextId, textNode])

  if (!textNode) return null

  const close = (): void => {
    if (open.current) {
      useDocumentStore.getState().end()
      open.current = false
    }
    useUIStore.getState().setEditingText(null)
  }

  const write = (text: string): void => {
    useDocumentStore.getState().mutate((draft) => {
      const n = draft.nodes[textNode.id]
      if (n?.type !== 'text') return
      n.text = text
      const size = measureNode(n)
      n.width = size.width
      n.height = size.height
    })
  }

  const zoom = viewport.zoom
  return (
    <textarea
      ref={ref}
      aria-label="编辑文本"
      className="text-editor"
      value={textNode.text}
      style={{
        left: `${textNode.x * zoom + viewport.tx}px`,
        top: `${textNode.y * zoom + viewport.ty}px`,
        width: `${Math.max(textNode.width, textNode.fontSize) * zoom}px`,
        height: `${Math.max(textNode.height, textNode.fontSize * textNode.lineHeight) * zoom}px`,
        fontSize: `${textNode.fontSize * zoom}px`,
        fontFamily: textNode.fontFamily,
        fontWeight: textNode.fontWeight,
        lineHeight: String(textNode.lineHeight),
      }}
      onChange={(e) => write(e.target.value)}
      onBlur={close}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          close()
        }
        // Enter falls through to the textarea: a newline, not a commit.
      }}
    />
  )
}
