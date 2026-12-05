import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRect, createText } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { TextEditor } from './TextEditor'

beforeEach(() => {
  const doc = emptyDoc()
  doc.nodes.t = createText({ id: 't', x: 10, y: 20, text: '原文', fontSize: 16 })
  doc.childrenByParent[ROOT] = ['t']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, editingTextId: null })
})

describe('TextEditor', () => {
  it('renders nothing when not editing', () => {
    render(<TextEditor />)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('opens a textarea with the node text when editing starts', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    const ta = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(ta.value).toBe('原文')
  })

  it('commits on Escape and closes', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    const ta = screen.getByRole('textbox')
    fireEvent.change(ta, { target: { value: '新文本' } })
    fireEvent.keyDown(ta, { key: 'Escape' })
    expect(useDocumentStore.getState().doc.nodes.t!.type === 'text' && (useDocumentStore.getState().doc.nodes.t as { text: string }).text).toBe('新文本')
    expect(useUIStore.getState().editingTextId).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('commits on blur', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    const ta = screen.getByRole('textbox')
    fireEvent.change(ta, { target: { value: '失焦提交' } })
    fireEvent.blur(ta)
    const node = useDocumentStore.getState().doc.nodes.t!
    expect(node.type === 'text' && node.text).toBe('失焦提交')
    expect(useUIStore.getState().editingTextId).toBeNull()
  })

  it('Enter inserts a newline instead of committing', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    const ta = screen.getByRole('textbox') as HTMLTextAreaElement
    fireEvent.change(ta, { target: { value: '第一行' } })
    fireEvent.keyDown(ta, { key: 'Enter' })
    expect(useUIStore.getState().editingTextId).toBe('t')
    expect(screen.getByRole('textbox')).toBeInTheDocument()
  })

  it('updates the node text live so the canvas reflects typing', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '实时' } })
    const node = useDocumentStore.getState().doc.nodes.t!
    expect(node.type === 'text' && node.text).toBe('实时')
  })

  it('the whole edit is one history step', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    const ta = screen.getByRole('textbox')
    fireEvent.change(ta, { target: { value: '一' } })
    fireEvent.change(ta, { target: { value: '一二' } })
    fireEvent.change(ta, { target: { value: '一二三' } })
    fireEvent.keyDown(ta, { key: 'Escape' })
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    act(() => {
      useDocumentStore.getState().undo()
    })
    const node = useDocumentStore.getState().doc.nodes.t!
    expect(node.type === 'text' && node.text).toBe('原文')
  })

  it('does not leak keystrokes to the canvas while editing', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    const ta = screen.getByRole('textbox')
    fireEvent.keyDown(ta, { key: 'v' })
    expect(useUIStore.getState().activeTool).not.toBe('hand')
    // The event is stopped from bubbling to window-level shortcut handlers.
    let windowSaw = false
    const listener = (): void => {
      windowSaw = true
    }
    window.addEventListener('keydown', listener)
    fireEvent.keyDown(ta, { key: 'r' })
    window.removeEventListener('keydown', listener)
    expect(windowSaw).toBe(false)
  })

  it('styles the textarea to match the node font', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    const ta = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(ta.style.fontSize).toBe('16px')
    expect(ta.style.left).toBe('10px')
    expect(ta.style.top).toBe('20px')
  })

  it('closes without a commit when the node disappears', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('t')
    })
    act(() => {
      useDocumentStore.getState().removeNodes(['t'])
    })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(useUIStore.getState().editingTextId).toBeNull()
  })
})

describe('TextEditor for shape labels', () => {
  beforeEach(() => {
    const doc = emptyDoc()
    doc.nodes.r = createRect({
      id: 'r',
      x: 10,
      y: 20,
      width: 200,
      height: 100,
      label: { text: '原文', fontSize: 18, color: 'auto' },
    })
    doc.childrenByParent[ROOT] = ['r']
    useDocumentStore.getState().loadDoc(doc)
    useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, editingTextId: null })
  })

  it('opens with the label text when a shape is edited', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('r')
    })
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('原文')
  })

  it('writes the label without resizing the shape', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('r')
    })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '很长很长的一段文字' } })
    const node = useDocumentStore.getState().doc.nodes.r!
    expect(node.label?.text).toBe('很长很长的一段文字')
    expect(node.width).toBe(200)
    expect(node.height).toBe(100)
  })

  it('creates a label on a shape that had none', () => {
    const doc = emptyDoc()
    doc.nodes.r2 = createRect({ id: 'r2', x: 0, y: 0, width: 100, height: 50 })
    doc.childrenByParent[ROOT] = ['r2']
    useDocumentStore.getState().loadDoc(doc)
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('r2')
    })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '新文字' } })
    expect(useDocumentStore.getState().doc.nodes.r2!.label?.text).toBe('新文字')
  })

  it('is one history step, undone back to the original label', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('r')
    })
    const ta = screen.getByRole('textbox')
    fireEvent.change(ta, { target: { value: '一' } })
    fireEvent.change(ta, { target: { value: '一二' } })
    fireEvent.keyDown(ta, { key: 'Escape' })
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    act(() => {
      useDocumentStore.getState().undo()
    })
    expect(useDocumentStore.getState().doc.nodes.r!.label?.text).toBe('原文')
  })

  it('styles the textarea over the shape, centred and with the label size', () => {
    render(<TextEditor />)
    act(() => {
      useUIStore.getState().setEditingText('r')
    })
    const ta = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(ta.style.left).toBe('10px')
    expect(ta.style.top).toBe('20px')
    expect(ta.style.width).toBe('200px')
    expect(ta.style.height).toBe('100px')
    expect(ta.style.fontSize).toBe('18px')
    expect(ta.style.textAlign).toBe('center')
  })
})
