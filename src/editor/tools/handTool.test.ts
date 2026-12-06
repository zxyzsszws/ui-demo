import { describe, expect, it, beforeEach } from 'vitest'
import { useUIStore } from '@/editor/store/uiStore'
import { makeHandTool } from './handTool'
import type { WorldEvent } from './toolRegistry'

const event = (x: number, y: number, pointerId = 1): WorldEvent => ({
  world: { x, y },
  screen: { x, y },
  shift: false,
  alt: false,
  meta: false,
  pointerId,
  hitId: null,
})

beforeEach(() => {
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 } })
})

describe('hand tool', () => {
  it('moves the viewport by the pointer travel in screen pixels', () => {
    const tool = makeHandTool()
    tool.onPointerDown(event(100, 100))
    tool.onPointerMove(event(130, 80))
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 30, ty: -20, zoom: 1 })
  })

  it('accumulates across several moves', () => {
    const tool = makeHandTool()
    tool.onPointerDown(event(0, 0))
    tool.onPointerMove(event(10, 0))
    tool.onPointerMove(event(25, 5))
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 25, ty: 5 })
  })

  it('keeps the zoom, so the content follows the cursor at any scale', () => {
    useUIStore.setState({ viewport: { tx: 10, ty: 10, zoom: 4 } })
    const tool = makeHandTool()
    tool.onPointerDown(event(0, 0))
    tool.onPointerMove(event(40, 0))
    expect(useUIStore.getState().viewport).toEqual({ tx: 50, ty: 10, zoom: 4 })
  })

  it('ignores moves before a press and after the release', () => {
    const tool = makeHandTool()
    tool.onPointerMove(event(50, 50))
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 0, ty: 0 })
    tool.onPointerDown(event(0, 0))
    tool.onPointerMove(event(10, 10))
    tool.onPointerUp(event(10, 10))
    tool.onPointerMove(event(90, 90))
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 10, ty: 10 })
  })

  it('ignores a second pointer while one is already panning', () => {
    const tool = makeHandTool()
    tool.onPointerDown(event(0, 0, 1))
    tool.onPointerDown(event(0, 0, 2))
    tool.onPointerMove(event(20, 0, 2))
    expect(useUIStore.getState().viewport).toMatchObject({ tx: 0, ty: 0 })
  })
})
