import { describe, expect, it } from 'vitest'
import { lineFromDrag, rectFromDrag } from './shapeDraft'

describe('rectFromDrag', () => {
  it('creates a normalized rect from a bottom-right to top-left drag', () => {
    expect(rectFromDrag({ x: 100, y: 100 }, { x: 20, y: 40 }, { shift: false, alt: false })).toEqual({
      x: 20,
      y: 40,
      width: 80,
      height: 60,
    })
  })

  it('shift makes a square from the largest side', () => {
    const r = rectFromDrag({ x: 0, y: 0 }, { x: 100, y: 40 }, { shift: true, alt: false })
    expect(r).toEqual({ x: 0, y: 0, width: 100, height: 100 })
  })

  it('shift keeps the square anchored at the start when dragging up-left', () => {
    expect(rectFromDrag({ x: 100, y: 100 }, { x: 20, y: 40 }, { shift: true, alt: false })).toEqual({
      x: 20,
      y: 20,
      width: 80,
      height: 80,
    })
  })

  it('alt grows from the center', () => {
    expect(rectFromDrag({ x: 0, y: 0 }, { x: 40, y: 20 }, { shift: false, alt: true })).toEqual({
      x: -40,
      y: -20,
      width: 80,
      height: 40,
    })
  })

  it('shift and alt together make a centered square', () => {
    expect(rectFromDrag({ x: 50, y: 50 }, { x: 90, y: 70 }, { shift: true, alt: true })).toEqual({
      x: 10,
      y: 10,
      width: 80,
      height: 80,
    })
  })

  it('a zero-length drag gives a zero-size rect at the point', () => {
    expect(rectFromDrag({ x: 7, y: 9 }, { x: 7, y: 9 }, { shift: false, alt: false })).toEqual({
      x: 7,
      y: 9,
      width: 0,
      height: 0,
    })
  })
})

describe('lineFromDrag', () => {
  it('returns the raw endpoints without shift', () => {
    expect(lineFromDrag({ x: 10, y: 20 }, { x: 110, y: 60 }, { shift: false })).toEqual([
      10, 20, 110, 60,
    ])
  })

  it('shift snaps a nearly-horizontal line to 0 degrees', () => {
    // The dragged length is preserved: hypot(100, 3) ≈ 100.045 along the x axis.
    const [x1, y1, x2, y2] = lineFromDrag({ x: 0, y: 0 }, { x: 100, y: 3 }, { shift: true })
    expect(x1).toBe(0)
    expect(y1).toBe(0)
    expect(x2).toBeCloseTo(Math.hypot(100, 3), 6)
    expect(y2).toBe(0)
  })

  it('shift snaps to the nearest multiple of 15 degrees', () => {
    // atan2(30, 100) ≈ 16.7° → snaps to 15°, length preserved
    const [x1, y1, x2, y2] = lineFromDrag({ x: 0, y: 0 }, { x: 100, y: 30 }, { shift: true })
    expect(x1).toBe(0)
    expect(y1).toBe(0)
    const len = Math.hypot(100, 30)
    expect(x2).toBeCloseTo(len * Math.cos((15 * Math.PI) / 180), 6)
    expect(y2).toBeCloseTo(len * Math.sin((15 * Math.PI) / 180), 6)
  })

  it('shift snaps a vertical line to 90 degrees', () => {
    const [x1, y1, x2, y2] = lineFromDrag({ x: 5, y: 5 }, { x: 7, y: 105 }, { shift: true })
    expect(x1).toBe(5)
    expect(y1).toBe(5)
    expect(x2).toBeCloseTo(5, 6)
    expect(y2).toBeCloseTo(105.02, 1)
  })

  it('a zero-length drag stays zero with shift', () => {
    expect(lineFromDrag({ x: 3, y: 4 }, { x: 3, y: 4 }, { shift: true })).toEqual([3, 4, 3, 4])
  })
})
