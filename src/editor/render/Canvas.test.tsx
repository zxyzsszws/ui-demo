import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createEllipse,
  createGroup,
  createLine,
  createPath,
  createRect,
  createText,
} from '@/editor/model/factory'
import { screenToWorld } from '@/editor/model/viewport'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { ROOT, emptyDoc, type NodeId, type SceneNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

const leafRenders = vi.hoisted(() => ({ count: 0 }))

// Wrap the real leaf component in a render counter. The wrapper renders the
// memoised original as an element, so the count is how many leaves React
// actually rendered past their memo boundary's parent.
vi.mock('./ShapeNode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ShapeNode')>()
  const { memo } = await import('react')
  type LeafProps = { node: Parameters<typeof actual.ShapeNode>[0]['node'] }
  const CountedShape = memo(function CountedShape(props: LeafProps) {
    leafRenders.count += 1
    return <actual.ShapeNode {...props} />
  })
  // GroupNodeView and NodeView call ShapeNode, so replacing it counts every
  // ordinary leaf render while leaving groups and connectors out of the count.
  return { ...actual, ShapeNode: CountedShape }
})

/** Loads a document built from `nodes`; parent ids are derived from the children lists. */
function seedDoc(nodes: SceneNode[], childrenByParent?: Record<string, NodeId[]>) {
  const doc = emptyDoc()
  for (const n of nodes) doc.nodes[n.id] = n
  doc.childrenByParent = childrenByParent ?? { [ROOT]: nodes.map((n) => n.id) }
  // A real document always has parent pointers consistent with the children lists.
  for (const [parent, kids] of Object.entries(doc.childrenByParent)) {
    for (const id of kids) {
      const node = doc.nodes[id]
      if (node) doc.nodes[id] = { ...node, parentId: parent === ROOT ? null : parent }
    }
  }
  useDocumentStore.getState().loadDoc(doc)
}

function nodeEl(id: string): Element {
  const el = document.querySelector(`[data-node-id="${id}"]`)
  if (!el) throw new Error(`node ${id} was not rendered`)
  return el
}

