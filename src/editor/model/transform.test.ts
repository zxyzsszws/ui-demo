import { describe, expect, it } from 'vitest'
import { createGroup, createRect, createText } from '@/editor/model/factory'
import type { Rect, SceneNode } from '@/editor/model/types'
import { applyMove, applyResize, applyRotate, availableHandles } from './transform'

const box: Rect = { x: 0, y: 0, width: 100, height: 50 }
const plain = { shift: false, alt: false, scaleStroke: false }

function rect(extra: Partial<SceneNode> = {}): SceneNode {
  return { ...createRect({ id: 'r', x: 0, y: 0, width: 100, height: 50 }), ...extra } as SceneNode
}

describe('availableHandles', () => {
  it('offers all eight resize handles plus rotation for one unrotated node', () => {
    expect(availableHandles([rect()])).toEqual([
      'nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w',
      'rotate-nw', 'rotate-ne', 'rotate-se', 'rotate-sw',
    ])
  })

  it('hides side handles when any selected node is rotated', () => {
    expect(availableHandles([rect({ rotation: 30 } as never)])).toEqual([
      'nw', 'ne', 'se', 'sw', 'rotate-nw', 'rotate-ne', 'rotate-se', 'rotate-sw',
    ])
  })

  it('keeps only corners for a multi-selection', () => {
    expect(availableHandles([rect(), rect({ id: 'r2' } as never)])).toEqual([
      'nw', 'ne', 'se', 'sw', 'rotate-nw', 'rotate-ne', 'rotate-se', 'rotate-sw',
    ])
  })

  it('keeps only corners when the selection contains a group', () => {
    const g = createGroup({ id: 'g', x: 0, y: 0 })
    expect(availableHandles([g])).toEqual([
      'nw', 'ne', 'se', 'sw', 'rotate-nw', 'rotate-ne', 'rotate-se', 'rotate-sw',
    ])
  })

  it('returns nothing for an empty selection', () => {
    expect(availableHandles([])).toEqual([])
  })
})

describe('applyResize', () => {
  it('dragging the east handle changes only the width', () => {
    const r = applyResize([rect()], box, 'e', { x: 50, y: 0 }, plain)
    expect(r.get('r')).toMatchObject({ x: 0, y: 0, width: 150, height: 50 })
  })

  it('dragging the west handle moves x and shrinks the width', () => {
    const r = applyResize([rect()], box, 'w', { x: 20, y: 0 }, plain)
    expect(r.get('r')).toMatchObject({ x: 20, width: 80 })
  })

  it('resizing a corner with shift keeps the aspect ratio', () => {
    // 100×50 dragged to 200 wide → height 100
    const r = applyResize([rect()], box, 'se', { x: 100, y: 0 }, { ...plain, shift: true })
    expect(r.get('r')).toMatchObject({ width: 200, height: 100 })
  })

  it('alt resizes around the center', () => {
    const r = applyResize([rect()], box, 'e', { x: 30, y: 0 }, { ...plain, alt: true })
    const p = r.get('r')!
    // Center stays at (50, 25): width grows by 60, x moves left by 30.
    expect(p.width).toBe(160)
    expect(p.x).toBe(-30)
    expect((p.x ?? 0) + (p.width ?? 0) / 2).toBe(50)
  })

  it('clamps the minimum size to 1px instead of flipping negative', () => {
    const r = applyResize([rect()], box, 'e', { x: -500, y: 0 }, plain)
    expect(r.get('r')!.width).toBe(1)
  })

  it('clamping the west handle keeps the far edge fixed', () => {
    const r = applyResize([rect()], box, 'w', { x: 500, y: 0 }, plain)
    const p = r.get('r')!
    expect(p.width).toBe(1)
    expect((p.x ?? 0) + (p.width ?? 0)).toBe(100)
  })

  it('scaleStroke scales stroke width, corner radius and font size together', () => {
    const node = {
      ...rect(),
      cornerRadius: 4,
      stroke: { color: '#000000', width: 2, opacity: 1, dash: [4, 2], cap: 'butt', join: 'miter' },
    } as SceneNode
    const r = applyResize([node], box, 'se', { x: 100, y: 50 }, { ...plain, scaleStroke: true })
    const p = r.get('r')! as Record<string, unknown> & { stroke: { width: number; dash: number[] } }
    expect(p.stroke.width).toBe(4)
    expect(p.stroke.dash).toEqual([8, 4])
    expect(p.cornerRadius).toBe(8)
  })

  it('scaleStroke scales the font size of text nodes', () => {
    const t = createText({ id: 't', x: 0, y: 0, width: 100, height: 50, fontSize: 16 })
    const r = applyResize([t], box, 'se', { x: 100, y: 50 }, { ...plain, scaleStroke: true })
    expect((r.get('t') as { fontSize: number }).fontSize).toBe(32)
  })

  it('plain resize leaves stroke width, corner radius and font size untouched', () => {
    const node = {
      ...rect(),
      cornerRadius: 4,
      stroke: { color: '#000000', width: 2, opacity: 1, dash: null, cap: 'butt', join: 'miter' },
    } as SceneNode
    const r = applyResize([node], box, 'se', { x: 100, y: 50 }, plain)
    // Unchanged extras are simply absent from the patch; the store keeps the old values.
    const p = r.get('r')!
    expect(p.stroke).toBeUndefined()
    expect(p.cornerRadius).toBeUndefined()
    expect(p).toMatchObject({ width: 200, height: 100 })
  })

  it('scales every node of a multi-selection proportionally to the box', () => {
    const a = rect()
    const b = { ...createRect({ id: 'b', x: 50, y: 25, width: 50, height: 25 }) }
    const r = applyResize([a, b], box, 'se', { x: 100, y: 50 }, plain)
    // Box doubles: each node's position relative to the box origin and its size double.
    expect(r.get('b')).toMatchObject({ x: 100, y: 50, width: 100, height: 50 })
    expect(r.get('r')).toMatchObject({ x: 0, y: 0, width: 200, height: 100 })
  })

  it('a zero-size box does not produce NaN', () => {
    const zero: Rect = { x: 10, y: 10, width: 0, height: 0 }
    const node = createRect({ id: 'z', x: 10, y: 10, width: 0, height: 0 })
    const r = applyResize([node], zero, 'se', { x: 40, y: 30 }, plain)
    const p = r.get('z')!
    expect(Number.isFinite(p.width ?? NaN)).toBe(true)
    expect(Number.isFinite(p.height ?? NaN)).toBe(true)
    expect(p.width).toBeGreaterThanOrEqual(1)
    expect(p.height).toBeGreaterThanOrEqual(1)
  })
})

