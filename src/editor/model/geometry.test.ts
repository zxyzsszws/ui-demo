import { bboxOf, normalizeRect, rectContains, rectsIntersect, unionRects } from './geometry'
import type { RectNode, SceneNode } from './types'

function makeRect(partial: Partial<RectNode> & { x: number; y: number }): RectNode {
  return {
    id: 'n1',
    type: 'rect',
    parentId: null,
    name: '矩形',
    width: 10,
    height: 10,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: null,
    stroke: null,
    cornerRadius: 0,
    ...partial,
  }
}

describe('bboxOf', () => {
  it('returns the rotated AABB for a rotated rect', () => {
    const n = makeRect({ x: 0, y: 0, width: 100, height: 50, rotation: 90 })
    const b = bboxOf(n)
    expect(b.x).toBeCloseTo(25)
    expect(b.y).toBeCloseTo(-25)
    expect(b.width).toBeCloseTo(50)
    expect(b.height).toBeCloseTo(100)
  })

  it('returns a zero-size rect unchanged instead of NaN', () => {
    const n = makeRect({ x: 10, y: 20, width: 0, height: 0 })
    expect(bboxOf(n)).toEqual({ x: 10, y: 20, width: 0, height: 0 })
  })

  it('returns the plain rect when rotation is 0', () => {
    const n = makeRect({ x: 5, y: 6, width: 30, height: 40 })
    expect(bboxOf(n)).toEqual({ x: 5, y: 6, width: 30, height: 40 })
  })
})

describe('unionRects', () => {
  it('returns null for empty input', () => {
    expect(unionRects([])).toBeNull()
  })

  it('unions overlapping rects', () => {
    expect(
      unionRects([
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 5, y: 5, width: 10, height: 10 },
      ]),
    ).toEqual({ x: 0, y: 0, width: 15, height: 15 })
  })
})

describe('normalizeRect', () => {
  it('normalizes a drag from bottom-right to top-left', () => {
    expect(normalizeRect({ x: 50, y: 50 }, { x: 10, y: 20 })).toEqual({
      x: 10,
      y: 20,
      width: 40,
      height: 30,
    })
  })
})

describe('rect predicates', () => {
  it('detects intersection', () => {
    expect(rectsIntersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 9, y: 9, width: 10, height: 10 })).toBe(true)
    expect(rectsIntersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 11, y: 0, width: 10, height: 10 })).toBe(false)
  })

  it('detects containment', () => {
    expect(rectContains({ x: 0, y: 0, width: 20, height: 20 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(true)
    expect(rectContains({ x: 0, y: 0, width: 20, height: 20 }, { x: 15, y: 15, width: 10, height: 10 })).toBe(false)
  })
})

// keeps the imported type referenced under noUnusedLocals
export type _SceneNode = SceneNode
