import { describe, expect, it } from 'vitest'
import { screenToWorld, type Viewport } from '@/editor/model/viewport'
import { wheelZoom } from './wheelZoom'

const viewport: Viewport = { tx: 0, ty: 0, zoom: 1 }

describe('wheelZoom', () => {
  it('zooms in when the wheel scrolls up and out when it scrolls down', () => {
    const up = wheelZoom(viewport, { x: 100, y: 100 }, -100)
    const down = wheelZoom(viewport, { x: 100, y: 100 }, 100)
    expect(up.zoom).toBeGreaterThan(1)
    expect(down.zoom).toBeLessThan(1)
  })

  it('keeps the world point under the cursor fixed', () => {
    const cursor = { x: 320, y: 240 }
    const before = screenToWorld(cursor, viewport)
    const after = wheelZoom(viewport, cursor, -120)
    const still = screenToWorld(cursor, after)
    expect(still.x).toBeCloseTo(before.x, 6)
    expect(still.y).toBeCloseTo(before.y, 6)
  })

  it('zooms faster with a pinch-style ctrl+wheel than a plain wheel', () => {
    const plain = wheelZoom(viewport, { x: 0, y: 0 }, -100)
    const pinch = wheelZoom(viewport, { x: 0, y: 0 }, -100, { pinch: true })
    expect(pinch.zoom).toBeGreaterThan(plain.zoom)
  })

  it('clamps at the supported zoom range', () => {
    let v: Viewport = viewport
    for (let i = 0; i < 100; i += 1) v = wheelZoom(v, { x: 0, y: 0 }, -1000)
    expect(v.zoom).toBe(64)
    for (let i = 0; i < 400; i += 1) v = wheelZoom(v, { x: 0, y: 0 }, 1000)
    expect(v.zoom).toBe(0.02)
  })

  it('does not move the viewport when the wheel has no delta', () => {
    expect(wheelZoom(viewport, { x: 10, y: 10 }, 0)).toEqual(viewport)
  })
})
