import { describe, expect, it } from 'vitest'
import { marqueeSelect, resolveSelectionTarget } from './hit'
import { ROOT, emptyDoc, type Doc } from './types'

function rect(id: string, x: number, y: number, extra: Record<string, unknown> = {}): Doc['nodes'][string] {
  return {
    id,
    type: 'rect',
    parentId: null,
    name: id,
    x,
    y,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: { type: 'solid', color: '#000000', opacity: 1 },
    stroke: null,
    cornerRadius: 0,
    ...extra,
  }
}

function group(id: string, extra: Record<string, unknown> = {}): Doc['nodes'][string] {
  return {
    ...rect(id, 0, 0),
    type: 'group',
    fill: null,
    ...extra,
  }
}

/**
 * g > [c1, c2], next to a top-level rect `a`, and a third rect `b` below them.
 * Group bounds are filled in the way syncGroupBounds does after every edit.
 */
function nested(): Doc {
  const doc = emptyDoc()
  doc.nodes = {
    g: group('g'),
    c1: rect('c1', 0, 0, { parentId: 'g' }),
    c2: rect('c2', 200, 0, { parentId: 'g' }),
    a: rect('a', 400, 0),
    b: rect('b', 0, 400),
  }
  doc.childrenByParent = { [ROOT]: ['g', 'a', 'b'], g: ['c1', 'c2'] }
  const g = doc.nodes.g!
  Object.assign(g, { x: 0, y: 0, width: 300, height: 100 })
  return doc
}

describe('resolveSelectionTarget', () => {
  it('selects the outermost group when clicking a child', () => {
    expect(resolveSelectionTarget('c1', nested(), null)).toBe('g')
  })

  it('selects a top-level node itself', () => {
    expect(resolveSelectionTarget('a', nested(), null)).toBe('a')
  })

  it('selects the direct child when inside the entered group', () => {
    expect(resolveSelectionTarget('c1', nested(), 'g')).toBe('c1')
    expect(resolveSelectionTarget('c2', nested(), 'g')).toBe('c2')
  })

  it('still promotes to the outermost group when the click is outside the entered group', () => {
    expect(resolveSelectionTarget('a', nested(), 'g')).toBe('a')
  })

  it('selects the nested group itself one level inside an entered group', () => {
    // outer > [inner > [leaf]]
    const doc = emptyDoc()
    doc.nodes = {
      outer: group('outer'),
      inner: group('inner', { parentId: 'outer' }),
      leaf: rect('leaf', 0, 0, { parentId: 'inner' }),
    }
    doc.childrenByParent = { [ROOT]: ['outer'], outer: ['inner'], inner: ['leaf'] }
    expect(resolveSelectionTarget('leaf', doc, 'outer')).toBe('inner')
    expect(resolveSelectionTarget('leaf', doc, 'inner')).toBe('leaf')
  })

  it('ignores locked nodes and selects nothing', () => {
    const doc = nested()
    doc.nodes.a = { ...doc.nodes.a!, locked: true }
    expect(resolveSelectionTarget('a', doc, null)).toBeNull()
  })

  it('ignores a locked child inside an entered group', () => {
    const doc = nested()
    doc.nodes.c1 = { ...doc.nodes.c1!, locked: true }
    expect(resolveSelectionTarget('c1', doc, 'g')).toBeNull()
  })

  it('ignores hidden nodes', () => {
    const doc = nested()
    doc.nodes.a = { ...doc.nodes.a!, visible: false }
    expect(resolveSelectionTarget('a', doc, null)).toBeNull()
  })

  it('ignores a node whose entered group is gone', () => {
    expect(resolveSelectionTarget('c1', nested(), 'missing')).toBe('g')
  })

  it('returns null for an unknown id', () => {
    expect(resolveSelectionTarget('nope', nested(), null)).toBeNull()
  })
})

describe('marqueeSelect', () => {
  const doc = (): Doc => nested()

  it('returns only the top-level nodes the rect intersects', () => {
    expect(marqueeSelect(doc(), { x: 410, y: 10, width: 10, height: 10 }, null)).toEqual(['a'])
  })

  it('does not return children of a group separately', () => {
    expect(marqueeSelect(doc(), { x: 0, y: 0, width: 500, height: 200 }, null)).toEqual(['g', 'a'])
  })

  it('returns the group when the rect only touches one of its children', () => {
    expect(marqueeSelect(doc(), { x: 220, y: 20, width: 10, height: 10 }, null)).toEqual(['g'])
  })

  it('keeps document order (bottom-most first)', () => {
    expect(marqueeSelect(doc(), { x: 0, y: 0, width: 2000, height: 2000 }, null)).toEqual(['g', 'a', 'b'])
  })

  it('returns direct children when inside an entered group', () => {
    const r = { x: 0, y: 0, width: 500, height: 200 }
    // c1 and c2 are children of the entered group; a is outside it and is still selected as a top-level node.
    expect(marqueeSelect(doc(), r, 'g')).toEqual(['c1', 'c2', 'a'])
  })

  it('does not return the entered group itself', () => {
    expect(marqueeSelect(doc(), { x: 0, y: 0, width: 2000, height: 2000 }, 'g')).toEqual([
      'c1',
      'c2',
      'a',
      'b',
    ])
  })

  it('skips locked and hidden top-level nodes', () => {
    const d = doc()
    d.nodes.a = { ...d.nodes.a!, locked: true }
    d.nodes.b = { ...d.nodes.b!, visible: false }
    expect(marqueeSelect(d, { x: 0, y: 0, width: 2000, height: 2000 }, null)).toEqual(['g'])
  })

  it('skips locked and hidden children inside an entered group', () => {
    const d = doc()
    d.nodes.c1 = { ...d.nodes.c1!, locked: true }
    d.nodes.c2 = { ...d.nodes.c2!, visible: false }
    expect(marqueeSelect(d, { x: 0, y: 0, width: 2000, height: 2000 }, 'g')).toEqual(['a', 'b'])
  })

  it('uses the rotated bounding box', () => {
    const d = doc()
    // A 100×100 rect at the origin rotated 45° reaches out to about ±20.7 beyond each side.
    d.nodes.a = { ...d.nodes.a!, x: 0, y: 400, rotation: 45 }
    expect(marqueeSelect(d, { x: 115, y: 415, width: 5, height: 5 }, null)).toEqual(['a'])
    expect(marqueeSelect(d, { x: 130, y: 430, width: 5, height: 5 }, null)).toEqual([])
  })

  it('returns nothing for a rect over empty space', () => {
    expect(marqueeSelect(doc(), { x: 1000, y: 1000, width: 10, height: 10 }, null)).toEqual([])
  })

  it('selects a node touched only by the edge of a zero-area rect', () => {
    expect(marqueeSelect(doc(), { x: 450, y: 50, width: 0, height: 0 }, null)).toEqual(['a'])
  })
})
