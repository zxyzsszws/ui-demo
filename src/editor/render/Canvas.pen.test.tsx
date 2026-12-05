import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyDoc } from '@/editor/model/types'
import { makePenTool } from '@/editor/tools/penTool'
import { registerTool, getTool } from '@/editor/tools/toolRegistry'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

/**
 * The pen writes a path through the real canvas, exactly as a user draws it:
 * pointer events on the svg, each converted to world space by the viewport.
 * The rendered <path> must then pass through the points that were clicked.
 */

beforeEach(() => {
  registerTool('pen', makePenTool)
  useDocumentStore.getState().loadDoc(emptyDoc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, activeTool: 'pen', pathEditingId: null })
})

afterEach(() => {
  // The canvas is still mounted here, so the reset must flush inside act.
  act(() => {
    useUIStore.getState().setTool('select')
  })
  vi.restoreAllMocks()
})

/** jsdom has no PointerEvent, so the event is built as a MouseEvent of the pointer type. */
function pointer(target: Element, type: string, x: number, y: number): void {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  act(() => {
    target.dispatchEvent(event)
  })
}

function penPath(): { d: string; transform: string } {
  const group = document.querySelector('[data-layer="shapes"] [data-node-id]')
  const path = group?.querySelector('path')
  if (!path) throw new Error('the pen drew no path')
  return {
    d: path.getAttribute('d') ?? '',
    transform: group!.getAttribute('transform') ?? '',
  }
}

/** Draws one corner anchor with clicks at the given screen positions. */
function click(target: Element, x: number, y: number): void {
  pointer(target, 'pointerdown', x, y)
  pointer(target, 'pointerup', x, y)
}

describe('pen drawn through the canvas', () => {
  it('renders the path through the points that were clicked', () => {
    const { container } = render(<Canvas />)
    const svg = container.querySelector('svg')!
    click(svg, 100, 100)
    click(svg, 150, 120)
    const { d, transform } = penPath()
    // The group is placed at the first anchor and the path data is relative to it.
    expect(transform).toBe('translate(100 100)')
    expect(d).toBe('M 0 0 L 50 20')
  })

  it('keeps the clicked points when the viewport is panned and zoomed', () => {
    const { container } = render(<Canvas />)
    const svg = container.querySelector('svg')!
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      x: 300,
      y: 100,
      left: 300,
      top: 100,
      width: 1000,
      height: 600,
      toJSON: () => ({}),
    } as DOMRect)
    act(() => {
      useUIStore.getState().setViewport({ tx: 50, ty: -20, zoom: 2 })
    })
    // screen (600, 300) → world ((600 - 300 - 50) / 2, (300 - 100 + 20) / 2) = (125, 110)
    click(svg, 600, 300)
    // screen (700, 340) → world ((700 - 300 - 50) / 2, (340 - 100 + 20) / 2) = (175, 130)
    click(svg, 700, 340)
    const { d, transform } = penPath()
    expect(transform).toBe('translate(125 110)')
    expect(d).toBe('M 0 0 L 50 20')
  })

  it('places a dragged handle relative to the anchor it belongs to', () => {
    const { container } = render(<Canvas />)
    const svg = container.querySelector('svg')!
    pointer(svg, 'pointerdown', 100, 100)
    pointer(svg, 'pointermove', 130, 100)
    pointer(svg, 'pointerup', 130, 100)
    click(svg, 200, 100)
    const { d, transform } = penPath()
    expect(transform).toBe('translate(100 100)')
    expect(d).toBe('M 0 0 C 30 0 100 0 100 0')
  })

  it('leaves the path on the canvas at the clicked points after the session is committed', () => {
    const { container } = render(<Canvas />)
    const svg = container.querySelector('svg')!
    click(svg, 100, 100)
    click(svg, 150, 120)
    act(() => {
      useUIStore.getState().setTool('select')
    })
    const { d, transform } = penPath()
    expect(transform).toBe('translate(100 100)')
    expect(d).toBe('M 0 0 L 50 20')
    expect(useUIStore.getState().activeTool).toBe('select')
  })

  it('draws a dashed preview from the last anchor to the cursor', () => {
    const { container } = render(<Canvas />)
    const svg = container.querySelector('svg')!
    click(svg, 100, 100)
    pointer(svg, 'pointermove', 180, 140)
    const preview = document.querySelector('[data-pen-preview]')!
    expect(preview).not.toBeNull()
    const line = preview.querySelector('line')!
    expect(line).toHaveAttribute('x1', '100')
    expect(line).toHaveAttribute('y1', '100')
    expect(line).toHaveAttribute('x2', '180')
    expect(line).toHaveAttribute('y2', '140')
    expect(line).toHaveAttribute('stroke-dasharray', '4 4')
  })

  it('removes the preview once the path is finished', () => {
    const { container } = render(<Canvas />)
    const svg = container.querySelector('svg')!
    click(svg, 100, 100)
    pointer(svg, 'pointermove', 180, 140)
    act(() => {
      getTool('pen')!.onKeyDown?.(new KeyboardEvent('keydown', { key: 'Enter' }))
    })
    expect(document.querySelector('[data-pen-preview]')).toBeNull()
  })
})
