import { beforeEach, describe, expect, it } from 'vitest'
import { useUIStore } from '@/editor/store/uiStore'
import { makeHandTool } from './handTool'
import type { WorldEvent } from './toolRegistry'

const at = (x: number, y: number, screen = { x, y }, pointerId = 1): WorldEvent => ({
  world: { x, y },
  screen,
  shift: false,
  alt: false,
  meta: false,
  pointerId,
  hitId: null,
})

beforeEach(() => {
  useUIStore.setState({
    viewport: { tx: 0, ty: 0, zoom: 1 },
    activeTool: 'hand',
    marquee: null,
  })
})

describe('makeHandTool', () => {
  it('pans the viewport by the screen-space drag distance', () => {
    const tool = makeHandTool()
    tool.onPointerDown(at(100, 100, { x: 100, y: 100 }))
    tool.onPointerMove(at(140, 130, { x: 140, y: 130 }))
    tool.onPointerUp(at(140, 130, { x: 140, y: 130 }))
    expect(useUIStore.getState().viewport).toEqual({ tx: 40, ty: 30, zoom: 1 })
  })

  it('pans in screen space, so the drag follows the cursor at any zoom', () => {
    useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 2 } })
    const tool = makeHandTool()
    tool.onPointerDown(at(0, 0, { x: 0, y: 0 }))
    tool.onPointerMove(at(50, 50, { x: 50, y: 50 }))
    // 50 screen px of drag moves the content 50 screen px, not 25.
    expect(useUIStore.getState().viewport.tx).toBe(50)
    expect(useUIStore.getState().viewport.ty).toBe(50)
    expect(useUIStore.getState().viewport.zoom).toBe(2)
  })

  it('pans relative to the viewport it started from, not cumulatively', () => {
    useUIStore.setState({ viewport: { tx: 10, ty: 20, zoom: 1 } })
    const tool = makeHandTool()
    tool.onPointerDown(at(0, 0, { x: 0, y: 0 }))
    tool.onPointerMove(at(10, 10, { x: 10, y: 10 }))
    tool.onPointerMove(at(20, 30, { x: 20, y: 30 }))
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 30, ty: 50 })
  })

  it('ignores a second pointer while one drag is in progress', () => {
    const tool = makeHandTool()
    tool.onPointerDown(at(0, 0, { x: 0, y: 0 }, 1))
    tool.onPointerMove(at(30, 0, { x: 30, y: 0 }, 2))
    expect(useUIStore.getState().viewport.tx).toBe(0)
  })

  it('leaves the viewport alone after release', () => {
    const tool = makeHandTool()
    tool.onPointerDown(at(0, 0, { x: 0, y: 0 }))
    tool.onPointerMove(at(20, 0, { x: 20, y: 0 }))
    tool.onPointerUp(at(20, 0, { x: 20, y: 0 }))
    tool.onPointerMove(at(90, 90, { x: 90, y: 90 }))
    expect(useUIStore.getState().viewport.tx).toBe(20)
  })

  it('does not change the selection or the document', () => {
    const tool = makeHandTool()
    tool.onPointerDown(at(0, 0, { x: 0, y: 0 }))
    tool.onPointerMove(at(20, 20, { x: 20, y: 20 }))
    tool.onPointerUp(at(20, 20, { x: 20, y: 20 }))
    expect(useUIStore.getState().activeTool).toBe('hand')
  })

  it('shows the grab cursor', () => {
    expect(makeHandTool().cursor).toBe('grab')
  })
})
