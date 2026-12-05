import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type ConnectorNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeConnectorTool } from './connectorTool'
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

const connector = (): ConnectorNode | undefined => {
  const doc = useDocumentStore.getState().doc
  return Object.values(doc.nodes).find((n) => n.type === 'connector') as ConnectorNode | undefined
}

beforeEach(() => {
  const doc = emptyDoc()
  doc.nodes.a = createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 })
  doc.nodes.b = createRect({ id: 'b', x: 300, y: 100, width: 100, height: 50 })
  doc.childrenByParent[ROOT] = ['a', 'b']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ activeTool: 'connector', viewport: { tx: 0, ty: 0, zoom: 1 } })
})

describe('makeConnectorTool', () => {
  it('drags from one shape to another and binds the facing sides', () => {
    const tool = makeConnectorTool()
    // Press on a's right edge, release on b's left edge.
    tool.onPointerDown(at(100, 25, { hitId: 'a' }))
    tool.onPointerMove(at(200, 75))
    tool.onPointerUp(at(300, 125, { hitId: 'b' }))

    const c = connector()
    expect(c).toBeDefined()
    expect(c!.from).toEqual({ nodeId: 'a', side: 'right' })
    expect(c!.to).toEqual({ nodeId: 'b', side: 'left' })
  })

  it('binds the side nearest the press and the release points', () => {
    const tool = makeConnectorTool()
    // Press near a's top edge, release near b's bottom edge.
    tool.onPointerDown(at(50, 2, { hitId: 'a' }))
    tool.onPointerUp(at(350, 148, { hitId: 'b' }))
    const c = connector()!
    expect(c.from).toEqual({ nodeId: 'a', side: 'top' })
    expect(c.to).toEqual({ nodeId: 'b', side: 'bottom' })
  })

  it('leaves the end free when released on empty canvas', () => {
    const tool = makeConnectorTool()
    tool.onPointerDown(at(100, 25, { hitId: 'a' }))
    tool.onPointerUp(at(500, 500, { hitId: null }))
    const c = connector()!
    expect(c.from).toEqual({ nodeId: 'a', side: 'right' })
    expect(c.to).toEqual({ point: { x: 500, y: 500 } })
  })

  it('creates nothing when the drag does not start on a shape', () => {
    const tool = makeConnectorTool()
    tool.onPointerDown(at(500, 500, { hitId: null }))
    tool.onPointerUp(at(600, 600, { hitId: 'b' }))
    expect(connector()).toBeUndefined()
  })

  it('creates nothing when pressed and released on the same shape', () => {
    const tool = makeConnectorTool()
    tool.onPointerDown(at(100, 25, { hitId: 'a' }))
    tool.onPointerUp(at(0, 25, { hitId: 'a' }))
    expect(connector()).toBeUndefined()
  })

  it('selects the new connector and returns to the select tool', () => {
    const tool = makeConnectorTool()
    tool.onPointerDown(at(100, 25, { hitId: 'a' }))
    tool.onPointerUp(at(300, 125, { hitId: 'b' }))
    expect(useSelectionStore.getState().selectedIds).toEqual([connector()!.id])
    expect(useUIStore.getState().activeTool).toBe('select')
  })

  it('is one history step', () => {
    const tool = makeConnectorTool()
    tool.onPointerDown(at(100, 25, { hitId: 'a' }))
    tool.onPointerUp(at(300, 125, { hitId: 'b' }))
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(connector()).toBeUndefined()
  })
})
