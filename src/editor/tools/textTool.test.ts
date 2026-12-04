import { beforeEach, describe, expect, it } from 'vitest'
import { ROOT, emptyDoc, type TextNode } from '@/editor/model/types'
import type { TextMeasurer } from '@/editor/model/text'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeTextTool } from './textTool'
import type { WorldEvent } from './toolRegistry'

const fake: TextMeasurer = (lines, style) => ({
  width: Math.max(0, ...lines.map((l) => l.length * 10)),
  height: lines.length * style.fontSize * style.lineHeight,
})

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
  useUIStore.setState({ activeTool: 'text', draft: null, marquee: null, editingTextId: null })
})

describe('makeTextTool', () => {
  it('a click creates auto-width text and opens the editor', () => {
    const tool = makeTextTool(fake)
    tool.onPointerDown(at(50, 60))
    tool.onPointerUp(at(50, 60))
    const doc = useDocumentStore.getState().doc
    const ids = doc.childrenByParent[ROOT]!
    expect(ids).toHaveLength(1)
    const node = doc.nodes[ids[0]!] as TextNode
    expect(node.type).toBe('text')
    expect(node.autoWidth).toBe(true)
    expect(node.x).toBe(50)
    expect(node.y).toBe(60)
    expect(useUIStore.getState().editingTextId).toBe(node.id)
    expect(useUIStore.getState().activeTool).toBe('select')
    expect(useSelectionStore.getState().selectedIds).toEqual([node.id])
  })

  it('a drag creates fixed-width text with the dragged width', () => {
    const tool = makeTextTool(fake)
    tool.onPointerDown(at(10, 20))
    tool.onPointerMove(at(210, 80))
    tool.onPointerUp(at(210, 80))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!] as TextNode
    expect(node.autoWidth).toBe(false)
    expect(node.width).toBe(200)
    expect(node.x).toBe(10)
    expect(node.y).toBe(20)
    expect(useUIStore.getState().editingTextId).toBe(node.id)
  })

  it('a tiny drag below the threshold is a click', () => {
    const tool = makeTextTool(fake)
    tool.onPointerDown(at(10, 20))
    tool.onPointerMove(at(12, 21))
    tool.onPointerUp(at(12, 21))
    const doc = useDocumentStore.getState().doc
    const node = doc.nodes[doc.childrenByParent[ROOT]![0]!] as TextNode
    expect(node.autoWidth).toBe(true)
  })

  it('creation is one history step', () => {
    const tool = makeTextTool(fake)
    tool.onPointerDown(at(0, 0))
    tool.onPointerUp(at(0, 0))
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
  })

  it('deactivating mid-drag creates nothing', () => {
    const tool = makeTextTool(fake)
    tool.onPointerDown(at(0, 0))
    tool.onPointerMove(at(100, 100))
    tool.onDeactivate?.()
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
    expect(useUIStore.getState().draft).toBeNull()
  })
})