beforeEach(() => {
  seedDoc([])
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 } })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Canvas', () => {
  it('renders rect, ellipse and text nodes from the document', () => {
    seedDoc([
      createRect({ id: 'r', x: 0, y: 0, width: 10, height: 10 }),
      createEllipse({ id: 'e', x: 20, y: 0, width: 10, height: 10 }),
      createText({ id: 't', x: 0, y: 40, text: 'Hi' }),
    ])
    render(<Canvas />)
    expect(document.querySelectorAll('[data-node-id]')).toHaveLength(3)
    expect(document.querySelector('text')).toHaveTextContent('Hi')
    expect(nodeEl('r').querySelector('rect')).toHaveAttribute('width', '10')
    expect(nodeEl('e').querySelector('ellipse')).toHaveAttribute('rx', '5')
  })

  it('does not render hidden nodes', () => {
    seedDoc([
      createRect({ id: 'hidden', x: 0, y: 0, visible: false }),
      createRect({ id: 'shown', x: 0, y: 0 }),
    ])
    render(<Canvas />)
    expect(document.querySelectorAll('[data-node-id]')).toHaveLength(1)
    expect(nodeEl('shown')).toBeInTheDocument()
  })

  it('hides the children of a hidden group', () => {
    seedDoc(
      [createGroup({ id: 'g', x: 0, y: 0 }), createRect({ id: 'a', x: 0, y: 0 })],
      { [ROOT]: ['g'], g: ['a'] },
    )
    useDocumentStore.getState().mutate((d) => {
      d.nodes.g!.visible = false
    })
    render(<Canvas />)
    expect(document.querySelectorAll('[data-node-id]')).toHaveLength(0)
  })

  it('applies the viewport transform to the shapes group', () => {
    useUIStore.setState({ viewport: { tx: 100, ty: 50, zoom: 2 } })
    render(<Canvas />)
    expect(document.querySelector('[data-layer="shapes"]')!.parentElement).toHaveAttribute(
      'transform',
      'translate(100,50) scale(2)',
    )
  })

  it('is an application region named 画布', () => {
    const { container } = render(<Canvas />)
    const svg = container.querySelector('svg')!
    expect(svg).toHaveAttribute('role', 'application')
    expect(svg).toHaveAttribute('aria-label', '画布')
  })

  it('renders an overlay layer above the shapes that ignores pointer events', () => {
    render(<Canvas />)
    const shapes = document.querySelector('[data-layer="shapes"]')!
    const overlay = document.querySelector('[data-layer="overlay"]')!
    expect(overlay).toHaveAttribute('pointer-events', 'none')
    expect(overlay.parentElement).toBe(shapes.parentElement)
    expect(overlay.previousElementSibling).toBe(shapes)
  })

  it('positions each node with its own transform', () => {
    seedDoc([createRect({ id: 'r', x: 100, y: 200, width: 100, height: 50 })])
    render(<Canvas />)
    expect(nodeEl('r')).toHaveAttribute('transform', 'translate(100 200)')
  })

  it('rotates a node around the center of its own box', () => {
    seedDoc([createRect({ id: 'r', x: 100, y: 200, width: 100, height: 50, rotation: 45 })])
    render(<Canvas />)
    expect(nodeEl('r')).toHaveAttribute('transform', 'translate(100 200) rotate(45 50 25)')
  })

  it('renders a line from its local points', () => {
    seedDoc([
      createLine({ id: 'l', x: 10, y: 20, width: 30, height: 40, points: [0, 0, 30, 40] }),
    ])
    render(<Canvas />)
    const line = nodeEl('l').querySelector('line')!
    expect(line).toHaveAttribute('x1', '0')
    expect(line).toHaveAttribute('y1', '0')
    expect(line).toHaveAttribute('x2', '30')
    expect(line).toHaveAttribute('y2', '40')
  })

  it('renders a path with the d attribute built from its points', () => {
    seedDoc([
      createPath({
        id: 'p',
        x: 0,
        y: 0,
        points: [
          { x: 0, y: 0, handleIn: null, handleOut: { x: 10, y: 0 } },
          { x: 50, y: 50, handleIn: null, handleOut: null },
        ],
        closed: true,
      }),
    ])
    render(<Canvas />)
    expect(nodeEl('p').querySelector('path')).toHaveAttribute(
      'd',
      'M 0 0 C 10 0 50 50 50 50 Z',
    )
  })

  it('renders multi-line text as one tspan per line', () => {
    seedDoc([createText({ id: 't', x: 0, y: 0, text: 'A\nB' })])
    render(<Canvas />)
    const tspans = nodeEl('t').querySelectorAll('tspan')
    expect(tspans).toHaveLength(2)
    expect(tspans[0]).toHaveTextContent('A')
    expect(tspans[1]).toHaveTextContent('B')
  })

  it('carries fill, stroke and opacity on the node so every part inherits them', () => {
    seedDoc([
      createRect({
        id: 'r',
        x: 0,
        y: 0,
        fill: { type: 'solid', color: '#00FF00', opacity: 0.5 },
        stroke: {
          color: '#FF0000',
          width: 3,
          opacity: 0.25,
          dash: [4, 2],
          cap: 'round',
          join: 'bevel',
        },
        opacity: 0.8,
      }),
    ])
    render(<Canvas />)
    const el = nodeEl('r')
    expect(el).toHaveAttribute('fill', '#00FF00')
    expect(el).toHaveAttribute('fill-opacity', '0.5')
    expect(el).toHaveAttribute('stroke', '#FF0000')
    expect(el).toHaveAttribute('stroke-width', '3')
    expect(el).toHaveAttribute('stroke-opacity', '0.25')
    expect(el).toHaveAttribute('stroke-dasharray', '4 2')
    expect(el).toHaveAttribute('stroke-linecap', 'round')
    expect(el).toHaveAttribute('stroke-linejoin', 'bevel')
    expect(el).toHaveAttribute('opacity', '0.8')
  })

  it('omits paint attributes that carry no effect', () => {
    seedDoc([createRect({ id: 'r', x: 0, y: 0 })])
    render(<Canvas />)
    const el = nodeEl('r')
    expect(el).toHaveAttribute('fill', '#4C8DFF')
    expect(el).not.toHaveAttribute('fill-opacity')
    expect(el).not.toHaveAttribute('stroke')
    expect(el).not.toHaveAttribute('opacity')
  })

  it('keeps unfilled shapes clickable', () => {
    seedDoc([createRect({ id: 'r', x: 0, y: 0, fill: null })])
    render(<Canvas />)
    const el = nodeEl('r')
    expect(el).toHaveAttribute('fill', 'none')
    expect(el).toHaveAttribute('pointer-events', 'all')
  })

  it('renders groups as plain g elements in children order', () => {
    seedDoc(
      [
        createGroup({ id: 'g', x: 0, y: 0 }),
        createRect({ id: 'a', x: 0, y: 0 }),
        createRect({ id: 'b', x: 0, y: 0 }),
        createRect({ id: 'c', x: 0, y: 0 }),
      ],
      { [ROOT]: ['g', 'c'], g: ['a', 'b'] },
    )
    render(<Canvas />)
    const topLevel = document.querySelector('[data-layer="shapes"]')!.children
    expect(topLevel).toHaveLength(2)
    // Groups carry no data-node-id, so a click always resolves to the leaf shape under it.
    expect(topLevel[0]).not.toHaveAttribute('data-node-id')
    expect(topLevel[0]!.querySelectorAll('[data-node-id]')).toHaveLength(2)
    expect(topLevel[0]!.querySelector('[data-node-id="a"]')!.nextElementSibling).toHaveAttribute(
      'data-node-id',
      'b',
    )
    expect(topLevel[1]).toHaveAttribute('data-node-id', 'c')
  })

  it('culls off-screen nodes once the document is large', () => {
    // Only the canvas host reports a size; the viewport is 800×600 with a 200px margin.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    } as DOMRect)
    const nodes = Array.from({ length: 1002 }, (_, i) =>
      createRect({
        id: `n${i}`,
        x: i < 2 ? i * 50 : 100000 + i * 50,
        y: 0,
        width: 20,
        height: 20,
      }),
    )
    seedDoc(nodes)
    render(<Canvas />)
    expect(document.querySelectorAll('[data-node-id]')).toHaveLength(2)
    expect(nodeEl('n0')).toBeInTheDocument()
    expect(nodeEl('n1')).toBeInTheDocument()
  })

  it('keeps a group on screen together with only its visible children', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    } as DOMRect)
    const nodes = [
      createGroup({ id: 'g', x: 0, y: 0 }),
      createRect({ id: 'in', x: 0, y: 0, parentId: 'g' }),
      createRect({ id: 'out', x: 100000, y: 0, parentId: 'g' }),
      ...Array.from({ length: 1000 }, (_, i) => createRect({ id: `f${i}`, x: 200000 + i * 50, y: 0 })),
    ]
    seedDoc(nodes, {
      [ROOT]: ['g', ...nodes.slice(3).map((n) => n.id)],
      g: ['in', 'out'],
    })
    render(<Canvas />)
    const group = document.querySelector('[data-layer="shapes"] > g')
    expect(group).not.toBeNull()
    expect(group!.querySelectorAll('[data-node-id]')).toHaveLength(1)
    expect(group!.querySelector('[data-node-id]')).toHaveAttribute('data-node-id', 'in')
  })

  it('re-renders only the shapes whose node changed', () => {
    seedDoc([
      createRect({ id: 'a', x: 0, y: 0 }),
      createRect({ id: 'b', x: 0, y: 0 }),
    ])
    const afterMount = leafRenders.count
    render(<Canvas />)
    expect(leafRenders.count).toBe(afterMount + 2)
    // The store is updated outside React's event system, so wrap it to flush the re-render.
    act(() => {
      useDocumentStore.getState().mutate((d) => {
        d.nodes.a!.x = 500
      })
    })
    expect(nodeEl('a')).toHaveAttribute('transform', 'translate(500 0)')
    // A leaf's only prop is its node object. Immer keeps that object for every
    // untouched node, so editing one shape must render that leaf and no other.
    expect(leafRenders.count).toBe(afterMount + 3)
  })
})

