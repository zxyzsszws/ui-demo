import { describe, expect, it } from 'vitest'
import { connectorEndpoints } from '@/editor/model/connector'
import { createConnector, createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type ConnectorNode, type Doc } from '@/editor/model/types'
import { useDocumentStore } from './documentStore'

/**
 * The store recomputes derived geometry on every mutation: group boxes follow
 * their children, and a connector's box must follow the ends it is bound to.
 * These tests drive that through the public store, not the helper directly.
 */

function seed(nodes: Doc['nodes'], children: Doc['childrenByParent'] = { [ROOT]: Object.keys(nodes) }) {
  const doc = emptyDoc()
  doc.nodes = nodes
  doc.childrenByParent = children
  for (const [parent, kids] of Object.entries(children)) {
    for (const id of kids) {
      const node = doc.nodes[id]
      if (node) doc.nodes[id] = { ...node, parentId: parent === ROOT ? null : parent }
    }
  }
  return doc
}

const box = (n: { x: number; y: number; width: number; height: number }) => ({
  x: n.x,
  y: n.y,
  width: n.width,
  height: n.height,
})

/** Two rects and a connector between their facing sides. */
function scene() {
  const a = createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 })
  const b = createRect({ id: 'b', x: 300, y: 100, width: 100, height: 50 })
  const c = createConnector({
    id: 'c',
    x: 0,
    y: 0,
    from: { nodeId: 'a', side: 'right' },
    to: { nodeId: 'b', side: 'left' },
  })
  useDocumentStore.getState().loadDoc(seed({ a, b, c }))
}

const connector = () => useDocumentStore.getState().doc.nodes.c as ConnectorNode

describe('connector geometry follows its bound nodes', () => {
  it('sets the connector box to the span of its endpoints on load', () => {
    scene()
    // a's right midpoint is (100,25); b's left midpoint is (300,125).
    expect(box(connector())).toEqual({ x: 100, y: 25, width: 200, height: 100 })
  })

  it('recomputes the box when a bound node moves', () => {
    scene()
    useDocumentStore.getState().mutate((d) => {
      d.nodes.a!.y = 500
    })
    // a's right midpoint is now (100,525), so the box spans y 125..525.
    expect(box(connector())).toEqual({ x: 100, y: 125, width: 200, height: 400 })
    expect(connectorEndpoints(connector().from, connector().to, useDocumentStore.getState().doc.nodes)).toEqual([
      { x: 100, y: 525 },
      { x: 300, y: 125 },
    ])
  })

  it('recomputes the box when a bound node is resized', () => {
    scene()
    useDocumentStore.getState().mutate((d) => {
      d.nodes.a!.width = 200
    })
    // a's right midpoint moved from x=100 to x=200.
    expect(connector().x).toBe(200)
    expect(connector().width).toBe(100)
  })

  it('leaves a connector with two free ends where it was placed', () => {
    const c = createConnector({
      id: 'c',
      x: 0,
      y: 0,
      from: { point: { x: 10, y: 20 } },
      to: { point: { x: 110, y: 70 } },
    })
    useDocumentStore.getState().loadDoc(seed({ c }))
    expect(box(connector())).toEqual({ x: 10, y: 20, width: 100, height: 50 })
  })
})
