import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type SceneNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { alignNodes, distributeNodes } from './align'

function seed(nodes: SceneNode[]) {
  const doc = emptyDoc()
  for (const n of nodes) {
    doc.nodes[n.id] = n
    doc.childrenByParent[ROOT]!.push(n.id)
  }
  useDocumentStore.getState().loadDoc(doc)
}

const node = (id: string) => useDocumentStore.getState().doc.nodes[id]!

beforeEach(() => {
  seed([
    createRect({ id: 'a', x: 0, y: 0, width: 100, height: 40 }),
    createRect({ id: 'b', x: 200, y: 100, width: 50, height: 60 }),
    createRect({ id: 'c', x: 400, y: 300, width: 80, height: 20 }),
  ])
})

describe('alignNodes', () => {
  it('align left sets every node x to the selection min x', () => {
    alignNodes(['a', 'b', 'c'], 'left')
    expect(node('a').x).toBe(0)
    expect(node('b').x).toBe(0)
    expect(node('c').x).toBe(0)
  })

  it('align right sets every right edge to the selection max right', () => {
    alignNodes(['a', 'b', 'c'], 'right')
    // max right = c: 400+80 = 480
    expect(node('a').x).toBe(380)
    expect(node('b').x).toBe(430)
    expect(node('c').x).toBe(400)
  })

  it('align hcenter centers every node on the selection center', () => {
    alignNodes(['a', 'b', 'c'], 'hcenter')
    // selection spans 0..480 → center 240
    expect(node('a').x).toBe(190)
    expect(node('b').x).toBe(215)
    expect(node('c').x).toBe(200)
  })

  it('align top sets every node y to the selection min y', () => {
    alignNodes(['a', 'b', 'c'], 'top')
    expect(node('a').y).toBe(0)
    expect(node('b').y).toBe(0)
    expect(node('c').y).toBe(0)
  })

  it('align bottom sets every bottom edge to the selection max bottom', () => {
    alignNodes(['a', 'b', 'c'], 'bottom')
    // max bottom = c: 300+20 = 320
    expect(node('a').y).toBe(280)
    expect(node('b').y).toBe(260)
    expect(node('c').y).toBe(300)
  })

  it('align vcenter centers vertically', () => {
    alignNodes(['a', 'b', 'c'], 'vcenter')
    // selection spans y 0..320 → center 160
    expect(node('a').y).toBe(140)
    expect(node('b').y).toBe(130)
    expect(node('c').y).toBe(150)
  })

  it('uses the rotated bounding box and keeps the node center consistent', () => {
    seed([
      createRect({ id: 'a', x: 0, y: 0, width: 100, height: 40 }),
      createRect({ id: 'r', x: 200, y: 0, width: 100, height: 40, rotation: 90 }),
    ])
    // r's AABB: x 230..270 (width 40), y -30..70
    alignNodes(['a', 'r'], 'left')
    // min x = 0; r's AABB left must become 0 → its center moves from 250 to 20
    expect(node('r').x).toBe(-30) // center 20 minus half width 50
  })

  it('is one undoable step', () => {
    alignNodes(['a', 'b'], 'left')
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(node('b').x).toBe(200)
  })

  it('does nothing for fewer than two nodes', () => {
    alignNodes(['a'], 'left')
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
  })
})

describe('distributeNodes', () => {
  it('makes equal horizontal gaps between three different-width rects', () => {
    // a: 0..100, b: 200..250, c: 400..480. Total span 480, widths 230 → gaps (480-230)/2 = 125
    distributeNodes(['a', 'b', 'c'], 'h')
    expect(node('a').x).toBe(0)
    expect(node('b').x).toBe(225)
    expect(node('c').x).toBe(400)
    const gap1 = node('b').x - (node('a').x + node('a').width)
    const gap2 = node('c').x - (node('b').x + node('b').width)
    expect(gap1).toBe(gap2)
  })

  it('makes equal vertical gaps', () => {
    // a: 0..40, b: 100..160, c: 300..320. Span 320, heights 120 → gaps 100
    distributeNodes(['a', 'b', 'c'], 'v')
    expect(node('a').y).toBe(0)
    expect(node('b').y).toBe(140)
    expect(node('c').y).toBe(300)
  })

  it('keeps the outermost nodes fixed', () => {
    distributeNodes(['a', 'b', 'c'], 'h')
    expect(node('a').x).toBe(0)
    expect(node('c').x).toBe(400)
  })

  it('does nothing for fewer than three nodes', () => {
    distributeNodes(['a', 'b'], 'h')
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
    expect(node('b').x).toBe(200)
  })

  it('sorts by position regardless of selection order', () => {
    distributeNodes(['c', 'a', 'b'], 'h')
    expect(node('b').x).toBe(225)
  })

  it('is one undoable step', () => {
    distributeNodes(['a', 'b', 'c'], 'h')
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(node('b').x).toBe(200)
  })
})
