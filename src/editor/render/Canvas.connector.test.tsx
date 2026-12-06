import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type ConnectorNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

/**
 * Connectors drawn through the real canvas: pointer events on the svg, the
 * connector tool binding each end to the shape under the pointer, and the
 * rendered line following the shapes afterwards.
 */

function pointer(target: Element, type: string, x: number, y: number): void {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  fireEvent(target, event)
}

function mount(): SVGSVGElement {
  const view = render(<Canvas />)
  return view.container.querySelector('svg')!
}

const nodeEl = (id: string): Element => document.querySelector(`[data-layer="shapes"] [data-node-id="${id}"]`)!

function connectors(): ConnectorNode[] {
  return Object.values(useDocumentStore.getState().doc.nodes).filter(
    (n): n is ConnectorNode => n.type === 'connector',
  )
}

beforeEach(() => {
  const doc = emptyDoc()
  doc.nodes.a = createRect({ id: 'a', x: 100, y: 100, width: 100, height: 50 })
  doc.nodes.b = createRect({ id: 'b', x: 400, y: 100, width: 100, height: 50 })
  doc.childrenByParent[ROOT] = ['a', 'b']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({
    viewport: { tx: 0, ty: 0, zoom: 1 },
    activeTool: 'connector',
    draft: null,
    marquee: null,
  })
})

