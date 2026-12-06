import { act, fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { ROOT } from '@/editor/model/types'
import { screenToWorld } from '@/editor/model/viewport'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

/**
 * The infinite canvas: the wheel zooms about the cursor, Space or the middle
 * button pans without leaving the active tool, and nothing clamps the pan.
 */

function mount(): SVGSVGElement {
  const view = render(<Canvas />)
  return view.container.querySelector('svg')!
}

function pointer(target: Element, type: string, x: number, y: number, button = 0): void {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  fireEvent(target, event)
}

function wheel(target: Element, deltaY: number, x: number, y: number): void {
  fireEvent(
    target,
    new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY, clientX: x, clientY: y }),
  )
}

beforeEach(() => {
  useUIStore.setState({
    viewport: { tx: 0, ty: 0, zoom: 1 },
    activeTool: 'select',
    draft: null,
    marquee: null,
    spaceHeld: false,
  })
})

describe('canvas viewport', () => {
  it('zooms in on a wheel up and out on a wheel down', () => {
    const svg = mount()
    wheel(svg, -100, 200, 100)
    expect(useUIStore.getState().viewport.zoom).toBeGreaterThan(1)
    const zoomedIn = useUIStore.getState().viewport.zoom
    wheel(svg, 100, 200, 100)
    expect(useUIStore.getState().viewport.zoom).toBeLessThan(zoomedIn)
  })

  it('keeps the world point under the cursor fixed while zooming', () => {
    const svg = mount()
    const cursor = { x: 240, y: 160 }
    const before = screenToWorld(cursor, useUIStore.getState().viewport)
    wheel(svg, -300, cursor.x, cursor.y)
    const after = screenToWorld(cursor, useUIStore.getState().viewport)
    expect(after.x).toBeCloseTo(before.x, 6)
    expect(after.y).toBeCloseTo(before.y, 6)
  })

  it('never scrolls the page: the wheel event is cancelled', () => {
    const svg = mount()
    const event = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: -100,
      clientX: 0,
      clientY: 0,
    })
    act(() => {
      svg.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
  })

  it('pans with the middle button without leaving the active tool', () => {
    const svg = mount()
    pointer(svg, 'pointerdown', 100, 100, 1)
    pointer(svg, 'pointermove', 140, 90)
    pointer(svg, 'pointerup', 140, 90)
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 40, ty: -10 })
    expect(useUIStore.getState().activeTool).toBe('select')
  })

  it('pans while Space is held, whatever tool is active', () => {
    useUIStore.setState({ activeTool: 'rect' })
    useUIStore.getState().setSpaceHeld(true)
    const svg = mount()
    pointer(svg, 'pointerdown', 100, 100)
    pointer(svg, 'pointermove', 60, 100)
    pointer(svg, 'pointerup', 60, 100)
    expect(useUIStore.getState().viewport).toMatchObject({ tx: -40, ty: 0 })
    // The press never reached the shape tool, so nothing was created.
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([])
    expect(useUIStore.getState().activeTool).toBe('rect')
  })

  it('does not pan without Space: the press goes to the tool', () => {
    const svg = mount()
    pointer(svg, 'pointerdown', 100, 100)
    pointer(svg, 'pointermove', 60, 100)
    pointer(svg, 'pointerup', 60, 100)
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 0, ty: 0 })
  })

  it('lets the pan go anywhere: no bounds, in either direction', () => {
    const svg = mount()
    for (let i = 0; i < 20; i += 1) {
      pointer(svg, 'pointerdown', 0, 0, 1)
      pointer(svg, 'pointermove', 500, 500, 1)
      pointer(svg, 'pointerup', 500, 500, 1)
    }
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 10000, ty: 10000 })
  })
})
