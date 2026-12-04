import { beforeEach, describe, expect, it } from 'vitest'
import { createPath } from '@/editor/model/factory'
import { ROOT, emptyDoc, type PathNode, type PathPoint } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { deleteSelectedAnchors, insertAnchorAt, moveAnchor, moveHandle, setAnchorSelection, toggleAnchorSmooth } from './pathEdit'

const pt = (x: number, y: number): PathPoint => ({ x, y, handleIn: null, handleOut: null })

function seed(points: PathPoint[]) {
  const doc = emptyDoc()
  doc.nodes.p = createPath({ id: 'p', x: 0, y: 0, points, closed: false })
  doc.childrenByParent[ROOT] = ['p']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: ['p'], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ pathEditingId: 'p', anchorSelection: [], viewport: { tx: 0, ty: 0, zoom: 1 } })
}

const node = () => useDocumentStore.getState().doc.nodes.p as PathNode

beforeEach(() => {
  seed([pt(0, 0), pt(50, 0), pt(100, 50)])
})

describe('path editing operations', () => {
  it('moveAnchor translates the anchor and keeps its handles relative', () => {
    useDocumentStore.getState().mutate((d) => {
      const n = d.nodes.p
      if (n?.type === 'path') n.points[1] = { ...n.points[1]!, handleOut: { x: 10, y: 0 } }
    })
    moveAnchor('p', 1, { x: 70, y: 20 })
    const p = node().points[1]!
    expect(p.x).toBe(70)
    expect(p.y).toBe(20)
    expect(p.handleOut).toEqual({ x: 10, y: 0 })
  })

  it('moveHandle mirrors the opposite handle unless alt', () => {
    moveHandle('p', 1, 'out', { x: 80, y: 0 }, false)
    const p = node().points[1]!
    expect(p.handleOut).toEqual({ x: 30, y: 0 })
    expect(p.handleIn).toEqual({ x: -30, y: 0 })
    moveHandle('p', 1, 'out', { x: 90, y: 10 }, true)
    expect(node().points[1]!.handleIn).toEqual({ x: -30, y: 0 })
  })

  it('insertAnchorAt adds a point on the nearest segment', () => {
    insertAnchorAt('p', { x: 25, y: 1 })
    expect(node().points).toHaveLength(4)
    expect(node().points[1]!.x).toBeCloseTo(25, 0)
  })

  it('deleteSelectedAnchors removes the selection', () => {
    setAnchorSelection([1])
    deleteSelectedAnchors('p')
    expect(node().points.map((p) => p.x)).toEqual([0, 100])
  })

  it('deleting down to one point removes the whole node', () => {
    seed([pt(0, 0), pt(50, 0)])
    setAnchorSelection([0])
    deleteSelectedAnchors('p')
    expect(useDocumentStore.getState().doc.nodes.p).toBeUndefined()
    expect(useUIStore.getState().pathEditingId).toBeNull()
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('toggleAnchorSmooth flips corner to smooth and back', () => {
    toggleAnchorSmooth('p', 1)
    expect(node().points[1]!.handleIn).not.toBeNull()
    toggleAnchorSmooth('p', 1)
    expect(node().points[1]!.handleIn).toBeNull()
  })

  it('each operation is one history step', () => {
    moveAnchor('p', 1, { x: 70, y: 20 })
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(node().points[1]!.x).toBe(50)
  })

  it('setAnchorSelection stores the indices in the ui store', () => {
    setAnchorSelection([0, 2])
    expect(useUIStore.getState().anchorSelection).toEqual([0, 2])
  })
})
