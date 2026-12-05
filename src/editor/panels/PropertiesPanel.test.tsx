import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createConnector, createEllipse, createRect, createText } from '@/editor/model/factory'
import { ROOT, emptyDoc, type SceneNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { PropertiesPanel } from './PropertiesPanel'

function seed(nodes: SceneNode[], selected?: string[]) {
  const doc = emptyDoc()
  for (const n of nodes) {
    doc.nodes[n.id] = n
    doc.childrenByParent[ROOT]!.push(n.id)
  }
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({
    selectedIds: selected ?? nodes.map((n) => n.id),
    hoveredId: null,
    enteredGroupId: null,
  })
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement

beforeEach(() => {
  vi.useFakeTimers()
  seed([createRect({ id: 'a', x: 10, y: 20, width: 100, height: 50 })])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PropertiesPanel', () => {
  it('shows the selected node geometry', () => {
    render(<PropertiesPanel />)
    expect(field('X').value).toBe('10')
    expect(field('Y').value).toBe('20')
    expect(field('宽').value).toBe('100')
    expect(field('高').value).toBe('50')
    expect(field('旋转').value).toBe('0')
  })

  it('shows 混合 when selected nodes disagree', () => {
    seed([
      createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 }),
      createRect({ id: 'b', x: 0, y: 0, width: 200, height: 50 }),
    ])
    render(<PropertiesPanel />)
    expect(field('宽').value).toBe('混合')
    expect(field('高').value).toBe('50')
  })

  it('commits on Enter and creates a single history entry', () => {
    render(<PropertiesPanel />)
    fireEvent.change(field('宽'), { target: { value: '200' } })
    fireEvent.keyDown(field('宽'), { key: 'Enter' })
    expect(useDocumentStore.getState().doc.nodes.a!.width).toBe(200)
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    act(() => {
      useDocumentStore.getState().undo()
    })
    expect(useDocumentStore.getState().doc.nodes.a!.width).toBe(100)
  })

  it('coalesces rapid edits into one history entry', () => {
    render(<PropertiesPanel />)
    for (const v of ['110', '120', '130']) {
      fireEvent.change(field('宽'), { target: { value: v } })
      fireEvent.keyDown(field('宽'), { key: 'Enter' })
    }
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(useDocumentStore.getState().doc.nodes.a!.width).toBe(130)
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
  })

  it('reverts on Escape without touching the document', () => {
    render(<PropertiesPanel />)
    fireEvent.change(field('宽'), { target: { value: '999' } })
    fireEvent.keyDown(field('宽'), { key: 'Escape' })
    expect(useDocumentStore.getState().doc.nodes.a!.width).toBe(100)
    expect(field('宽').value).toBe('100')
  })

  it('applies an edit to every selected node', () => {
    seed([
      createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 }),
      createRect({ id: 'b', x: 0, y: 0, width: 200, height: 50 }),
    ])
    render(<PropertiesPanel />)
    fireEvent.change(field('宽'), { target: { value: '80' } })
    fireEvent.keyDown(field('宽'), { key: 'Enter' })
    expect(useDocumentStore.getState().doc.nodes.a!.width).toBe(80)
    expect(useDocumentStore.getState().doc.nodes.b!.width).toBe(80)
  })

  it('only shows corner radius for rects', () => {
    render(<PropertiesPanel />)
    expect(screen.queryByLabelText('圆角')).not.toBeNull()
    act(() => {
      seed([createEllipse({ id: 'e', x: 0, y: 0 })])
    })
    expect(screen.queryByLabelText('圆角')).toBeNull()
  })

  it('shows text controls only for text nodes', () => {
    render(<PropertiesPanel />)
    expect(screen.queryByLabelText('字号')).toBeNull()
    act(() => {
      seed([createText({ id: 't', x: 0, y: 0, text: '你好' })])
    })
    expect(screen.queryByLabelText('字号')).not.toBeNull()
    expect(screen.queryByLabelText('字体')).not.toBeNull()
    expect(screen.queryByLabelText('字重')).not.toBeNull()
    expect(screen.queryByLabelText('行高')).not.toBeNull()
  })

  it('disables alignment for auto-width text', () => {
    seed([createText({ id: 't', x: 0, y: 0, text: '你好', autoWidth: true })])
    render(<PropertiesPanel />)
    expect(screen.getByLabelText('左对齐')).toBeDisabled()
    act(() => {
      seed([createText({ id: 't2', x: 0, y: 0, text: '你好', autoWidth: false })])
    })
    expect(screen.getByLabelText('左对齐')).not.toBeDisabled()
  })

  it('changes the fill color through the hex input', () => {
    render(<PropertiesPanel />)
    const hex = screen.getByLabelText('填充颜色') as HTMLInputElement
    fireEvent.change(hex, { target: { value: '#FF0000' } })
    fireEvent.keyDown(hex, { key: 'Enter' })
    const fill = useDocumentStore.getState().doc.nodes.a!.fill!
    expect(fill.color.toUpperCase()).toBe('#FF0000')
  })

  it('shows nothing selected state without fields', () => {
    useSelectionStore.getState().clear()
    render(<PropertiesPanel />)
    expect(screen.queryByLabelText('X')).toBeNull()
    expect(screen.getByText('未选中图形')).toBeInTheDocument()
  })

  it('edits overall opacity', () => {
    render(<PropertiesPanel />)
    fireEvent.change(field('不透明度'), { target: { value: '50' } })
    fireEvent.keyDown(field('不透明度'), { key: 'Enter' })
    expect(useDocumentStore.getState().doc.nodes.a!.opacity).toBe(0.5)
  })

  it('offers an arrow control only for connectors', () => {
    seed([createRect({ id: 'a', x: 0, y: 0 })])
    const { unmount } = render(<PropertiesPanel />)
    expect(screen.queryByLabelText('箭头')).toBeNull()
    unmount()

    seed([createConnector({ id: 'c', x: 0, y: 0, from: { point: { x: 0, y: 0 } }, to: { point: { x: 100, y: 0 } } })])
    render(<PropertiesPanel />)
    expect(screen.getByLabelText('箭头')).toBeInTheDocument()
  })

  it('changes the arrow style of the selected connector', () => {
    seed([createConnector({ id: 'c', x: 0, y: 0, from: { point: { x: 0, y: 0 } }, to: { point: { x: 100, y: 0 } } })])
    render(<PropertiesPanel />)
    fireEvent.change(field('箭头'), { target: { value: 'both' } })
    const node = useDocumentStore.getState().doc.nodes.c!
    expect(node.type === 'connector' && node.arrow).toBe('both')
  })

  it('shows the label field for shapes but not for text nodes or connectors', () => {
    render(<PropertiesPanel />)
    expect(screen.queryByLabelText('图形文字')).not.toBeNull()
    act(() => {
      seed([createText({ id: 't', x: 0, y: 0, text: '你好' })])
    })
    expect(screen.queryByLabelText('图形文字')).toBeNull()
    act(() => {
      seed([createConnector({ id: 'c', x: 0, y: 0, from: { point: { x: 0, y: 0 } }, to: { point: { x: 1, y: 0 } } })])
    })
    expect(screen.queryByLabelText('图形文字')).toBeNull()
  })

  it('writes the label text onto the selected shape', () => {
    render(<PropertiesPanel />)
    fireEvent.change(field('图形文字'), { target: { value: '按钮' } })
    expect(useDocumentStore.getState().doc.nodes.a!.label?.text).toBe('按钮')
  })

  it('edits the label font size and resets the colour to auto', () => {
    seed([
      createRect({
        id: 'a',
        x: 0,
        y: 0,
        label: { text: '标题', fontSize: 16, color: '#FF0000' },
      }),
    ])
    render(<PropertiesPanel />)
    fireEvent.change(field('文字字号'), { target: { value: '24' } })
    fireEvent.keyDown(field('文字字号'), { key: 'Enter' })
    const label = useDocumentStore.getState().doc.nodes.a!.label!
    expect(label.fontSize).toBe(24)
    fireEvent.click(screen.getByLabelText('文字自动配色'))
    expect(useDocumentStore.getState().doc.nodes.a!.label!.color).toBe('auto')
  })
})
