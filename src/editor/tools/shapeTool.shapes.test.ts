import { beforeEach, describe, expect, it } from 'vitest'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeShapeTool } from './shapeTool'
import type { WorldEvent } from './toolRegistry'

const at = (x: number, y: number): WorldEvent => ({
  world: { x, y },
  screen: { x, y },
  shift: false,
  alt: false,
  meta: false,
  pointerId: 1,
  hitId: null,
})

beforeEach(() => {
  useDocumentStore.getState().loadDoc(emptyDoc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ activeTool: 'select', draft: null, marquee: null })
})

describe('makeShapeTool with the flowchart shapes', () => {
  it('creates a diamond of the dragged size and returns to the select tool', () => {
    const tool = makeShapeTool('diamond')
    tool.onPointerDown(at(10, 20))
    tool.onPointerMove(at(110, 80))
    tool.onPointerUp(at(110, 80))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!]!
    expect(node.type).toBe('diamond')
    expect({ x: node.x, y: node.y, width: node.width, height: node.height }).toEqual({
      x: 10,
      y: 20,
      width: 100,
      height: 60,
    })
    expect(useUIStore.getState().activeTool).toBe('select')
  })

  it('creates a default-size shape on a click', () => {
    const tool = makeShapeTool('cylinder')
    tool.onPointerDown(at(30, 40))
    tool.onPointerUp(at(30, 40))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!]!
    expect(node.type).toBe('cylinder')
    expect(node.width).toBe(100)
    expect(node.height).toBe(100)
  })

  it('previews the shape kind while dragging', () => {
    const tool = makeShapeTool('cylinder')
    tool.onPointerDown(at(0, 0))
    tool.onPointerMove(at(40, 30))
    expect(useUIStore.getState().draft).toEqual({
      kind: 'cylinder',
      rect: { x: 0, y: 0, width: 40, height: 30 },
    })
    tool.onPointerUp(at(40, 30))
    expect(useUIStore.getState().draft).toBeNull()
  })
})
