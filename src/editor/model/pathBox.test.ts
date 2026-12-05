import { describe, expect, it } from 'vitest'
import { fitPathBox } from './pathBox'

const pt = (x: number, y: number) => ({ x, y, handleIn: null, handleOut: null })

describe('fitPathBox', () => {
  it('keeps every anchor where it is on the canvas and tightens the box around them', () => {
    // Anchors are stored as world positions; the box still sits at the old origin.
    const out = fitPathBox(
      { x: 0, y: 0, width: 100, height: 100 },
      [pt(100, 100), pt(150, 120)],
    )
    expect(out.box).toEqual({ x: 100, y: 100, width: 50, height: 20 })
    expect(out.points).toEqual([pt(0, 0), pt(50, 20)])
  })

  it('moves handles together with their anchors', () => {
    const out = fitPathBox(
      { x: 0, y: 0, width: 100, height: 100 },
      [{ ...pt(100, 100), handleIn: { x: -10, y: 0 }, handleOut: { x: 30, y: 5 } }],
    )
    expect(out.points[0]).toEqual({
      x: 0,
      y: 0,
      handleIn: { x: -10, y: 0 },
      handleOut: { x: 30, y: 5 },
    })
  })

  it('leaves an empty anchor list and the box untouched', () => {
    const box = { x: 40, y: 60, width: 10, height: 10 }
    expect(fitPathBox(box, [])).toEqual({ box, points: [] })
  })

  it('gives a single anchor a zero-size box', () => {
    const out = fitPathBox({ x: 0, y: 0, width: 0, height: 0 }, [pt(300, 400)])
    expect(out.box).toEqual({ x: 300, y: 400, width: 0, height: 0 })
    expect(out.points).toEqual([pt(0, 0)])
  })
})
