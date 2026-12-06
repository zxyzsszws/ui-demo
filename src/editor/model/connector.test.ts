import { describe, expect, it } from 'vitest'
import { createConnector, createRect } from './factory'
import {
  bindEnd,
  connectorBox,
  connectorPoints,
  endPosition,
  freeEnd,
  isBindable,
  nearestSide,
  sidePoints,
  syncConnectors,
} from './connector'
import { ROOT, emptyDoc, type Doc, type SceneNode } from './types'

function docWith(nodes: SceneNode[]): Doc {
  const doc = emptyDoc()
  for (const node of nodes) doc.nodes[node.id] = node
  doc.childrenByParent = { [ROOT]: nodes.map((n) => n.id) }
  return doc
}

const rect = (id: string, x: number, y: number, width = 100, height = 50, rotation = 0) =>
  createRect({ id, x, y, width, height, rotation })

describe('connector geometry', () => {
  it('puts the anchors at the edge midpoints of an unrotated box', () => {
    expect(sidePoints(rect('a', 0, 0))).toEqual({
      top: { x: 50, y: 0 },
      right: { x: 100, y: 25 },
      bottom: { x: 50, y: 50 },
      left: { x: 0, y: 25 },
    })
  })

  it('rotates the anchors with the box about its centre', () => {
    // A 100×50 box at the origin rotated 90°: the right edge midpoint (100,25)
    // becomes the bottom edge midpoint of the rotated shape.
    expect(sidePoints(rect('a', 0, 0, 100, 50, 90)).right).toEqual({ x: 50, y: 75 })
  })

  it('picks the edge nearest to a point', () => {
    const node = rect('a', 0, 0)
    expect(nearestSide(node, { x: 50, y: -5 })).toBe('top')
    expect(nearestSide(node, { x: 120, y: 25 })).toBe('right')
    expect(nearestSide(node, { x: 50, y: 200 })).toBe('bottom')
    expect(nearestSide(node, { x: -30, y: 25 })).toBe('left')
  })

  it('binds an end to the nearest edge and records where it landed', () => {
    expect(bindEnd(rect('a', 0, 0), { x: 120, y: 25 })).toEqual({
      nodeId: 'a',
      side: 'right',
      x: 100,
      y: 25,
    })
  })

  it('leaves a floating end where the pointer released it', () => {
    expect(freeEnd({ x: 7, y: 9 })).toEqual({ nodeId: null, side: null, x: 7, y: 9 })
  })

  it('never binds to a connector', () => {
    const connector = createConnector({ id: 'c', x: 0, y: 0 })
    expect(isBindable(connector)).toBe(false)
    expect(isBindable(rect('a', 0, 0))).toBe(true)
    expect(isBindable(undefined)).toBe(false)
  })

  it('re-derives both ends and the box when a bound node moves', () => {
    const doc = docWith([rect('a', 0, 0), rect('b', 300, 0)])
    const connector = createConnector({
      id: 'c',
      x: 0,
      y: 0,
      from: bindEnd(doc.nodes.a!, { x: 90, y: 25 }),
      to: bindEnd(doc.nodes.b!, { x: 310, y: 25 }),
    })
    doc.nodes.c = connector
    syncConnectors(doc)
    expect(connectorPoints(connector)).toEqual([
      { x: 100, y: 25 },
      { x: 300, y: 25 },
    ])
    expect(connectorBox(connector)).toEqual({ x: 100, y: 25, width: 200, height: 0 })

    // Move the second shape down: the connector follows without being touched.
    doc.nodes.b = rect('b', 300, 200)
    syncConnectors(doc)
    expect(endPosition(connector.to)).toEqual({ x: 300, y: 225 })
    expect(connector).toMatchObject({ x: 100, y: 25, width: 200, height: 200, rotation: 0 })
  })

  it('follows a bound node that is rotated', () => {
    const node = rect('a', 0, 0, 100, 50, 90)
    const doc = docWith([node])
    // The rotated right edge shows its midpoint at the bottom of the canvas.
    const rotatedRight = sidePoints(node).right
    expect(rotatedRight).toEqual({ x: 50, y: 75 })
    const connector = createConnector({
      id: 'c',
      x: 0,
      y: 0,
      from: bindEnd(node, rotatedRight),
      to: freeEnd({ x: 400, y: 400 }),
    })
    doc.nodes.c = connector
    syncConnectors(doc)
    expect(connector.from).toMatchObject({ nodeId: 'a', side: 'right', x: 50, y: 75 })
  })

  it('keeps a floating end where it was put', () => {
    const doc = docWith([rect('a', 0, 0)])
    const connector = createConnector({
      id: 'c',
      x: 0,
      y: 0,
      from: freeEnd({ x: -40, y: -40 }),
      to: freeEnd({ x: 500, y: 20 }),
    })
    doc.nodes.c = connector
    syncConnectors(doc)
    expect(connectorPoints(connector)).toEqual([
      { x: -40, y: -40 },
      { x: 500, y: 20 },
    ])
  })

  it('keeps the stored position when the bound node is gone', () => {
    const connector = createConnector({
      id: 'c',
      x: 0,
      y: 0,
      from: { nodeId: 'missing', side: 'left', x: 10, y: 20 },
      to: freeEnd({ x: 0, y: 0 }),
    })
    const doc = docWith([connector])
    syncConnectors(doc)
    expect(endPosition(connector.from)).toEqual({ x: 10, y: 20 })
  })
})
