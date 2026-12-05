import { describe, expect, it } from 'vitest'
import { freeEnd } from '@/editor/model/connector'
import { createConnector, createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type Doc, type SceneNode } from '@/editor/model/types'
import { exportJson, importJson } from './fileIO'

function docWith(nodes: SceneNode[]): Doc {
  const doc = emptyDoc()
  for (const node of nodes) doc.nodes[node.id] = node
  doc.childrenByParent = { [ROOT]: nodes.map((n) => n.id) }
  return doc
}

const connector = () =>
  createConnector({
    id: 'c',
    x: 0,
    y: 0,
    from: freeEnd({ x: 0, y: 0 }),
    to: freeEnd({ x: 100, y: 0 }),
  })

describe('importJson', () => {
  it('round-trips a document that contains a connector', () => {
    const doc = docWith([createRect({ id: 'a', x: 0, y: 0 }), connector()])
    expect(importJson(exportJson(doc))).toEqual(doc)
  })

  it('rejects a connector whose ends are missing', () => {
    const doc = docWith([connector()])
    const raw = exportJson(doc).replace('"from"', '"fromX"')
    expect(() => importJson(raw)).toThrow('文件格式不正确')
  })

  it('rejects a connector with an unknown arrow setting', () => {
    const doc = docWith([connector()])
    const raw = exportJson(doc).replace('"arrow": "none"', '"arrow": "sideways"')
    expect(() => importJson(raw)).toThrow('文件格式不正确')
  })

  it('rejects a node whose type is not registered', () => {
    const doc = docWith([createRect({ id: 'a', x: 0, y: 0 })])
    const raw = exportJson(doc).replace('"type": "rect"', '"type": "triangle"')
    expect(() => importJson(raw)).toThrow('文件格式不正确')
  })
})
