import { beforeEach, describe, expect, it } from 'vitest'
import { createConnector, createGroup, createRect } from '@/editor/model/factory'
import type { Vec2 } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeSelectTool, type WorldEvent } from './selectTool'

/** g > [c1, c2], next to a top-level rect a; a locked rect and a hidden rect beside them. */
function seed() {
  const s = useDocumentStore.getState()
  s.loadDoc({ nodes: {}, childrenByParent: { root: [] } })
  const g = createGroup({ id: 'g', x: 0, y: 0 })
  const c1 = createRect({ id: 'c1', x: 0, y: 0, width: 100, height: 100 })
  const c2 = createRect({ id: 'c2', x: 200, y: 0, width: 100, height: 100 })
  const a = createRect({ id: 'a', x: 400, y: 0, width: 100, height: 100 })
  const locked = createRect({ id: 'locked', x: 0, y: 300, width: 100, height: 100, locked: true })
  const hidden = createRect({ id: 'hidden', x: 200, y: 300, width: 100, height: 100, visible: false })
  const store = useDocumentStore.getState()
  store.addNode(g)
  store.addNode(c1, 'g')
  store.addNode(c2, 'g')
  store.addNode(a)
  store.addNode(locked)
  store.addNode(hidden)
}

const at = (x: number, y: number, mods: Partial<WorldEvent> = {}): WorldEvent => ({
  world: { x, y },
  screen: { x, y },
  shift: false,
  alt: false,
  meta: false,
  pointerId: 1,
  hitId: null,
  ...mods,
})

/** press, move through each point, release */
function drag(tool: ReturnType<typeof makeSelectTool>, points: Vec2[], mods = {}): void {
  const [first, ...rest] = points
  tool.onPointerDown(at(first!.x, first!.y, mods))
  for (const p of rest) tool.onPointerMove(at(p.x, p.y, mods))
  tool.onPointerUp(at(points[points.length - 1]!.x, points[points.length - 1]!.y, mods))
}

beforeEach(() => {
  seed()
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ marquee: null })
})

