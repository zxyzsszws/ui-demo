import { clampZoom, fitViewport, screenToWorld, worldToScreen, zoomAt } from './viewport'

it('round-trips screen and world coordinates', () => {
  const v = { tx: 120, ty: -40, zoom: 2.5 }
  const w = screenToWorld({ x: 300, y: 200 }, v)
  expect(worldToScreen(w, v)).toEqual({ x: 300, y: 200 })
})

it('keeps the cursor point fixed when zooming', () => {
  const v = { tx: 0, ty: 0, zoom: 1 }
  const p = { x: 200, y: 150 }
  const next = zoomAt(v, p, 4)
  expect(next.zoom).toBe(4)
  expect(screenToWorld(p, next)).toEqual(screenToWorld(p, v))
})

it('clamps zoom to the supported range', () => {
  expect(clampZoom(0.0001)).toBe(0.02)
  expect(clampZoom(1000)).toBe(64)
})

it('fits content into the viewport with padding', () => {
  const v = fitViewport({ x: 0, y: 0, width: 1000, height: 1000 }, { width: 400, height: 400 }, 40)
  expect(v.zoom).toBeCloseTo(0.32)
  expect(v.tx).toBeCloseTo(200 - 500 * 0.32)
  expect(v.ty).toBeCloseTo(200 - 500 * 0.32)
})

it('never zooms in past 100% when fitting small content', () => {
  const v = fitViewport({ x: 0, y: 0, width: 10, height: 10 }, { width: 1000, height: 1000 }, 10)
  expect(v.zoom).toBe(1)
})

it('falls back to identity for empty content instead of NaN', () => {
  expect(fitViewport({ x: 0, y: 0, width: 0, height: 0 }, { width: 800, height: 600 })).toEqual({
    tx: 0,
    ty: 0,
    zoom: 1,
  })
})