describe('Canvas wheel zoom', () => {
  /** jsdom has no layout, so the svg is given a rect for client→screen maths. */
  function mountSized(): SVGSVGElement {
    const view = render(<Canvas />)
    const svg = view.container.querySelector('svg')!
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    } as DOMRect)
    return svg
  }

  it('zooms in on a wheel-up and out on a wheel-down', () => {
    const svg = mountSized()
    fireEvent.wheel(svg, { deltaY: -120, clientX: 400, clientY: 300 })
    expect(useUIStore.getState().viewport.zoom).toBeGreaterThan(1)
    const zoomedIn = useUIStore.getState().viewport.zoom
    fireEvent.wheel(svg, { deltaY: 240, clientX: 400, clientY: 300 })
    expect(useUIStore.getState().viewport.zoom).toBeLessThan(zoomedIn)
  })

  it('keeps the point under the cursor fixed while zooming', () => {
    const svg = mountSized()
    const before = useUIStore.getState().viewport
    const cursor = { x: 300, y: 200 }
    fireEvent.wheel(svg, { deltaY: -200, clientX: cursor.x, clientY: cursor.y })
    const after = useUIStore.getState().viewport
    expect(screenToWorld(cursor, after).x).toBeCloseTo(screenToWorld(cursor, before).x, 5)
    expect(screenToWorld(cursor, after).y).toBeCloseTo(screenToWorld(cursor, before).y, 5)
  })

  it('prevents the page from scrolling behind the canvas', () => {
    const svg = mountSized()
    const event = new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true })
    svg.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('does not zoom on a horizontal-only trackpad swipe', () => {
    const svg = mountSized()
    fireEvent.wheel(svg, { deltaX: 120, deltaY: 0 })
    expect(useUIStore.getState().viewport).toEqual({ tx: 0, ty: 0, zoom: 1 })
  })
})

