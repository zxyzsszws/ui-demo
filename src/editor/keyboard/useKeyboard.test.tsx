import { act, fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPath, createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { useKeyboard } from './useKeyboard'

function Harness() {
  useKeyboard()
  return <input aria-label="输入框" />
}

beforeEach(() => {
  const doc = emptyDoc()
  doc.nodes.a = createRect({ id: 'a', x: 0, y: 0 })
  doc.childrenByParent[ROOT] = ['a']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ activeTool: 'select', pathEditingId: null, editingTextId: null })
})

describe('useKeyboard', () => {
  it('switches tools from window keydown', () => {
    render(<Harness />)
    fireEvent.keyDown(window, { key: 'r' })
    expect(useUIStore.getState().activeTool).toBe('rect')
    fireEvent.keyDown(window, { key: 'v' })
    expect(useUIStore.getState().activeTool).toBe('select')
  })

  it('deletes the selection with Delete and prunes', () => {
    useSelectionStore.getState().select(['a'])
    render(<Harness />)
    fireEvent.keyDown(window, { key: 'Delete' })
    expect(useDocumentStore.getState().doc.nodes.a).toBeUndefined()
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('undo and redo work from the keyboard', () => {
    useSelectionStore.getState().select(['a'])
    render(<Harness />)
    fireEvent.keyDown(window, { key: 'Delete' })
    fireEvent.keyDown(window, { key: 'z', metaKey: true })
    expect(useDocumentStore.getState().doc.nodes.a).toBeDefined()
    fireEvent.keyDown(window, { key: 'z', metaKey: true, shiftKey: true })
    expect(useDocumentStore.getState().doc.nodes.a).toBeUndefined()
  })

  it('space holds the hand tool and release restores the previous tool', () => {
    render(<Harness />)
    fireEvent.keyDown(window, { key: 'r' })
    expect(useUIStore.getState().activeTool).toBe('rect')
    fireEvent.keyDown(window, { key: ' ' })
    expect(useUIStore.getState().activeTool).toBe('hand')
    // Repeated space keydowns do not lose the remembered tool.
    fireEvent.keyDown(window, { key: ' ' })
    expect(useUIStore.getState().activeTool).toBe('hand')
    fireEvent.keyUp(window, { key: ' ' })
    expect(useUIStore.getState().activeTool).toBe('rect')
  })

  it('ignores shortcuts typed into an input', () => {
    const { getByLabelText } = render(<Harness />)
    const input = getByLabelText('输入框')
    act(() => {
      input.focus()
    })
    fireEvent.keyDown(input, { key: 'r' })
    expect(useUIStore.getState().activeTool).toBe('select')
  })

  it('Escape clears the selection', () => {
    useSelectionStore.getState().select(['a'])
    render(<Harness />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('Enter on a selected path enters path editing', () => {
    // Build the whole document before loading: the store keeps it immutable.
    const doc = emptyDoc()
    doc.nodes.a = createRect({ id: 'a', x: 0, y: 0 })
    doc.nodes.p = createPath({ id: 'p', x: 0, y: 0, points: [{ x: 0, y: 0, handleIn: null, handleOut: null }, { x: 10, y: 0, handleIn: null, handleOut: null }] })
    doc.childrenByParent[ROOT] = ['a', 'p']
    useDocumentStore.getState().loadDoc(doc)
    useSelectionStore.getState().select(['p'])
    render(<Harness />)
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(useUIStore.getState().pathEditingId).toBe('p')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(useUIStore.getState().pathEditingId).toBeNull()
  })

  it('cleans up its listeners on unmount', () => {
    const { unmount } = render(<Harness />)
    unmount()
    fireEvent.keyDown(window, { key: 'r' })
    expect(useUIStore.getState().activeTool).toBe('select')
  })
})
