import { describe, expect, it } from 'vitest'
import { freeEnd } from '@/editor/model/connector'
import { createConnector, createEllipse, createGroup, createLine, createPath, createRect, createText } from '@/editor/model/factory'
import { ROOT, emptyDoc, type Doc, type SceneNode } from '@/editor/model/types'
import { buildSvg } from './exportSvg'

function docWith(nodes: SceneNode[], children?: Record<string, string[]>): Doc {
  const doc = emptyDoc()
  for (const n of nodes) doc.nodes[n.id] = n
  doc.childrenByParent = children ?? { [ROOT]: nodes.map((n) => n.id) }
  for (const [parent, kids] of Object.entries(doc.childrenByParent)) {
    for (const id of kids) {
      const node = doc.nodes[id]
      if (node) doc.nodes[id] = { ...node, parentId: parent === ROOT ? null : parent }
    }
  }
  return doc
}

describe('buildSvg', () => {
  it('exports a rect with inlined fill and stroke', () => {
    const doc = docWith([createRect({ id: 'r', x: 0, y: 0, width: 100, height: 50 })])
    expect(buildSvg(doc)).toContain('<rect x="0" y="0" width="100" height="50" rx="0" fill="#4C8DFF"')
  })

  it('exports stroke attributes inline', () => {
    const doc = docWith([
      createRect({
        id: 'r',
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        stroke: { color: '#FF0000', width: 2, opacity: 1, dash: [4, 2], cap: 'round', join: 'bevel' },
      }),
    ])
    const svg = buildSvg(doc)
    expect(svg).toContain('stroke="#FF0000"')
    expect(svg).toContain('stroke-width="2"')
    expect(svg).toContain('stroke-dasharray="4 2"')
    expect(svg).toContain('stroke-linecap="round"')
    expect(svg).toContain('stroke-linejoin="bevel"')
  })

  it('omits opacity attributes when they are 1', () => {
    const doc = docWith([createRect({ id: 'r', x: 0, y: 0 })])
    const svg = buildSvg(doc)
    expect(svg).not.toContain('opacity=')
    expect(svg).not.toContain('fill-opacity=')
  })

  it('exports rotation as a rotate transform around the center', () => {
    const doc = docWith([createRect({ id: 'r', x: 0, y: 0, width: 100, height: 50, rotation: 45 })])
    expect(buildSvg(doc)).toContain('transform="rotate(45 50 25)"')
  })

  it('exports groups as g and skips hidden nodes', () => {
    const doc = docWith(
      [
        createGroup({ id: 'g', x: 0, y: 0 }),
        createRect({ id: 'a', x: 0, y: 0 }),
        createRect({ id: 'h', x: 0, y: 0, visible: false }),
      ],
      { [ROOT]: ['g'], g: ['a', 'h'] },
    )
    const svg = buildSvg(doc)
    expect(svg).toContain('<g>')
    expect(svg).toContain('<rect')
    expect(svg.match(/<rect/g)).toHaveLength(1)
  })

  it('skips a hidden group entirely', () => {
    const doc = docWith(
      [createGroup({ id: 'g', x: 0, y: 0, visible: false }), createRect({ id: 'a', x: 0, y: 0 })],
      { [ROOT]: ['g'], g: ['a'] },
    )
    expect(buildSvg(doc)).not.toContain('<rect')
  })

  it('exports multi-line text as tspans with dy', () => {
    const doc = docWith([createText({ id: 't', x: 0, y: 0, text: 'A\nB' })])
    const svg = buildSvg(doc)
    expect(svg).toContain('<tspan x="0" dy="1em">B</tspan>')
    expect(svg).toContain('>A</tspan>')
  })

  it('exports text-anchor for alignment', () => {
    const doc = docWith([createText({ id: 't', x: 0, y: 0, text: 'X', align: 'center', autoWidth: false, width: 100 })])
    expect(buildSvg(doc)).toContain('text-anchor="middle"')
  })

  it('exports an ellipse', () => {
    const doc = docWith([createEllipse({ id: 'e', x: 10, y: 20, width: 40, height: 30 })])
    expect(buildSvg(doc)).toContain('<ellipse cx="30" cy="35" rx="20" ry="15"')
  })

  it('exports a line from its points offset by the node origin', () => {
    const doc = docWith([createLine({ id: 'l', x: 10, y: 20, points: [0, 0, 100, 40] })])
    expect(buildSvg(doc)).toContain('<line x1="10" y1="20" x2="110" y2="60"')
  })

  it('exports a path with d from its points offset by the node origin', () => {
    const doc = docWith([
      createPath({
        id: 'p',
        x: 5,
        y: 5,
        points: [
          { x: 0, y: 0, handleIn: null, handleOut: null },
          { x: 50, y: 50, handleIn: null, handleOut: null },
        ],
      }),
    ])
    expect(buildSvg(doc)).toContain('d="M 5 5 L 55 55"')
  })

  it('uses the selection bbox for the viewBox', () => {
    const doc = docWith([
      createRect({ id: 'a', x: 10, y: 20, width: 100, height: 50 }),
      createRect({ id: 'b', x: 500, y: 500, width: 10, height: 10 }),
    ])
    expect(buildSvg(doc, { ids: ['a'] })).toContain('viewBox="10 20 100 50"')
  })

  it('applies padding to the viewBox', () => {
    const doc = docWith([createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 })])
    expect(buildSvg(doc, { padding: 10 })).toContain('viewBox="-10 -10 120 70"')
  })

  it('uses the rotated bbox for the viewBox', () => {
    const doc = docWith([createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50, rotation: 90 })])
    expect(buildSvg(doc)).toContain('viewBox="25 -25 50 100"')
  })

  it('never emits editor metadata', () => {
    const doc = docWith([createRect({ id: 'a', x: 0, y: 0 })])
    const svg = buildSvg(doc)
    expect(svg).not.toContain('data-node-id')
    expect(svg).not.toContain('data-layer')
    expect(svg).not.toContain('pointer-events')
    expect(svg).not.toMatch(/translate\(-?\d/)
  })

  it('handles zero-size content without NaN in viewBox', () => {
    const doc = docWith([createRect({ id: 'z', x: 5, y: 5, width: 0, height: 0 })])
    const svg = buildSvg(doc)
    expect(svg).not.toContain('NaN')
    const m = svg.match(/viewBox="([^"]+)"/)!
    const [, , w, h] = m[1]!.split(' ').map(Number)
    expect(w).toBeGreaterThanOrEqual(1)
    expect(h).toBeGreaterThanOrEqual(1)
  })

  it('an empty document exports a minimal svg without NaN', () => {
    const svg = buildSvg(emptyDoc())
    expect(svg).toContain('<svg')
    expect(svg).not.toContain('NaN')
  })

  it('starts with the svg element and xmlns', () => {
    const svg = buildSvg(docWith([createRect({ id: 'a', x: 0, y: 0 })]))
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(svg.endsWith('</svg>')).toBe(true)
  })

  it('exports a connector as a line between its two endpoints', () => {
    const doc = docWith([
      createConnector({
        id: 'c',
        x: 0,
        y: 0,
        from: freeEnd({ x: 10, y: 20 }),
        to: freeEnd({ x: 110, y: 60 }),
      }),
    ])
    const svg = buildSvg(doc)
    expect(svg).toContain('<line x1="10" y1="20" x2="110" y2="60"')
    expect(svg).not.toContain('<polygon')
  })

  it('exports arrowheads at the ends the connector declares', () => {
    const doc = docWith([
      createConnector({
        id: 'c',
        x: 0,
        y: 0,
        from: freeEnd({ x: 0, y: 0 }),
        to: freeEnd({ x: 100, y: 0 }),
        arrow: 'both',
      }),
    ])
    const svg = buildSvg(doc)
    expect(svg.match(/<polygon/g)).toHaveLength(2)
    expect(svg).not.toContain('pointer-events')
  })

  it('exports the label inside a shape, centred and rotated with it', () => {
    const doc = docWith([
      createRect({
        id: 'a',
        x: 0,
        y: 0,
        width: 200,
        height: 100,
        label: { text: '标题', fontSize: 14, color: null },
      }),
    ])
    const svg = buildSvg(doc)
    expect(svg).toContain('text-anchor="middle"')
    expect(svg).toContain('>标题</tspan>')
    // The default fill is bright, so the label exports in black.
    expect(svg).toContain('fill="#000000"')
    expect(svg).not.toContain('pointer-events')
  })

  it('exports nothing extra for a shape without a label', () => {
    const svg = buildSvg(docWith([createRect({ id: 'a', x: 0, y: 0 })]))
    expect(svg).not.toContain('<text')
  })
})
