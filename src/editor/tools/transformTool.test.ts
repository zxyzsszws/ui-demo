import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeSelectTool } from './selectTool'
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
  const doc = emptyDoc()
  doc.nodes.a = createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 })
  doc.childrenByParent[ROOT] = ['a']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ activeTool: 'select', marquee: null, draft: null })
})

describe('select tool dragging a shape', () => {
  it('moves the pressed shape once the drag passes the threshold, in one history step', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(10, 10, { hitId: 'a' }))
    for (let i = 1; i <= 10; i++) tool.onPointerMove(at(10 + i * 5, 10 + i * 2, { hitId: 'a' }))
    tool.onPointerUp(at(60, 30, { hitId: 'a' }))
    const node = useDocumentStore.getState().doc.nodes.a!
    expect(node.x).toBe(50)
    expect(node.y).toBe(20)
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(useDocumentStore.getState().doc.nodes.a!.x).toBe(0)
  })

  it('a press without travel does not move the shape or add history', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(10, 10, { hitId: 'a' }))
    tool.onPointerMove(at(12, 11, { hitId: 'a' }))
    tool.onPointerUp(at(12, 11, { hitId: 'a' }))
    expect(useDocumentStore.getState().doc.nodes.a!.x).toBe(0)
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })

  it('dragging an unselected shape selects it first, then moves it', () => {
    useSelectionStore.getState().select([])
    const tool = makeSelectTool()
    tool.onPointerDown(at(10, 10, { hitId: 'a' }))
    tool.onPointerMove(at(40, 40, { hitId: 'a' }))
    tool.onPointerUp(at(40, 40, { hitId: 'a' }))
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
    expect(useDocumentStore.getState().doc.nodes.a!.x).toBe(30)
  })

  it('dragging a shape that is part of a multi-selection moves the whole selection', () => {
    // Build the whole document before loading: the store keeps it immutable.
    const doc = emptyDoc()
    doc.nodes.a = createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 })
    doc.nodes.b = createRect({ id: 'b', x: 200, y: 0, width: 100, height: 50 })
    doc.childrenByParent[ROOT] = ['a', 'b']
    useDocumentStore.getState().loadDoc(doc)
    useSelectionStore.getState().select(['a', 'b'])
    const tool = makeSelectTool()
    tool.onPointerDown(at(10, 10, { hitId: 'a' }))
    tool.onPointerMove(at(30, 20, { hitId: 'a' }))
    tool.onPointerUp(at(30, 20, { hitId: 'a' }))
    expect(useDocumentStore.getState().doc.nodes.a!.x).toBe(20)
    expect(useDocumentStore.getState().doc.nodes.b!.x).toBe(220)
    expect(useSelectionStore.getState().selectedIds).toEqual(['a', 'b'])
  })

  it('shift-press on a selected shape keeps the selection for the drag', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    // Shift would normally toggle 'a' off; when a drag follows, the selection must survive.
    tool.onPointerDown(at(10, 10, { hitId: 'a', shift: true }))
    tool.onPointerMove(at(40, 40, { hitId: 'a', shift: true }))
    tool.onPointerUp(at(40, 40, { hitId: 'a', shift: true }))
    expect(useDocumentStore.getState().doc.nodes.a!.x).toBe(30)
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })

  it('deactivating mid-move reverts nothing but stops cleanly with one history step', () => {
    const tool = makeSelectTool()
    tool.onPointerDown(at(10, 10, { hitId: 'a' }))
    tool.onPointerMove(at(40, 40, { hitId: 'a' }))
    tool.onDeactivate?.()
    // The transaction is closed so history stays consistent; the moved position stands.
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    tool.onPointerUp(at(40, 40, { hitId: 'a' }))
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
  })
})

describe('select tool dragging handles', () => {
  it('resizes via the se handle in one history step', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    tool.onPointerDown(at(100, 50, { handleId: 'se' }))
    tool.onPointerMove(at(150, 75, { handleId: 'se' }))
    tool.onPointerUp(at(150, 75, { handleId: 'se' }))
    const node = useDocumentStore.getState().doc.nodes.a!
    expect(node.width).toBe(150)
    expect(node.height).toBe(75)
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
  })

  it('rotates via a rotation zone', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    // Center is (50, 25). Start due east of center, end due south → +90°.
    tool.onPointerDown(at(150, 25, { handleId: 'rotate-se' }))
    tool.onPointerMove(at(50, 125, { handleId: 'rotate-se' }))
    tool.onPointerUp(at(50, 125, { handleId: 'rotate-se' }))
    expect(useDocumentStore.getState().doc.nodes.a!.rotation).toBeCloseTo(90, 6)
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
  })

  it('a handle press below the threshold changes nothing', () => {
    useSelectionStore.getState().select(['a'])
    const tool = makeSelectTool()
    tool.onPointerDown(at(100, 50, { handleId: 'se' }))
    tool.onPointerMove(at(102, 51, { handleId: 'se' }))
    tool.onPointerUp(at(102, 51, { handleId: 'se' }))
    expect(useDocumentStore.getState().doc.nodes.a!.width).toBe(100)
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
  })
})
