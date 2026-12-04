import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { registerTool, type Tool, type WorldEvent } from '@/editor/tools/toolRegistry'
import { makeSelectTool } from '@/editor/tools/selectTool'
import { Canvas } from './Canvas'

/** A tool that records what the canvas sends it. */
function recordingTool(cursor = 'crosshair'): Tool & { events: string[]; hooks: string[] } {
  const events: string[] = []
  const hooks: string[] = []
  const fmt = (name: string, e: WorldEvent): string =>
    `${name} hit=${e.hitId ?? '-'} world=${e.world.x},${e.world.y} screen=${e.screen.x},${e.screen.y} shift=${e.shift}`
  return {
    events,
    hooks,
    cursor,
    onPointerDown: (e) => void events.push(fmt('down', e)),
    onPointerMove: (e) => void events.push(fmt('move', e)),
    onPointerUp: (e) => void events.push(fmt('up', e)),
    onActivate: () => void hooks.push('activate'),
    onDeactivate: () => void hooks.push('deactivate'),
  }
}

/**
 * Registers a fresh recording tool for the kind and returns it. Call it before
 * mounting: the canvas picks up its tool when it first renders.
 */
function arm(kind: 'select' | 'rect' = 'select', cursor?: string) {
  const tool = recordingTool(cursor)
  registerTool(kind, () => tool)
  return tool
}

/**
 * jsdom has no PointerEvent, so the event is built as a MouseEvent of the
 * pointer type; React routes onPointerDown by event type, not by constructor.
 */
function pointer(target: Element, type: string, init: MouseEventInit = {}): void {
  const event = new MouseEvent(type, { bubbles: true, ...init })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  fireEvent(target, event)
}

/** Renders the canvas and returns its svg element. */
function mount(): SVGSVGElement {
  const view = render(<Canvas />)
  return view.container.querySelector('svg')!
}

beforeEach(() => {
  const doc = emptyDoc()
  doc.nodes.a = createRect({ id: 'a', x: 100, y: 200, width: 100, height: 50 })
  doc.childrenByParent[ROOT] = ['a']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({
    viewport: { tx: 0, ty: 0, zoom: 1 },
    activeTool: 'select',
    marquee: null,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  // The canvas is still mounted here, so the reset must flush inside act.
  act(() => {
    useUIStore.getState().setTool('select')
  })
})

describe('Canvas pointer dispatch', () => {
  it('sends pointerdown, move and up to the active tool', () => {
    const tool = arm()
    const svg = mount()
    pointer(svg, 'pointerdown')
    pointer(svg, 'pointermove')
    pointer(svg, 'pointerup')
    expect(tool.events.map((e) => e.split(' ')[0])).toEqual(['down', 'move', 'up'])
  })

  it('resolves the node under the pointer as hitId', () => {
    const tool = arm()
    mount()
    const shape = document.querySelector('[data-node-id="a"] rect')!
    pointer(shape, 'pointerdown')
    expect(tool.events[0]).toMatch(/^down hit=a /)
  })

  it('reports no hit for a press on empty canvas', () => {
    const tool = arm()
    const svg = mount()
    pointer(svg, 'pointerdown')
    expect(tool.events[0]).toMatch(/^down hit=- /)
  })

  it('converts the pointer position to world space using the viewport', () => {
    const tool = arm()
    const svg = mount()
    act(() => {
      useUIStore.getState().setViewport({ tx: 50, ty: -20, zoom: 2 })
    })
    // jsdom has no layout: place the svg so client coordinates can be converted.
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      x: 300,
      y: 100,
      left: 300,
      top: 100,
      right: 1300,
      bottom: 700,
      width: 1000,
      height: 600,
      toJSON: () => ({}),
    } as DOMRect)
    pointer(svg, 'pointerdown', { clientX: 400, clientY: 150 })
    // screen = (400 - 300, 150 - 100) = (100, 50); world = ((100 - 50) / 2, (50 + 20) / 2)
    expect(tool.events[0]).toBe('down hit=- world=25,35 screen=100,50 shift=false')
  })

  it('passes modifier keys through', () => {
    const tool = arm()
    const svg = mount()
    pointer(svg, 'pointerdown', { shiftKey: true })
    expect(tool.events[0]).toMatch(/ shift=true$/)
  })

  it('shows the cursor of the active tool', () => {
    arm('rect', 'crosshair')
    act(() => {
      useUIStore.getState().setTool('rect')
    })
    mount()
    expect(document.querySelector('svg.canvas-svg')).toHaveStyle({ cursor: 'crosshair' })
  })

  it('switches tools when the active tool changes and runs the lifecycle hooks', () => {
    const select = arm('select')
    const rect = arm('rect')
    const svg = mount()
    act(() => {
      useUIStore.getState().setTool('rect')
    })
    expect(rect.hooks).toEqual(['activate'])
    pointer(svg, 'pointerdown')
    expect(rect.events).toHaveLength(1)
    expect(select.events).toHaveLength(0)
    act(() => {
      useUIStore.getState().setTool('select')
    })
    expect(rect.hooks).toEqual(['activate', 'deactivate'])
  })

  it('lets the select tool select the shape that was pressed', () => {
    // The real select tool: a press on a shape must end up in the selection store.
    registerTool('select', makeSelectTool)
    mount()
    const shape = document.querySelector('[data-node-id="a"] rect')!
    pointer(shape, 'pointerdown')
    pointer(shape, 'pointerup')
    expect(useSelectionStore.getState().selectedIds).toEqual(['a'])
  })
})
