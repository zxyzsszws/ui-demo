import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type SceneNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { LayersPanel } from './LayersPanel'

function seed(nodes: SceneNode[], children?: Record<string, string[]>) {
  const doc = emptyDoc()
  for (const n of nodes) doc.nodes[n.id] = n
  doc.childrenByParent = children ?? { [ROOT]: nodes.map((n) => n.id) }
  for (const [parent, kids] of Object.entries(doc.childrenByParent)) {
    for (const id of kids) {
      const node = doc.nodes[id]
      if (node) doc.nodes[id] = { ...node, parentId: parent === ROOT ? null : parent }
    }
  }
  useDocumentStore.getState().loadDoc(doc)
}

const rows = () => Array.from(document.querySelectorAll('[role="treeitem"]'))
const rowNames = () => rows().map((r) => r.querySelector('.layer-name')!.textContent)

beforeEach(() => {
  seed([
    createRect({ id: 'a', x: 0, y: 0, name: '甲' }),
    createRect({ id: 'b', x: 0, y: 0, name: '乙' }),
  ])
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
})

describe('LayersPanel', () => {
  it('renders topmost node first', () => {
    render(<LayersPanel />)
    expect(rowNames()).toEqual(['乙', '甲'])
  })

  it('is a tree with levels and selection state', () => {
    seed(
      [createGroup({ id: 'g', x: 0, y: 0, name: '组' }), createRect({ id: 'c', x: 0, y: 0, name: '子' })],
      { [ROOT]: ['g'], g: ['c'] },
    )
    useSelectionStore.getState().select(['c'])
    render(<LayersPanel />)
    expect(document.querySelector('[role="tree"]')).not.toBeNull()
    expect(rows()[0]).toHaveAttribute('aria-level', '1')
    expect(rows()[1]).toHaveAttribute('aria-level', '2')
    expect(rows()[1]).toHaveAttribute('aria-selected', 'true')
    expect(rows()[0]).toHaveAttribute('aria-selected', 'false')
  })

  it('indents children by 12px per level', () => {
    seed(
      [createGroup({ id: 'g', x: 0, y: 0, name: '组' }), createRect({ id: 'c', x: 0, y: 0, name: '子' })],
      { [ROOT]: ['g'], g: ['c'] },
    )
    render(<LayersPanel />)
    const child = rows()[1] as HTMLElement
    expect(child.style.paddingLeft).toBe('24px') // depth 2 → (2-1)*12 + base 12
  })

  it('clicking a row selects exactly that node, not its outermost group', () => {
    seed(
      [createGroup({ id: 'g', x: 0, y: 0, name: '组' }), createRect({ id: 'c', x: 0, y: 0, name: '子' })],
      { [ROOT]: ['g'], g: ['c'] },
    )
    render(<LayersPanel />)
    fireEvent.click(screen.getByText('子'))
    expect(useSelectionStore.getState().selectedIds).toEqual(['c'])
  })

  it('selects a locked node from the panel', () => {
    seed([createRect({ id: 'a', x: 0, y: 0, name: '甲', locked: true })])
    render(<LayersPanel />)
    fireEvent.click(screen.getByText('甲'))
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })

  it('toggles visibility without changing selection', () => {
    useSelectionStore.getState().select(['a'])
    render(<LayersPanel />)
    fireEvent.click(screen.getByLabelText('隐藏 甲'))
    expect(useDocumentStore.getState().doc.nodes.a!.visible).toBe(false)
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
    expect(screen.getByLabelText('显示 甲')).toBeInTheDocument()
  })

  it('toggles lock with a labelled button', () => {
    render(<LayersPanel />)
    fireEvent.click(screen.getByLabelText('锁定 甲'))
    expect(useDocumentStore.getState().doc.nodes.a!.locked).toBe(true)
    expect(screen.getByLabelText('解锁 甲')).toBeInTheDocument()
  })

  it('renaming commits on Enter and creates one history entry', () => {
    render(<LayersPanel />)
    fireEvent.doubleClick(screen.getByText('甲'))
    const input = screen.getByDisplayValue('甲')
    fireEvent.change(input, { target: { value: '新名字' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(useDocumentStore.getState().doc.nodes.a!.name).toBe('新名字')
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    act(() => {
      useDocumentStore.getState().undo()
    })
    expect(useDocumentStore.getState().doc.nodes.a!.name).toBe('甲')
  })

  it('renaming cancels on Escape', () => {
    render(<LayersPanel />)
    fireEvent.doubleClick(screen.getByText('甲'))
    const input = screen.getByDisplayValue('甲')
    fireEvent.change(input, { target: { value: '丢弃' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(useDocumentStore.getState().doc.nodes.a!.name).toBe('甲')
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
    expect(screen.queryByDisplayValue('丢弃')).toBeNull()
  })

  it('an empty rename keeps the old name', () => {
    render(<LayersPanel />)
    fireEvent.doubleClick(screen.getByText('甲'))
    const input = screen.getByDisplayValue('甲')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(useDocumentStore.getState().doc.nodes.a!.name).toBe('甲')
  })

  it('keyboard arrows move the focused row', () => {
    render(<LayersPanel />)
    const first = rows()[0] as HTMLElement
    act(() => {
      first.focus()
    })
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows()[1])
    fireEvent.keyDown(rows()[1]!, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows()[0])
  })

  it('Enter on a focused row starts renaming', () => {
    render(<LayersPanel />)
    const first = rows()[0] as HTMLElement
    act(() => {
      first.focus()
    })
    fireEvent.keyDown(first, { key: 'Enter' })
    expect(screen.getByDisplayValue('乙')).toBeInTheDocument()
  })

  it('visibility and lock toggles are real buttons with titles', () => {
    render(<LayersPanel />)
    const eye = screen.getByLabelText('隐藏 甲')
    expect(eye.tagName).toBe('BUTTON')
    expect(eye).toHaveAttribute('title')
  })
})