describe('connector tool through the canvas', () => {
  it('shows the four anchors of the shape under the pointer', () => {
    const svg = mount()
    pointer(nodeEl('a'), 'pointermove', 150, 120)
    const anchors = document.querySelectorAll('[data-connector-anchor]')
    expect(anchors).toHaveLength(4)
    expect(document.querySelector('[data-connector-anchor="right"]')).toHaveAttribute('cx', '200')
    pointer(svg, 'pointermove', 700, 700)
    expect(document.querySelectorAll('[data-connector-anchor]')).toHaveLength(0)
  })

  it('binds both ends to the shapes the drag started and ended on', () => {
    const svg = mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(svg, 'pointermove', 300, 125)
    pointer(nodeEl('b'), 'pointerup', 405, 125)

    const [connector] = connectors()
    expect(connector).toBeDefined()
    expect(connector!.from).toEqual({ nodeId: 'a', side: 'right', x: 200, y: 125 })
    expect(connector!.to).toEqual({ nodeId: 'b', side: 'left', x: 400, y: 125 })
    expect(useUIStore.getState().activeTool).toBe('select')
    expect(useSelectionStore.getState().selectedIds).toEqual([connector!.id])

    const line = nodeEl(connector!.id).querySelector('line')!
    expect(nodeEl(connector!.id)).toHaveAttribute('transform', 'translate(200 125)')
    expect(line).toHaveAttribute('x2', '200')
    expect(line).toHaveAttribute('y2', '0')
  })

  it('leaves an end floating when the drag ends on empty space', () => {
    const svg = mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(svg, 'pointermove', 300, 300)
    pointer(svg, 'pointerup', 300, 300)

    const [connector] = connectors()
    expect(connector!.from).toMatchObject({ nodeId: 'a', side: 'right' })
    expect(connector!.to).toEqual({ nodeId: null, side: null, x: 300, y: 300 })
  })

  it('creates nothing for a press without a drag', () => {
    const svg = mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(svg, 'pointerup', 195, 125)
    expect(connectors()).toHaveLength(0)
  })

  it('follows a bound shape when it moves, and disappears with it', () => {
    mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(nodeEl('b'), 'pointerup', 405, 125)
    const [connector] = connectors()

    act(() => {
      useDocumentStore.getState().mutate((draft) => {
        draft.nodes.b!.y = 300
      })
    })
    const moved = useDocumentStore.getState().doc.nodes[connector!.id] as ConnectorNode
    expect(moved.to).toMatchObject({ nodeId: 'b', side: 'left', x: 400, y: 325 })

    act(() => {
      useDocumentStore.getState().removeNodes(['a'])
    })
    expect(useDocumentStore.getState().doc.nodes[connector!.id]).toBeUndefined()
  })

  it('selects a connector but never moves it', () => {
    const svg = mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(nodeEl('b'), 'pointerup', 405, 125)
    const [connector] = connectors()
    const before = { ...connector! }

    // The connector tool already switched back to select and selected it.
    expect(useSelectionStore.getState().selectedIds).toEqual([connector!.id])
    pointer(nodeEl(connector!.id), 'pointerdown', 300, 125)
    pointer(svg, 'pointermove', 320, 300)
    pointer(svg, 'pointerup', 320, 300)

    const after = useDocumentStore.getState().doc.nodes[connector!.id] as ConnectorNode
    expect(after).toMatchObject({ x: before.x, y: before.y, from: before.from, to: before.to })
  })

  it('re-binds an end dragged with the select tool', () => {    const svg = mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(nodeEl('b'), 'pointerup', 405, 125)
    const [connector] = connectors()
    const id = connector!.id

    // The connector is selected after creation, so its end handles are on screen.
    const handle = document.querySelector('[data-connector-end="to"]')!
    expect(handle).not.toBeNull()
    pointer(handle, 'pointerdown', 400, 125)
    pointer(svg, 'pointermove', 250, 400)
    // Mid-drag the end floats under the pointer.
    expect((useDocumentStore.getState().doc.nodes[id] as ConnectorNode).to).toMatchObject({
      nodeId: null,
      x: 250,
      y: 400,
    })
    pointer(nodeEl('b'), 'pointerup', 450, 150)
    expect((useDocumentStore.getState().doc.nodes[id] as ConnectorNode).to).toEqual({
      nodeId: 'b',
      side: 'bottom',
      x: 450,
      y: 150,
    })
  })

  it('binds an end released while pointer capture retargets the event to the svg', () => {
    const svg = mount()
    const a = nodeEl('a')
    const b = nodeEl('b')
    // A real browser retargets every event after the press to the capturing
    // svg, so the event target says nothing about what is under the pointer.
    // The canvas has to ask the document what sits at the point instead.
    Object.defineProperty(document, 'elementsFromPoint', {
      configurable: true,
      value: (x: number): Element[] => (x < 300 ? [a] : x >= 400 ? [b] : []),
    })
    pointer(a, 'pointerdown', 195, 125)
    pointer(svg, 'pointermove', 300, 125)
    pointer(svg, 'pointerup', 405, 125)

    const [connector] = connectors()
    expect(connector!.from).toEqual({ nodeId: 'a', side: 'right', x: 200, y: 125 })
    expect(connector!.to).toEqual({ nodeId: 'b', side: 'left', x: 400, y: 125 })
  })

  it('shows only the two end handles for a selected connector, never a box', () => {
    mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(nodeEl('b'), 'pointerup', 405, 125)
    const [connector] = connectors()
    expect(useSelectionStore.getState().selectedIds).toEqual([connector!.id])
    expect(document.querySelectorAll('[data-selected]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-connector-end]')).toHaveLength(2)
  })

  it('draws a curved connector as a path that leaves and enters the shapes', () => {
    mount()
    pointer(nodeEl('a'), 'pointerdown', 195, 125)
    pointer(nodeEl('b'), 'pointerup', 405, 125)
    const [connector] = connectors()
    act(() => {
      useDocumentStore.getState().mutate((draft) => {
        const n = draft.nodes[connector!.id]
        if (n?.type === 'connector') n.curve = 'curved'
      })
    })
    const paths = nodeEl(connector!.id).querySelectorAll('path')
    expect(paths.length).toBeGreaterThan(0)
    // Both ends are bound, so the curve is pulled out of the right and left edges.
    expect(paths[0]!.getAttribute('d')).toBe('M 0 0 C 80 0 120 0 200 0')
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  // jsdom has no layout, so the canvas falls back to the event target unless a
  // test installs a stand-in for elementsFromPoint.
  delete (document as { elementsFromPoint?: unknown }).elementsFromPoint
})