describe('Canvas hand tool', () => {
  function mountSized(): SVGSVGElement {
    const view = render(<Canvas />)
    const svg = view.container.querySelector('svg')!
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    } as DOMRect)
    return svg
  }

  function pointer(target: Element, type: string, init: MouseEventInit = {}): void {
    const event = new MouseEvent(type, { bubbles: true, ...init })
    Object.defineProperty(event, 'pointerId', { value: 1 })
    fireEvent(target, event)
  }

  it('pans the canvas when the hand tool is active', () => {
    act(() => {
      useUIStore.getState().setTool('hand')
    })
    const svg = mountSized()
    pointer(svg, 'pointerdown', { clientX: 100, clientY: 100 })
    pointer(svg, 'pointermove', { clientX: 160, clientY: 130 })
    pointer(svg, 'pointerup', { clientX: 160, clientY: 130 })
    expect(useUIStore.getState().viewport).toEqual({ tx: 60, ty: 30, zoom: 1 })
  })

  it('pans the canvas while the space key has switched to the hand tool', () => {
    // useKeyboard turns a held Space into the hand tool; the canvas must have
    // a tool registered for it or the drag would silently do nothing.
    act(() => {
      useUIStore.getState().setTool('hand')
    })
    const svg = mountSized()
    expect(document.querySelector('svg.canvas-svg')).toHaveStyle({ cursor: 'grab' })
    pointer(svg, 'pointerdown', { clientX: 0, clientY: 0 })
    pointer(svg, 'pointermove', { clientX: 25, clientY: 10 })
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 25, ty: 10 })
  })

  it('pans with a middle-button drag without switching tools or selecting', () => {
    seedDoc([createRect({ id: 'a', x: 0, y: 0, width: 100, height: 100 })])
    const svg = mountSized()
    act(() => {
      useUIStore.getState().setTool('select')
    })
    pointer(svg, 'pointerdown', { clientX: 10, clientY: 10, button: 1 })
    pointer(svg, 'pointermove', { clientX: 60, clientY: 40, button: 1 })
    pointer(svg, 'pointerup', { clientX: 60, clientY: 40, button: 1 })
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 50, ty: 30 })
    expect(useUIStore.getState().activeTool).toBe('select')
    expect(useSelectionStore.getState().selectedIds).toEqual([])
  })

  it('leaves a left-button press to the active tool', () => {
    seedDoc([createRect({ id: 'a', x: 0, y: 0, width: 100, height: 100 })])
    mountSized()
    const shape = document.querySelector('[data-node-id="a"] rect')!
    pointer(shape, 'pointerdown', { clientX: 10, clientY: 10 })
    pointer(shape, 'pointerup', { clientX: 10, clientY: 10 })
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
    expect(useUIStore.getState().viewport).toEqual({ tx: 0, ty: 0, zoom: 1 })
  })
})
