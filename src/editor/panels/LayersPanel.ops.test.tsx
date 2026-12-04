import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

const rowOf = (id: string) => document.querySelector(`[data-layer-id="${id}"]`) as HTMLElement

function makeDataTransfer(): DataTransfer {
  const store = new Map<string, string>()
  return {
    setData: (k: string, v: string) => void store.set(k, v),
    getData: (k: string) => store.get(k) ?? '',
    types: ['application/x-layer-id'],
    effectAllowed: 'move',
    dropEffect: 'move',
  } as unknown as DataTransfer
}

/**
 * jsdom's DragEvent carries no clientY, so the drop is dispatched as a
 * MouseEvent of type 'drop' with the dataTransfer attached; React routes
 * onDrop by event type.
 */
function dropAt(target: HTMLElement, clientY: number, dt: DataTransfer): void {
  const ev = new MouseEvent('drop', { bubbles: true, clientY })
  Object.defineProperty(ev, 'dataTransfer', { value: dt })
  fireEvent(target, ev)
}

function stubRect(el: HTMLElement, box: { top: number; height: number }): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    top: box.top,
    bottom: box.top + box.height,
    height: box.height,
    left: 0,
    right: 200,
    width: 200,
    x: 0,
    y: box.top,
    toJSON: () => ({}),
  } as DOMRect)
}

beforeEach(() => {
  seed([
    createRect({ id: 'a', x: 0, y: 0, name: '甲' }),
    createRect({ id: 'b', x: 0, y: 0, name: '乙' }),
    createGroup({ id: 'g', x: 0, y: 0, name: '组' }),
  ])
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
})

describe('LayersPanel drag reorder', () => {
  it('dropping below a row moves the drag above it in the stack', () => {
    render(<LayersPanel />)
    // Rows list topmost first: [g, b, a]. Dropping g on the lower half of b
    // means "just above b" → children [a, g, b].
    const source = rowOf('g')
    const target = rowOf('b')
    stubRect(target, { top: 100, height: 24 })
    const dt = makeDataTransfer()
    fireEvent.dragStart(source, { dataTransfer: dt })
    dropAt(target, 120, dt)
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual(['a', 'g', 'b'])
  })

  it('dropping above a row moves the drag below it in the stack', () => {
    render(<LayersPanel />)
    // Dropping a on the upper half of b means "just below b" → children [b, a, g].
    const source = rowOf('a')
    const target = rowOf('b')
    stubRect(target, { top: 100, height: 24 })
    const dt = makeDataTransfer()
    fireEvent.dragStart(source, { dataTransfer: dt })
    dropAt(target, 105, dt)
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual(['b', 'a', 'g'])
  })

  it('dropping on the middle of a group row moves inside it', () => {
    render(<LayersPanel />)
    const source = rowOf('a')
    const target = rowOf('g')
    stubRect(target, { top: 100, height: 24 })
    const dt = makeDataTransfer()
    fireEvent.dragStart(source, { dataTransfer: dt })
    dropAt(target, 112, dt)
    const doc = useDocumentStore.getState().doc
    expect(doc.childrenByParent.g).toEqual(['a'])
    expect(doc.nodes.a!.parentId).toBe('g')
  })
})

describe('LayersPanel context menu', () => {
  it('right-click opens a menu with structure actions', () => {
    useSelectionStore.getState().select(['a'])
    render(<LayersPanel />)
    fireEvent.contextMenu(rowOf('a'))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    for (const label of ['置顶', '置底', '上移一层', '下移一层', '复制', '删除']) {
      expect(screen.getByRole('menuitem', { name: label })).toBeInTheDocument()
    }
  })

  it('Escape closes the menu', () => {
    useSelectionStore.getState().select(['a'])
    render(<LayersPanel />)
    fireEvent.contextMenu(rowOf('a'))
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('delete removes the selected node and prunes the selection', () => {
    useSelectionStore.getState().select(['a'])
    render(<LayersPanel />)
    fireEvent.contextMenu(rowOf('a'))
    act(() => {
      screen.getByRole('menuitem', { name: '删除' }).click()
    })
    expect(useDocumentStore.getState().doc.nodes.a).toBeUndefined()
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('group action groups the current selection', () => {
    useSelectionStore.getState().select(['a', 'b'])
    render(<LayersPanel />)
    fireEvent.contextMenu(rowOf('a'))
    act(() => {
      screen.getByRole('menuitem', { name: '分组' }).click()
    })
    const doc = useDocumentStore.getState().doc
    const groups = Object.values(doc.nodes).filter((n) => n.type === 'group' && n.id !== 'g')
    expect(groups).toHaveLength(1)
    expect(doc.childrenByParent[groups[0]!.id]).toEqual(['a', 'b'])
  })
})
