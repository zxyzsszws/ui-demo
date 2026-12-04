import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { emptyDoc } from '@/editor/model/types'
import { useSelectionStore } from './selectionStore'

beforeEach(() => {
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
})

describe('selection store', () => {
  it('select replaces the selection', () => {
    useSelectionStore.getState().select(['a', 'b'])
    useSelectionStore.getState().select(['c'])
    expect(useSelectionStore.getState().selectedIds).toEqual(['c'])
  })

  it('toggle adds then removes an id, keeping order', () => {
    const s = useSelectionStore.getState()
    s.select(['a'])
    s.toggle('b')
    expect(useSelectionStore.getState().selectedIds).toEqual(['a', 'b'])
    useSelectionStore.getState().toggle('a')
    expect(useSelectionStore.getState().selectedIds).toEqual(['b'])
  })

  it('clear empties the selection', () => {
    useSelectionStore.getState().select(['a'])
    useSelectionStore.getState().clear()
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('setHovered and enterGroup update their fields', () => {
    useSelectionStore.getState().setHovered('h1')
    useSelectionStore.getState().enterGroup('g1')
    expect(useSelectionStore.getState().hoveredId).toBe('h1')
    expect(useSelectionStore.getState().enteredGroupId).toBe('g1')
    useSelectionStore.getState().enterGroup(null)
    expect(useSelectionStore.getState().enteredGroupId).toBeNull()
  })

  it('prune keeps existing ids in their original order', () => {
    const doc = emptyDoc()
    doc.nodes.a = createRect({ x: 0, y: 0, id: 'a' })
    doc.nodes.b = createRect({ x: 0, y: 0, id: 'b' })
    useSelectionStore.setState({ selectedIds: ['a', 'gone', 'b'] })
    useSelectionStore.getState().prune(doc)
    expect(useSelectionStore.getState().selectedIds).toEqual(['a', 'b'])
  })
})