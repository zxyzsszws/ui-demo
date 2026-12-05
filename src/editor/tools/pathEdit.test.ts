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

/** A path whose box origin is away from the world origin, so local and world differ. */
function seedOffset() {
  const doc = emptyDoc()
  doc.nodes.p = createPath({
    id: 'p',
    x: 100,
    y: 200,
    points: [pt(0, 0), pt(50, 0), pt(100, 50)],
    closed: false,
  })
  doc.childrenByParent[ROOT] = ['p']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: ['p'], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ pathEditingId: 'p', anchorSelection: [], viewport: { tx: 0, ty: 0, zoom: 1 } })
}

const node = () => useDocumentStore.getState().doc.nodes.p as PathNode

/** Where the canvas draws each anchor: the node origin plus its local point. */
const drawn = (): number[][] => {
  const n = node()
  return n.points.map((p) => [n.x + p.x, n.y + p.y])
}

/** The absolute position of an anchor's handle on the canvas. */
const handleWorld = (index: number, which: 'in' | 'out'): number[] => {
  const n = node()
  const p = n.points[index]!
  const h = which === 'in' ? p.handleIn : p.handleOut
  return [n.x + p.x + (h?.x ?? 0), n.y + p.y + (h?.y ?? 0)]
}

beforeEach(() => {
  seed([pt(0, 0), pt(50, 0), pt(100, 50)])
})

describe('path editing operations', () => {
  it('moveAnchor moves the anchor to the world position that was asked for', () => {
    seedOffset()
    // The node box sits at (100, 200), so a world target of (170, 220) is local (70, 20).
    moveAnchor('p', 1, { x: 170, y: 220 })
    expect(drawn()[1]).toEqual([170, 220])
    // The anchors that did not move stay where they were on the canvas.
    expect(drawn()[0]).toEqual([100, 200])
    expect(drawn()[2]).toEqual([200, 250])
  })

  it('moveHandle puts the handle at the world position that was asked for', () => {
    seedOffset()
    moveHandle('p', 1, 'out', { x: 180, y: 200 }, false)
    expect(handleWorld(1, 'out')).toEqual([180, 200])
    // The mirrored handle sits the same distance on the other side of the anchor.
    expect(handleWorld(1, 'in')).toEqual([120, 200])
  })

  it('insertAnchorAt inserts on the path nearest to the world position that was asked for', () => {
    seedOffset()
    // One pixel below the first segment, which runs from (100, 200) to (150, 200).
    insertAnchorAt('p', { x: 125, y: 201 })
    expect(drawn().some(([x, y]) => Math.abs(x! - 125) < 0.5 && y === 200)).toBe(true)
  })

  it('keeps the anchors that were not moved in place on a rotated path', () => {
    // The box sits at (100,100), is 100×50 and is rotated 90° about its centre,
    // so local anchor positions and world positions differ on both axes.
    const doc = emptyDoc()
    doc.nodes.p = createPath({
      id: 'p',
      x: 100,
      y: 100,
      width: 100,
      height: 50,
      rotation: 90,
      points: [pt(0, 0), pt(100, 0), pt(100, 50)],
      closed: false,
    })
    doc.childrenByParent[ROOT] = ['p']
    useDocumentStore.getState().loadDoc(doc)
    useSelectionStore.setState({ selectedIds: ['p'], hoveredId: null, enteredGroupId: null })
    useUIStore.setState({ pathEditingId: 'p', anchorSelection: [], viewport: { tx: 0, ty: 0, zoom: 1 } })

    /** The world position of a local point under the node's transform. */
    const worldOf = (n: PathNode, lx: number, ly: number): number[] => {
      const cx = n.x + n.width / 2
      const cy = n.y + n.height / 2
      const rad = (n.rotation * Math.PI) / 180
      const dx = lx - cx
      const dy = ly - cy
      return [cx + dx * Math.cos(rad) - dy * Math.sin(rad), cy + dx * Math.sin(rad) + dy * Math.cos(rad)]
    }
    const node = () => useDocumentStore.getState().doc.nodes.p as PathNode
    const untouched = () =>
      node().points
        .slice(0, 2)
        .map((p) => worldOf(node(), node().x + p.x, node().y + p.y))

    const before = untouched()

    // Move the last anchor to a world position beyond the others, so the box grows.
    moveAnchor('p', 2, { x: 500, y: 500 })
    expect(node().rotation).toBe(90)
    const after = untouched()
    expect(after[0]![0]).toBeCloseTo(before[0]![0]!, 6)
    expect(after[0]![1]).toBeCloseTo(before[0]![1]!, 6)
    expect(after[1]![0]).toBeCloseTo(before[1]![0]!, 6)
    expect(after[1]![1]).toBeCloseTo(before[1]![1]!, 6)
  })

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