describe('select tool', () => {
  it('selects the outermost group when clicking one of its children', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(10, 10, { hitId: 'c1' }))
    tool.onPointerUp(at(10, 10, { hitId: 'c1' }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['g'])
  })

  it('selects a top-level node itself', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(450, 50, { hitId: 'a' }))
    tool.onPointerUp(at(450, 50, { hitId: 'a' }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })

  it('selects the direct child when inside the entered group', () => {
    useSelectionStore.getState().enterGroup('g')
    const tool = makeSelectTool()
    tool.onPointerDown(at(250, 50, { hitId: 'c2' }))
    tool.onPointerUp(at(250, 50, { hitId: 'c2' }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['c2'])
  })

  it('shift-click toggles membership', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(450, 50, { hitId: 'a', shift: true }))
    tool.onPointerUp(at(450, 50, { hitId: 'a', shift: true }))
    tool.onPointerDown(at(10, 10, { hitId: 'c1', shift: true }))
    tool.onPointerUp(at(10, 10, { hitId: 'c1', shift: true }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['a', 'g'])
    tool.onPointerDown(at(450, 50, { hitId: 'a', shift: true }))
    tool.onPointerUp(at(450, 50, { hitId: 'a', shift: true }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['g'])
  })

  it('clears the selection when clicking empty space', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    tool.onPointerDown(at(2000, 2000))
    tool.onPointerUp(at(2000, 2000))
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('keeps the selection when shift-clicking empty space', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    tool.onPointerDown(at(2000, 2000, { shift: true }))
    tool.onPointerUp(at(2000, 2000, { shift: true }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })

  it('ignores a click on a locked node and clears the selection', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    tool.onPointerDown(at(50, 350, { hitId: 'locked' }))
    tool.onPointerUp(at(50, 350, { hitId: 'locked' }))
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('does not start a marquee when the press is on a shape', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(450, 50, { hitId: 'a' }))
    tool.onPointerMove(at(480, 80, { hitId: 'a' }))
    expect(useUIStore.getState().marquee).toBeNull()
    tool.onPointerUp(at(480, 80, { hitId: 'a' }))
  })

  it('does not start a marquee before the pointer moves past the drag threshold', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(1000, 1000))
    // 2px on each axis is a travel of about 2.8px, still under the 4px threshold.
    tool.onPointerMove(at(1002, 1002))
    expect(useUIStore.getState().marquee).toBeNull()
    // The distance is measured from the press point, not from the previous event.
    tool.onPointerMove(at(1001, 1003))
    expect(useUIStore.getState().marquee).toBeNull()
    tool.onPointerMove(at(1005, 1003))
    expect(useUIStore.getState().marquee).toEqual({ x: 1000, y: 1000, width: 5, height: 3 })
    tool.onPointerUp(at(1005, 1003))
    expect(useUIStore.getState().marquee).toBeNull()
  })

  it('measures the drag threshold as straight-line travel', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(1000, 1000))
    // 3px on both axes is a travel of about 4.2px, past the threshold.
    tool.onPointerMove(at(1003, 1003))
    expect(useUIStore.getState().marquee).toEqual({ x: 1000, y: 1000, width: 3, height: 3 })
    tool.onPointerUp(at(1003, 1003))
  })

  it('selects what a marquee covers and replaces the previous selection', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    // The marquee spans x ∈ [50, 600], y ∈ [-50, 150]: the group (x 0–300 through c2) and a.
    drag(tool, [
      { x: 600, y: -50 },
      { x: 50, y: 150 },
    ])
    expect(useSelectionStore.getState().selectedIds).toEqual(['g', 'a'])
  })

  it('adds a marquee to the selection when shift is held, without duplicating', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    drag(tool, [
      { x: 600, y: -50 },
      { x: 50, y: 150 },
    ], { shift: true })
    expect(useSelectionStore.getState().selectedIds).toEqual(['a', 'g'])
  })

  it('selects direct children with a marquee inside the entered group', () => {
    useSelectionStore.getState().enterGroup('g')
    const tool = makeSelectTool()
    // Inside the entered group the marquee spans x ∈ [250, 350] and touches only c2 (x 200–300).
    drag(tool, [
      { x: 350, y: -50 },
      { x: 250, y: 150 },
    ])
    expect(useSelectionStore.getState().selectedIds).toEqual(['c2'])
  })

  it('ignores another pointer while one press is active', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(2000, 2000))
    tool.onPointerMove(at(2100, 2100))
    expect(useUIStore.getState().marquee).toEqual({ x: 2000, y: 2000, width: 100, height: 100 })
    // A second pointer neither moves the marquee nor ends the press.
    tool.onPointerMove(at(2300, 2300, { pointerId: 2 }))
    expect(useUIStore.getState().marquee).toEqual({ x: 2000, y: 2000, width: 100, height: 100 })
    tool.onPointerUp(at(2300, 2300, { pointerId: 2 }))
    expect(useUIStore.getState().marquee).toEqual({ x: 2000, y: 2000, width: 100, height: 100 })
    tool.onPointerUp(at(2100, 2100))
    expect(useUIStore.getState().marquee).toBeNull()
  })

  it('cancels a marquee without changing the selection when deactivated mid-drag', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    // Shift keeps the existing selection through the press; deactivating must not commit the marquee.
    tool.onPointerDown(at(2000, 2000, { shift: true }))
    tool.onPointerMove(at(2200, 2200, { shift: true }))
    tool.onDeactivate?.()
    expect(useUIStore.getState().marquee).toBeNull()
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
    // A stale release after deactivation does nothing.
    tool.onPointerUp(at(2200, 2200, { shift: true }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })

  it('drops selected ids that no longer exist after the pointer is released', () => {
    useSelectionStore.setState({ selectedIds: ['a', 'gone'] })
    const tool = makeSelectTool()
    tool.onPointerDown(at(2000, 2000))
    tool.onPointerUp(at(2000, 2000))
    tool.onPointerDown(at(450, 50, { hitId: 'a' }))
    tool.onPointerUp(at(450, 50, { hitId: 'a' }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })

  it('re-binds a dragged connector end to the shape under it, looking through the connector', () => {
    useDocumentStore.getState().addNode(
      createConnector({
        id: 'k',
        x: 0,
        y: 0,
        from: { nodeId: 'c1', side: 'right', x: 100, y: 50 },
        to: { nodeId: 'c2', side: 'left', x: 200, y: 50 },
      }),
    )
    useSelectionStore.setState({ selectedIds: ['k'], hoveredId: null, enteredGroupId: null })
    const tool = makeSelectTool()
    // The dragged end sits under the pointer, so the connector is the topmost hit.
    const over = { hitId: 'k', hitIds: ['k', 'a'] }
    tool.onPointerDown(at(200, 50, { endId: 'to' }))
    tool.onPointerMove(at(300, 50, { endId: 'to', ...over }))
    expect(useSelectionStore.getState().hoveredId).toBe('a')
    tool.onPointerUp(at(450, 50, over))
    const k = useDocumentStore.getState().doc.nodes['k']
    expect(k?.type === 'connector' && k.to.nodeId).toBe('a')
    expect(useSelectionStore.getState().hoveredId).toBeNull()
  })
})
