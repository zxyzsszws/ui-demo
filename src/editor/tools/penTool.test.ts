import { beforeEach, describe, expect, it } from 'vitest'
import { ROOT, emptyDoc, type PathNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makePenTool } from './penTool'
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

const pathNode = () => {
  const doc = useDocumentStore.getState().doc
  const id = doc.childrenByParent[ROOT]![0]!
  return doc.nodes[id] as PathNode
}

/** Where the canvas draws each anchor: the node origin plus its local point. */
const drawn = (node: PathNode): number[][] =>
  node.points.map((p) => [node.x + p.x, node.y + p.y])

beforeEach(() => {
  useDocumentStore.getState().loadDoc(emptyDoc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ activeTool: 'pen', draft: null, marquee: null, pathEditingId: null, penPreview: null })
})

describe('makePenTool', () => {
  it('clicks add corner points to one path', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(0, 0))
    tool.onPointerUp(at(0, 0))
    tool.onPointerDown(at(50, 0))
    tool.onPointerUp(at(50, 0))
    tool.onPointerDown(at(50, 50))
    tool.onPointerUp(at(50, 50))
    const node = pathNode()
    expect(node.points).toHaveLength(3)
    expect(node.points[0]).toMatchObject({ x: 0, y: 0, handleIn: null, handleOut: null })
    expect(node.closed).toBe(false)
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toHaveLength(1)
  })

  it('a press-drag pulls symmetric handles', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(50, 50))
    tool.onPointerMove(at(80, 50))
    tool.onPointerUp(at(80, 50))
    const p = pathNode().points[0]!
    expect(p.handleOut).toEqual({ x: 30, y: 0 })
    expect(p.handleIn).toEqual({ x: -30, y: 0 })
  })

  it('clicking the first point closes the path', () => {
    const tool = makePenTool()
    for (const [x, y] of [[0, 0], [50, 0], [50, 50]] as const) {
      tool.onPointerDown(at(x, y))
      tool.onPointerUp(at(x, y))
    }
    // Click near the first point (within the close radius).
    tool.onPointerDown(at(2, 1, { hitId: pathNode().id }))
    tool.onPointerUp(at(2, 1, { hitId: pathNode().id }))
    const node = pathNode()
    expect(node.closed).toBe(true)
    expect(node.points).toHaveLength(3)
  })

  it('a closed path cannot be closed twice', () => {
    const tool = makePenTool()
    for (const [x, y] of [[0, 0], [50, 0], [50, 50]] as const) {
      tool.onPointerDown(at(x, y))
      tool.onPointerUp(at(x, y))
    }
    tool.onPointerDown(at(0, 0, { hitId: pathNode().id }))
    tool.onPointerUp(at(0, 0, { hitId: pathNode().id }))
    // After closing, a click starts a NEW path rather than re-closing.
    tool.onPointerDown(at(200, 200))
    tool.onPointerUp(at(200, 200))
    const doc = useDocumentStore.getState().doc
    expect(doc.childrenByParent[ROOT]).toHaveLength(2)
    expect((doc.nodes[doc.childrenByParent[ROOT]![0]!] as PathNode).closed).toBe(true)
  })

  it('Enter finishes the path and selects it', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(0, 0))
    tool.onPointerUp(at(0, 0))
    tool.onPointerDown(at(50, 0))
    tool.onPointerUp(at(50, 0))
    const consumed = tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(consumed).toBe(true)
    expect(useSelectionStore.getState().selectedIds).toEqual([pathNode().id])
  })

  it('Escape finishes without closing', () => {
    const tool = makePenTool()
    // Two points so the path survives finishing (a single point is discarded).
    tool.onPointerDown(at(0, 0))
    tool.onPointerUp(at(0, 0))
    tool.onPointerDown(at(50, 0))
    tool.onPointerUp(at(50, 0))
    tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(pathNode().closed).toBe(false)
    expect(useUIStore.getState().penPreview).toBeNull()
  })

  it('Backspace removes the last point', () => {
    const tool = makePenTool()
    for (const [x, y] of [[0, 0], [50, 0], [50, 50]] as const) {
      tool.onPointerDown(at(x, y))
      tool.onPointerUp(at(x, y))
    }
    tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Backspace' }))
    expect(pathNode().points).toHaveLength(2)
  })

  it('Backspace on the last point removes the whole path', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(0, 0))
    tool.onPointerUp(at(0, 0))
    tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Backspace' }))
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
  })

  it('the whole pen session is one history step', () => {
    const tool = makePenTool()
    for (const [x, y] of [[0, 0], [50, 0], [50, 50]] as const) {
      tool.onPointerDown(at(x, y))
      tool.onPointerUp(at(x, y))
    }
    tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
  })

  it('places the anchors exactly where the pointer clicked', () => {
    const tool = makePenTool()
    for (const [x, y] of [[100, 100], [150, 120]] as const) {
      tool.onPointerDown(at(x, y))
      tool.onPointerUp(at(x, y))
    }
    expect(drawn(pathNode())).toEqual([[100, 100], [150, 120]])
  })

  it('keeps the node box on the bounding box of its anchors', () => {
    const tool = makePenTool()
    for (const [x, y] of [[100, 100], [150, 120]] as const) {
      tool.onPointerDown(at(x, y))
      tool.onPointerUp(at(x, y))
    }
    const node = pathNode()
    expect({ x: node.x, y: node.y, width: node.width, height: node.height }).toEqual({
      x: 100,
      y: 100,
      width: 50,
      height: 20,
    })
  })

  it('pulls a handle from the anchor it belongs to', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(100, 100))
    tool.onPointerMove(at(130, 100))
    tool.onPointerUp(at(130, 100))
    const node = pathNode()
    const p = node.points[0]!
    expect(p.handleOut).toEqual({ x: 30, y: 0 })
    expect(p.handleIn).toEqual({ x: -30, y: 0 })
  })

  it('deactivating mid-session keeps the drawn points as one step', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(0, 0))
    tool.onPointerUp(at(0, 0))
    tool.onPointerDown(at(50, 0))
    tool.onPointerUp(at(50, 0))
    tool.onDeactivate?.()
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    expect(pathNode().points).toHaveLength(2)
  })

  it('previews the next segment from the last anchor to the cursor', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(10, 10))
    tool.onPointerUp(at(10, 10))
    tool.onPointerMove(at(80, 40))
    expect(useUIStore.getState().penPreview).toEqual({
      from: { x: 10, y: 10 },
      to: { x: 80, y: 40 },
    })
  })

  it('clears the preview when the path finishes', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(10, 10))
    tool.onPointerUp(at(10, 10))
    tool.onPointerMove(at(80, 40))
    tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(useUIStore.getState().penPreview).toBeNull()
  })

  it('shows no preview before the first anchor is placed', () => {
    const tool = makePenTool()
    tool.onPointerMove(at(80, 40))
    expect(useUIStore.getState().penPreview).toBeNull()
  })

  it('does not preview while dragging a handle', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(10, 10))
    tool.onPointerMove(at(60, 10))
    expect(useUIStore.getState().penPreview).toBeNull()
  })

  it('stays on the pen after finishing, so another path can be drawn at once', () => {
    const tool = makePenTool()
    tool.onPointerDown(at(0, 0))
    tool.onPointerUp(at(0, 0))
    tool.onPointerDown(at(50, 0))
    tool.onPointerUp(at(50, 0))
    tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(useUIStore.getState().activeTool).toBe('pen')
    // A fresh click starts a second path.
    tool.onPointerDown(at(100, 100))
    tool.onPointerUp(at(100, 100))
    tool.onPointerDown(at(150, 100))
    tool.onPointerUp(at(150, 100))
    tool.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toHaveLength(2)
  })
})
