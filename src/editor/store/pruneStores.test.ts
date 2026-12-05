import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createPath, createRect, createText } from '@/editor/model/factory'
import { emptyDoc, type Doc } from '@/editor/model/types'
import { pruneStores } from './pruneStores'
import { useSelectionStore } from './selectionStore'
import { useUIStore } from './uiStore'

beforeEach(() => {
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ editingTextId: null, pathEditingId: null, anchorSelection: [] })
})

describe('pruneStores', () => {
  it('removes ids that no longer exist in the document', () => {
    const doc = emptyDoc()
    useSelectionStore.setState({ selectedIds: ['a', 'b'] })
    pruneStores(doc)
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('clears hovered id when the node is gone', () => {
    useSelectionStore.setState({ hoveredId: 'x' })
    pruneStores(emptyDoc())
    expect(useSelectionStore.getState().hoveredId).toBeNull()
  })

  it('clears path editing when the edited path is deleted', () => {
    useUIStore.setState({ pathEditingId: 'p1' })
    pruneStores(emptyDoc())
    expect(useUIStore.getState().pathEditingId).toBeNull()
  })

  it('clears path editing when the target is no longer a path', () => {
    const doc: Doc = emptyDoc()
    doc.nodes.p1 = createRect({ x: 0, y: 0, id: 'p1' })
    useUIStore.setState({ pathEditingId: 'p1' })
    pruneStores(doc)
    expect(useUIStore.getState().pathEditingId).toBeNull()
  })

  it('keeps path editing when the path still exists', () => {
    const doc = emptyDoc()
    doc.nodes.p1 = createPath({ x: 0, y: 0, id: 'p1' })
    useUIStore.setState({ pathEditingId: 'p1' })
    pruneStores(doc)
    expect(useUIStore.getState().pathEditingId).toBe('p1')
  })

  it('clears text editing when the target can no longer hold text', () => {
    const doc = emptyDoc()
    doc.nodes.t1 = createGroup({ x: 0, y: 0, id: 't1' })
    useUIStore.setState({ editingTextId: 't1' })
    pruneStores(doc)
    expect(useUIStore.getState().editingTextId).toBeNull()
  })

  it('keeps text editing while a labelable shape exists, since it edits the label', () => {
    const doc = emptyDoc()
    doc.nodes.t1 = createRect({ x: 0, y: 0, id: 't1' })
    useUIStore.setState({ editingTextId: 't1' })
    pruneStores(doc)
    expect(useUIStore.getState().editingTextId).toBe('t1')
  })

  it('keeps text editing while the text node exists', () => {
    const doc = emptyDoc()
    doc.nodes.t1 = createText({ x: 0, y: 0, id: 't1' })
    useUIStore.setState({ editingTextId: 't1' })
    pruneStores(doc)
    expect(useUIStore.getState().editingTextId).toBe('t1')
  })

  it('clears entered group when it is no longer a group', () => {
    const doc = emptyDoc()
    doc.nodes.g1 = createRect({ x: 0, y: 0, id: 'g1' })
    useSelectionStore.setState({ enteredGroupId: 'g1' })
    pruneStores(doc)
    expect(useSelectionStore.getState().enteredGroupId).toBeNull()
  })

  it('keeps entered group while it is still a group', () => {
    const doc = emptyDoc()
    doc.nodes.g1 = createGroup({ x: 0, y: 0, id: 'g1' })
    useSelectionStore.setState({ enteredGroupId: 'g1' })
    pruneStores(doc)
    expect(useSelectionStore.getState().enteredGroupId).toBe('g1')
  })

  it('drops out-of-range anchor selections', () => {
    const doc = emptyDoc()
    doc.nodes.p1 = createPath({
      x: 0,
      y: 0,
      id: 'p1',
      points: [
        { x: 0, y: 0, handleIn: null, handleOut: null },
        { x: 10, y: 0, handleIn: null, handleOut: null },
        { x: 20, y: 10, handleIn: null, handleOut: null },
      ],
    })
    useUIStore.setState({ pathEditingId: 'p1', anchorSelection: [0, 7] })
    pruneStores(doc)
    expect(useUIStore.getState().anchorSelection).toEqual([0])
  })

  it('clears anchor selection when not editing any path', () => {
    useUIStore.setState({ pathEditingId: null, anchorSelection: [0, 1] })
    pruneStores(emptyDoc())
    expect(useUIStore.getState().anchorSelection).toEqual([])
  })
})