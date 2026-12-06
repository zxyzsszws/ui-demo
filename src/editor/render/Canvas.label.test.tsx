import { fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type NodeLabel } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

/**
 * Labels inside shapes through the real canvas: the text is drawn in the
 * shape's own group, double-click opens the editor over the shape, and typing
 * writes the label back without changing the shape's size.
 */

function mount(): SVGSVGElement {
  const view = render(<Canvas />)
  return view.container.querySelector('svg')!
}

const nodeEl = (id: string): Element =>
  document.querySelector(`[data-layer="shapes"] [data-node-id="${id}"]`)!

const labelOf = (id: string): NodeLabel | undefined =>
  (useDocumentStore.getState().doc.nodes[id] as { label?: NodeLabel }).label

beforeEach(() => {
  const doc = emptyDoc()
  doc.nodes.a = createRect({
    id: 'a',
    x: 100,
    y: 100,
    width: 200,
    height: 100,
    label: { text: '你好', fontSize: 14, color: null },
  })
  doc.childrenByParent[ROOT] = ['a']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({
    viewport: { tx: 0, ty: 0, zoom: 1 },
    activeTool: 'select',
    editingTextId: null,
  })
})

describe('shape labels through the canvas', () => {
  it('draws the label inside the shape, centred and never hit-testable', () => {
    mount()
    const text = nodeEl('a').querySelector('text')!
    expect(text).not.toBeNull()
    expect(text).toHaveAttribute('pointer-events', 'none')
    expect(text).toHaveAttribute('text-anchor', 'middle')
    expect(text.querySelector('tspan')).toHaveTextContent('你好')
    // One line of 18.2px in a 100px tall box: the block starts at 40.9px.
    expect(text.querySelector('tspan')).toHaveAttribute('y', '40.9')
    // The default fill #4C8DFF is bright enough to need black text.
    expect(text).toHaveAttribute('fill', '#000000')
  })

  it('draws nothing for a shape without a label', () => {
    useDocumentStore.getState().mutate((draft) => {
      delete draft.nodes.a!.label
    })
    mount()
    expect(nodeEl('a').querySelector('text')).toBeNull()
  })

  it('opens the editor over the shape on double-click and writes the label back', () => {
    mount()
    fireEvent.doubleClick(nodeEl('a'))
    expect(useUIStore.getState().editingTextId).toBe('a')

    const textarea = document.querySelector('textarea.text-editor') as HTMLTextAreaElement
    expect(textarea).not.toBeNull()
    expect(textarea.value).toBe('你好')
    fireEvent.change(textarea, { target: { value: '标题' } })

    expect(labelOf('a')).toEqual({ text: '标题', fontSize: 14, color: null })
    const node = useDocumentStore.getState().doc.nodes.a!
    expect(node).toMatchObject({ width: 200, height: 100 })
  })

  it('creates a label on a shape that has none', () => {
    mount()
    useDocumentStore.getState().mutate((draft) => {
      delete draft.nodes.a!.label
    })
    fireEvent.doubleClick(nodeEl('a'))
    const textarea = document.querySelector('textarea.text-editor') as HTMLTextAreaElement
    expect(textarea.value).toBe('')
    fireEvent.change(textarea, { target: { value: '新' } })
    expect(labelOf('a')).toEqual({ text: '新', fontSize: 14, color: null })
  })

  it('opens the editor when the double-click is retargeted to the svg by pointer capture', () => {
    const svg = mount()
    // In a real browser the press before the double-click captures the
    // pointer, so the dblclick event arrives with the svg as its target. The
    // shape still has to be found from the point.
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: (): Element[] => [nodeEl('a')],
    })
    fireEvent.doubleClick(svg, { clientX: 10, clientY: 10 })
    expect(useUIStore.getState().editingTextId).toBe('a')
    delete (document as { elementsFromPoint?: unknown }).elementsFromPoint
  })

  it('keeps one undo step for a whole editing session', () => {
    mount()
    fireEvent.doubleClick(nodeEl('a'))
    const textarea = document.querySelector('textarea.text-editor') as HTMLTextAreaElement
    fireEvent.change(textarea, { target: { value: '一' } })
    fireEvent.change(textarea, { target: { value: '一二' } })
    fireEvent.keyDown(textarea, { key: 'Escape' })

    expect(useUIStore.getState().editingTextId).toBeNull()
    expect(useDocumentStore.getState().canUndo()).toBe(true)
    useDocumentStore.getState().undo()
    expect(labelOf('a')?.text).toBe('你好')
  })
})
