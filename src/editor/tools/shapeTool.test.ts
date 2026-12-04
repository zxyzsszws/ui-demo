import { beforeEach, describe, expect, it } from 'vitest'
import { ROOT, emptyDoc, type LineNode, type RectNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeShapeTool } from './shapeTool'
import type { WorldEvent } from './toolRegistry'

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

beforeEach(() => {
  useDocumentStore.getState().loadDoc(emptyDoc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ activeTool: 'rect', draft: null, marquee: null })
})

describe('makeShapeTool', () => {
  it('a click without drag creates a 100x100 shape and switches back to select', () => {
    const tool = makeShapeTool('rect')
    tool.onPointerDown(at(50, 60))
    tool.onPointerUp(at(50, 60))
    const doc = useDocumentStore.getState().doc
    const ids = doc.childrenByParent[ROOT]!
    expect(ids).toHaveLength(1)
    const node = doc.nodes[ids[0]!] as RectNode
    expect(node.type).toBe('rect')
    expect({ x: node.x, y: node.y, width: node.width, height: node.height }).toEqual({
      x: 50,
      y: 60,
      width: 100,
      height: 100,
    })
    expect(useUIStore.getState().activeTool).toBe('select')
    expect(useSelectionStore.getState().selectedIds).toEqual([node.id])
  })

  it('a zero-size drag does not create a degenerate node', () => {
    const tool = makeShapeTool('ellipse')
    tool.onPointerDown(at(10, 10))
    // 2px of travel stays under the 4px threshold → treated as a click.
    tool.onPointerMove(at(12, 10))
    tool.onPointerUp(at(12, 10))
    const doc = useDocumentStore.getState().doc
    const ids = doc.childrenByParent[ROOT]!
    expect(ids).toHaveLength(1)
    const node = doc.nodes[ids[0]!]!
    expect(node.type).toBe('ellipse')
    expect(node.width).toBe(100)
    expect(node.height).toBe(100)
    expect(useUIStore.getState().activeTool).toBe('select')
  })

  it('a drag creates the dragged rect in one history step', () => {
    const tool = makeShapeTool('rect')
    tool.onPointerDown(at(100, 100))
    for (let i = 1; i <= 20; i++) tool.onPointerMove(at(100 + i * 5, 100 + i * 3))
    tool.onPointerUp(at(200, 160))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!] as RectNode
    expect({ x: node.x, y: node.y, width: node.width, height: node.height }).toEqual({
      x: 100,
      y: 100,
      width: 100,
      height: 60,
    })
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
  })

  it('the draft lives only in the ui store while dragging', () => {
    const tool = makeShapeTool('rect')
    tool.onPointerDown(at(0, 0))
    tool.onPointerMove(at(40, 30))
    expect(useUIStore.getState().draft).toEqual({
      kind: 'rect',
      rect: { x: 0, y: 0, width: 40, height: 30 },
    })
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
    tool.onPointerUp(at(40, 30))
    expect(useUIStore.getState().draft).toBeNull()
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toHaveLength(1)
  })

  it('shift during the drag makes a square', () => {
    const tool = makeShapeTool('rect')
    tool.onPointerDown(at(0, 0))
    tool.onPointerMove(at(100, 40, { shift: true }))
    tool.onPointerUp(at(100, 40, { shift: true }))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!]!
    expect(node.width).toBe(100)
    expect(node.height).toBe(100)
  })

  it('creates an ellipse from a drag', () => {
    const tool = makeShapeTool('ellipse')
    tool.onPointerDown(at(10, 20))
    tool.onPointerMove(at(70, 80))
    tool.onPointerUp(at(70, 80))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!]!
    expect(node.type).toBe('ellipse')
    expect({ x: node.x, y: node.y, width: node.width, height: node.height }).toEqual({
      x: 10,
      y: 20,
      width: 60,
      height: 60,
    })
  })

  it('creates a line whose box matches its endpoints', () => {
    const tool = makeShapeTool('line')
    tool.onPointerDown(at(10, 20))
    tool.onPointerMove(at(110, 60))
    tool.onPointerUp(at(110, 60))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!] as LineNode
    expect(node.type).toBe('line')
    expect(node.points).toEqual([0, 0, 100, 40])
    expect({ x: node.x, y: node.y, width: node.width, height: node.height }).toEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 40,
    })
  })

  it('a line click creates a horizontal 100px line', () => {
    const tool = makeShapeTool('line')
    tool.onPointerDown(at(5, 5))
    tool.onPointerUp(at(5, 5))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!] as LineNode
    expect(node.points).toEqual([0, 0, 100, 0])
    expect(node.width).toBe(100)
    expect(node.height).toBe(0)
  })

  it('deactivating mid-drag drops the draft without creating anything', () => {
    const tool = makeShapeTool('rect')
    tool.onPointerDown(at(0, 0))
    tool.onPointerMove(at(50, 50))
    tool.onDeactivate?.()
    expect(useUIStore.getState().draft).toBeNull()
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
    // A stale release after deactivation creates nothing either.
    tool.onPointerUp(at(50, 50))
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
  })

  it('ignores a second pointer while one press is active', () => {
    const tool = makeShapeTool('rect')
    tool.onPointerDown(at(0, 0))
    tool.onPointerMove(at(50, 50, { pointerId: 2 }))
    expect(useUIStore.getState().draft).toBeNull()
    tool.onPointerUp(at(50, 50, { pointerId: 2 }))
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
    tool.onPointerMove(at(50, 50))
    tool.onPointerUp(at(50, 50))
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toHaveLength(1)
  })
})
