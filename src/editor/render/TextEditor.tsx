import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { isLabelable } from '@/editor/kinds'
import { EMPTY_LABEL, LABEL_FONT, layoutLabel } from '@/editor/model/label'
import { measureNode } from '@/editor/model/text'
import type { NodeLabel, SceneNode, TextNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { pruneStores } from '@/editor/store/pruneStores'
import { useUIStore } from '@/editor/store/uiStore'
import { DRAG_THRESHOLD } from '@/editor/tools/toolRegistry'

/**
 * Hand a press to the canvas, as if it had happened there.
 *
 * The canvas owns every drag, so dispatching the event on its <svg> lets the
 * active tool pick it up with the same hit testing and world coordinates it
 * uses for every other press.
 */
function forwardToCanvas(event: PointerEvent): void {
  const svg = document.querySelector('.canvas-svg')
  if (!svg) return
  const init: PointerEventInit = {
    bubbles: true,
    cancelable: true,
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    button: event.button,
    buttons: event.buttons,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
  }
  if (typeof window.PointerEvent === 'function') {
    svg.dispatchEvent(new PointerEvent('pointerdown', init))
  } else {
    svg.dispatchEvent(new MouseEvent('pointerdown', init))
  }
}

/**
 * Inline text editing: a transparent textarea over the node, styled to match
 * the SVG text (same font, size, line height, position). It edits either a
 * text node or the label inside a shape; typing updates the node live inside
 * one transaction; Escape or blur commits and closes, Enter inserts a
 * newline. Keystrokes never reach the canvas shortcuts.
 */
export function TextEditor() {
  const editingTextId = useUIStore((s) => s.editingTextId)
  const viewport = useUIStore((s) => s.viewport)
  const doc = useDocumentStore((s) => s.doc)
  const ref = useRef<HTMLTextAreaElement>(null)
  const open = useRef(false)
  /** Where the press that may turn into a drag started, in screen pixels. */
  const dragStart = useRef<{ x: number; y: number } | null>(null)

  const node = editingTextId ? doc.nodes[editingTextId] : undefined
  const textNode: TextNode | null = node?.type === 'text' ? node : null
  const labelNode: SceneNode | null = node && !textNode && isLabelable(node) ? node : null
  const target = textNode ?? labelNode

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

  /** A press inside the editor: it may become a drag that moves the node. */
  const onPointerDown = (e: ReactPointerEvent<HTMLTextAreaElement>): void => {
    dragStart.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  /**
   * A drag that starts inside the editor moves the node instead of selecting
   * the text: the editor commits and closes, and the press is handed to the
   * canvas, which continues the drag as a move of the node.
   */
  const onPointerMove = (e: ReactPointerEvent<HTMLTextAreaElement>): void => {
    const start = dragStart.current
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    dragStart.current = null
    close()
    forwardToCanvas(e.nativeEvent)
  }

  const write = (text: string): void => {
    useDocumentStore.getState().mutate((draft) => {
      const n = draft.nodes[target.id]
      if (!n) return
      if (n.type === 'text') {
        n.text = text
        const size = measureNode(n)
        n.width = size.width
        n.height = size.height
        return
      }
      if (!isLabelable(n)) return
      const label: NodeLabel = n.label ?? EMPTY_LABEL
      n.label = { ...label, text }
    })
  }

  const zoom = viewport.zoom

  if (labelNode) {
    // Editing the text inside a shape: the textarea covers the shape's box and
    // is padded so the caret block sits where the label is drawn.
    const label = labelNode.label ?? EMPTY_LABEL
    const layout = layoutLabel(labelNode, label)
    const paddingTop = Math.max(0, (labelNode.height - layout.lines.length * layout.lineHeight) / 2)
    return (
      <textarea
        ref={ref}
        aria-label="编辑文本"
        className="text-editor"
        value={label.text}
        style={{
          left: `${labelNode.x * zoom + viewport.tx}px`,
          top: `${labelNode.y * zoom + viewport.ty}px`,
          width: `${labelNode.width * zoom}px`,
          height: `${labelNode.height * zoom}px`,
          paddingTop: `${paddingTop * zoom}px`,
          fontSize: `${label.fontSize * zoom}px`,
          fontFamily: LABEL_FONT.fontFamily,
          fontWeight: LABEL_FONT.fontWeight,
          lineHeight: String(LABEL_FONT.lineHeight),
          textAlign: 'center',
          whiteSpace: 'pre-wrap',
          color: layout.color,
        }}
        onChange={(e) => write(e.target.value)}
        onBlur={close}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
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

  return (
    <textarea
      ref={ref}
      aria-label="编辑文本"
      className="text-editor"
      value={textNode!.text}
      style={{
        left: `${textNode!.x * zoom + viewport.tx}px`,
        top: `${textNode!.y * zoom + viewport.ty}px`,
        width: `${Math.max(textNode!.width, textNode!.fontSize) * zoom}px`,
        height: `${Math.max(textNode!.height, textNode!.fontSize * textNode!.lineHeight) * zoom}px`,
        fontSize: `${textNode!.fontSize * zoom}px`,
        fontFamily: textNode!.fontFamily,
        fontWeight: textNode!.fontWeight,
        lineHeight: String(textNode!.lineHeight),
      }}
      onChange={(e) => write(e.target.value)}
      onBlur={close}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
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
