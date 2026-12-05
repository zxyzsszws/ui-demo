import { useEffect, useRef } from 'react'
import { isLabelable } from '@/editor/model/nodeKinds'
import { LABEL_LINE_HEIGHT, labelColorFor } from '@/editor/model/label'
import { measureNode } from '@/editor/model/text'
import type { SceneNode, TextLabel, TextNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useUIStore } from '@/editor/store/uiStore'

/** Default size for a label created by double-clicking a shape. */
const DEFAULT_LABEL_SIZE = 16

/** What the editor is writing into: a text node's own content, or a shape's label. */
type Target =
  | { kind: 'text'; node: TextNode }
  | { kind: 'label'; node: SceneNode; label: TextLabel }

/** Resolve the node being edited into an editable target, or null. */
function targetOf(node: SceneNode | undefined): Target | null {
  if (!node) return null
  if (node.type === 'text') return { kind: 'text', node }
  if (!isLabelable(node)) return null
  return {
    kind: 'label',
    node,
    label: node.label ?? { text: '', fontSize: DEFAULT_LABEL_SIZE, color: 'auto' },
  }
}

/**
 * Inline text editing: a transparent textarea over the node, styled to match
 * the SVG text (same font, size, line height, position). Typing updates the
 * node live inside one transaction; Escape or blur commits and closes,
 * Enter inserts a newline. Keystrokes never reach the canvas shortcuts.
 *
 * The same editor serves a text node's own content and a shape's centred
 * label, so double-click means "edit the text here" in both cases.
 */
export function TextEditor() {
  const editingTextId = useUIStore((s) => s.editingTextId)
  const viewport = useUIStore((s) => s.viewport)
  const doc = useDocumentStore((s) => s.doc)
  const ref = useRef<HTMLTextAreaElement>(null)
  const open = useRef(false)

  const node = editingTextId ? doc.nodes[editingTextId] : undefined
  const target = targetOf(node)

  // Open the transaction when editing starts; close it on commit/unmount.
  useEffect(() => {
    if (!target) return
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
    if (editingTextId && !target) {
      useUIStore.getState().setEditingText(null)
      pruneStores(useDocumentStore.getState().doc)
    }
  }, [editingTextId, target])

  if (!target) return null

  const close = (): void => {
    if (open.current) {
      useDocumentStore.getState().end()
      open.current = false
    }
    useUIStore.getState().setEditingText(null)
  }

  const write = (text: string): void => {
    useDocumentStore.getState().mutate((draft) => {
      const n = draft.nodes[target.node.id]
      if (!n) return
      if (target.kind === 'text') {
        if (n.type !== 'text') return
        n.text = text
        const size = measureNode(n)
        n.width = size.width
        n.height = size.height
        return
      }
      // A shape's box stays as the user sized it; only the label changes.
      n.label = { ...target.label, text }
    })
  }

  const zoom = viewport.zoom
  const isLabel = target.kind === 'label'
  const textNode = target.kind === 'text' ? target.node : null
  const fontSize = isLabel ? target.label.fontSize : textNode!.fontSize
  const lineHeight = isLabel ? LABEL_LINE_HEIGHT : textNode!.lineHeight
  const width = Math.max(target.node.width, fontSize)
  const height = Math.max(target.node.height, fontSize * lineHeight)
  const color = isLabel ? labelColorFor(target.node.fill, target.label.color) : undefined

  return (
    <textarea
      ref={ref}
      aria-label="编辑文本"
      className="text-editor"
      value={isLabel ? target.label.text : textNode!.text}
      style={{
        left: `${target.node.x * zoom + viewport.tx}px`,
        top: `${target.node.y * zoom + viewport.ty}px`,
        width: `${width * zoom}px`,
        height: `${height * zoom}px`,
        fontSize: `${fontSize * zoom}px`,
        fontFamily: isLabel ? 'Inter' : textNode!.fontFamily,
        fontWeight: isLabel ? 400 : textNode!.fontWeight,
        lineHeight: String(lineHeight),
        color,
        textAlign: isLabel ? 'center' : undefined,
        // A label sits in the middle of its shape rather than at the top.
        paddingTop: isLabel ? `${((target.node.height - fontSize * lineHeight) / 2) * zoom}px` : undefined,
        whiteSpace: isLabel ? 'pre-wrap' : undefined,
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