describe('applyRotate', () => {
  it('adds the delta to a single node rotation', () => {
    const r = applyRotate([rect()], { x: 50, y: 25 }, 30, { shift: false })
    expect(r.get('r')!.rotation).toBe(30)
  })

  it('snaps rotation to 15 degrees with shift', () => {
    expect(applyRotate([rect()], { x: 50, y: 25 }, 7, { shift: true }).get('r')!.rotation).toBe(0)
    expect(applyRotate([rect()], { x: 50, y: 25 }, 8, { shift: true }).get('r')!.rotation).toBe(15)
  })

  it('snaps the total angle, not the delta', () => {
    const node = rect({ rotation: 10 } as never)
    // 10 + 7 = 17 → snaps to 15
    expect(applyRotate([node], { x: 50, y: 25 }, 7, { shift: true }).get('r')!.rotation).toBe(15)
  })

  it('rotates a multi-selection around the shared center, moving positions', () => {
    const a = createRect({ id: 'a', x: 0, y: 0, width: 10, height: 10 })
    const b = createRect({ id: 'b', x: 90, y: 0, width: 10, height: 10 })
    const center = { x: 50, y: 5 }
    const r = applyRotate([a, b], center, 90, { shift: false })
    // a's center (5,5) rotates 90° about (50,5) → (50,-40); node x/y = center - half size
    expect(r.get('a')!.x).toBeCloseTo(45, 6)
    expect(r.get('a')!.y).toBeCloseTo(-45, 6)
    expect(r.get('a')!.rotation).toBe(90)
    expect(r.get('b')!.rotation).toBe(90)
  })

  it('bakes rotation into group children and keeps group.rotation at 0', () => {
    const g = createGroup({ id: 'g', x: 0, y: 0, width: 100, height: 100 })
    const c = createRect({ id: 'c', x: 0, y: 0, width: 10, height: 10, parentId: 'g' })
    const r = applyRotate([g, c], { x: 50, y: 50 }, 90, { shift: false })
    expect(r.get('g')!.rotation ?? 0).toBe(0)
    expect(r.get('c')!.rotation).toBe(90)
    // c's center (5,5) about (50,50) → (95,5); x/y = (90,0)
    expect(r.get('c')!.x).toBeCloseTo(90, 6)
    expect(r.get('c')!.y).toBeCloseTo(0, 6)
  })
})

describe('applyMove', () => {
  it('translates every node by the delta', () => {
    const a = createRect({ id: 'a', x: 10, y: 20 })
    const b = createRect({ id: 'b', x: 30, y: 40 })
    const r = applyMove([a, b], { x: 5, y: -7 }, { snap: null })
    expect(r.get('a')).toMatchObject({ x: 15, y: 13 })
    expect(r.get('b')).toMatchObject({ x: 35, y: 33 })
  })

  it('adds the snap adjustment to the delta', () => {
    const a = createRect({ id: 'a', x: 10, y: 20 })
    const r = applyMove([a], { x: 5, y: 5 }, { snap: { x: 3, y: -2 } })
    expect(r.get('a')).toMatchObject({ x: 18, y: 23 })
  })

  it('does not move group nodes themselves; their bounds are derived', () => {
    const g = createGroup({ id: 'g', x: 0, y: 0 })
    const c = createRect({ id: 'c', x: 10, y: 10, parentId: 'g' })
    const r = applyMove([g, c], { x: 5, y: 5 }, { snap: null })
    expect(r.has('g')).toBe(false)
    expect(r.get('c')).toMatchObject({ x: 15, y: 15 })
  })
})
