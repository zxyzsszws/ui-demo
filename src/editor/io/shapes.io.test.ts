import { describe, expect, it } from 'vitest'
import { createDiamond, createStorage } from '@/editor/model/factory'
import { ROOT, emptyDoc, type Doc, type SceneNode } from '@/editor/model/types'
import { buildSvg } from './exportSvg'
import { exportJson, importJson } from './fileIO'

function docWith(nodes: SceneNode[]): Doc {
  const doc = emptyDoc()
  for (const node of nodes) doc.nodes[node.id] = node
  doc.childrenByParent = { [ROOT]: nodes.map((n) => n.id) }
  return doc
}

describe('flowchart shapes in the file formats', () => {
  it('exports a shape in world coordinates, without a transform', () => {
    const doc = docWith([createDiamond({ id: 'd', x: 10, y: 20, width: 100, height: 60 })])
    const svg = buildSvg(doc)
    expect(svg).toContain('<path d="M 60 20')
    expect(svg).not.toMatch(/translate\(-?\d/)
    expect(svg).not.toContain('NaN')
  })

  it('exports a shape with its fill inline', () => {
    const doc = docWith([createStorage({ id: 's', x: 0, y: 0, width: 100, height: 100 })])
    expect(buildSvg(doc)).toContain('fill="#4C8DFF"')
  })

  it('round-trips a shape through the JSON file format', () => {
    const doc = docWith([createDiamond({ id: 'd', x: 10, y: 20, width: 100, height: 60 })])
    const imported = importJson(exportJson(doc))
    expect(imported.nodes.d?.type).toBe('diamond')
    expect(imported.childrenByParent[ROOT]).toEqual(['d'])
  })
})
