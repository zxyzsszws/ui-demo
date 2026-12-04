import { describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type Doc } from '@/editor/model/types'
import { CULL_THRESHOLD, visibleNodeIds } from './useVisibleNodes'

const viewport = { tx: 0, ty: 0, zoom: 1 }
const size = { width: 800, height: 600 }

/**
 * A document with `count` visible rects. The first `near` ones are spread
 * across x ∈ [0, 10000) in steps of 100; the rest are parked far away.
 */
function largeDoc(count: number, near: number): Doc {
  const doc = emptyDoc()
  for (let i = 0; i < count; i++) {
    const id = `n${i}`
    const x = i < near ? i * 100 : 1_000_000 + i * 50
    doc.nodes[id] = createRect({ id, x, y: 0, width: 20, height: 20 })
    doc.childrenByParent[ROOT]!.push(id)
  }
  return doc
}

/** A small document with one 20px rect at each x; pairs are (x, id). */
function docAt(xs: number[], extra = 0): Doc {
  const doc = largeDoc(extra, 0)
  xs.forEach((x, i) => {
    const id = `r${i}`
    doc.nodes[id] = createRect({ id, x, y: 0, width: 20, height: 20 })
    doc.childrenByParent[ROOT]!.push(id)
  })
  return doc
}

describe('visibleNodeIds', () => {
  it('returns every visible node below the culling threshold', () => {
    expect(visibleNodeIds(largeDoc(CULL_THRESHOLD - 1, 0), viewport, size)).toHaveLength(
      CULL_THRESHOLD - 1,
    )
  })

  it('culls off-screen nodes at the threshold', () => {
    // 800px wide viewport with a 200px margin → world x ∈ [-200, 1000)
    expect(visibleNodeIds(largeDoc(CULL_THRESHOLD, 12), viewport, size)).toEqual([
      'n0',
      'n1',
      'n2',
      'n3',
      'n4',
      'n5',
      'n6',
      'n7',
      'n8',
      'n9',
    ])
  })

  it('lists groups and their descendants in tree order', () => {
    const doc = emptyDoc()
    doc.nodes.g = { ...createRect({ id: 'g', x: 0, y: 0 }), type: 'group', fill: null }
    doc.nodes.a = createRect({ id: 'a', x: 0, y: 0 })
    doc.nodes.b = createRect({ id: 'b', x: 0, y: 0 })
    doc.nodes.c = createRect({ id: 'c', x: 0, y: 0 })
    doc.childrenByParent = { [ROOT]: ['g', 'c'], g: ['a', 'b'] }
    expect(visibleNodeIds(doc, viewport, size)).toEqual(['g', 'a', 'b', 'c'])
  })

  it('skips hidden nodes and everything below a hidden group', () => {
    const doc = emptyDoc()
    doc.nodes.g = {
      ...createRect({ id: 'g', x: 0, y: 0 }),
      type: 'group',
      fill: null,
      visible: false,
    }
    doc.nodes.a = createRect({ id: 'a', x: 0, y: 0 })
    doc.nodes.b = createRect({ id: 'b', x: 0, y: 0, visible: false })
    doc.nodes.c = createRect({ id: 'c', x: 0, y: 0 })
    doc.childrenByParent = { [ROOT]: ['g', 'b', 'c'], g: ['a'] }
    expect(visibleNodeIds(doc, viewport, size)).toEqual(['c'])
  })

  it('keeps nodes inside the 200 screen pixel margin around the viewport', () => {
    const extra = CULL_THRESHOLD
    // r0 spans -220..-200 → only touches the margin edge; r1 spans -200..-180 → inside
    expect(visibleNodeIds(docAt([-220, -180, 1010], extra), viewport, size)).toEqual(['r1'])
  })

  it('widens the margin in world units as zoom shrinks', () => {
    // At zoom 0.5 the visible world spans x ∈ [-400, 2000)
    expect(visibleNodeIds(docAt([1900, 2100], CULL_THRESHOLD), { tx: 0, ty: 0, zoom: 0.5 }, size)).toEqual([
      'r0',
    ])
  })

  it('follows the viewport translation', () => {
    // tx = -5000 puts world x ∈ [4800, 6000) on screen
    expect(
      visibleNodeIds(docAt([5100, 6100], CULL_THRESHOLD), { tx: -5000, ty: 0, zoom: 1 }, size),
    ).toEqual(['r0'])
  })

  it('returns everything while the viewport size is still unknown', () => {
    expect(
      visibleNodeIds(largeDoc(1500, 0), viewport, { width: 0, height: 0 }),
    ).toHaveLength(1500)
  })

  it('keeps a group whose child is on screen, and drops a group with nothing in view', () => {
    const doc = docAt([5100], CULL_THRESHOLD)
    // Move an existing node under a new group so parent pointers stay consistent.
    const group = (id: string, childId: string): void => {
      doc.nodes[id] = { ...createRect({ id, x: 0, y: 0 }), type: 'group', fill: null }
      doc.childrenByParent[id] = [childId]
      doc.nodes[childId] = { ...doc.nodes[childId]!, parentId: id }
      doc.childrenByParent[ROOT] = doc.childrenByParent[ROOT]!.filter((x) => x !== childId)
    }
    doc.nodes.far = createRect({ id: 'far', x: 900_000, y: 0, width: 20, height: 20 })
    doc.childrenByParent[ROOT] = [...doc.childrenByParent[ROOT]!, 'far']
    group('gKeep', 'r0')
    group('gDrop', 'far')
    doc.childrenByParent[ROOT] = ['gKeep', 'gDrop', ...doc.childrenByParent[ROOT]!]
    expect(visibleNodeIds(doc, { tx: -5000, ty: 0, zoom: 1 }, size)).toEqual(['gKeep', 'r0'])
  })
})
