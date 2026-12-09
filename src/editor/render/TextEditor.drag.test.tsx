import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

beforeEach(() => {
  useDocumentStore.getState().loadDoc(emptyDoc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, draft: null, marquee: null })
})

describe('dragging inside the text editor', () => {
  it('hands a drag to the canvas and closes the editor', () => {
    const doc = emptyDoc()
    const node = createRect({ id: 'r', x: 0, y: 0, width: 100, height: 100 })
    doc.nodes[node.id] = node
    doc.childrenByParent = { [ROOT]: [node.id] }
    useDocumentStore.getState().loadDoc(doc)
    const { container } = render(<Canvas />)
    act(() => {
      useUIStore.getState().setEditingText(node.id)
    })
    const editor = container.querySelector('textarea.text-editor')!
    expect(editor).not.toBeNull()

    let forwarded = 0
    container.querySelector('.canvas-svg')!.addEventListener('pointerdown', () => {
      forwarded += 1
    })

    // A press alone is a caret placement: the editor stays open.
    act(() => {
      editor.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }))
    })
    expect(useUIStore.getState().editingTextId).toBe(node.id)
    expect(forwarded).toBe(0)

    // A drag past the threshold commits the text and moves the shape instead.
    act(() => {
      editor.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 80, clientY: 60 }))
    })
    expect(useUIStore.getState().editingTextId).toBeNull()
    expect(forwarded).toBe(1)
  })
})
