import { describe, expect, it } from 'vitest'
import {
  KINDS,
  NODE_TYPES,
  createNode,
  isContainer,
  isNodeType,
  nodeToSvg,
  renderShape,
  scaleNodeExtras,
} from './kinds'
import { createGroup, createRect, createText } from './model/factory'
import { ROOT, emptyDoc } from './model/types'

describe('node kind registry', () => {
  it('lists every node type exactly once', () => {
    expect([...NODE_TYPES].sort()).toEqual([
      'card',
      'connector',
      'cylinder',
      'diamond',
      'display',
      'document',
      'ellipse',
      'group',
      'hexagon',
      'line',
      'manualInput',
      'parallelogram',
      'path',
      'prepare',
      'rect',
      'roundRect',
      'storage',
      'text',
      'trapezoid',
    ])
    expect(new Set(NODE_TYPES).size).toBe(NODE_TYPES.length)
  })

  it('recognises registered types and rejects anything else', () => {
    expect(isNodeType('rect')).toBe(true)
    expect(isNodeType('connector')).toBe(true)
    expect(isNodeType('triangle')).toBe(false)
    expect(isNodeType(42)).toBe(false)
    expect(isNodeType(null)).toBe(false)
  })

  it('builds a node through the registry with the kind defaults', () => {
    const node = createNode('rect', { x: 10, y: 20 })
    expect(node).toMatchObject({ type: 'rect', name: '矩形', x: 10, y: 20, cornerRadius: 0 })
  })

  it('renders a shape per kind and nothing for a container', () => {
    expect(renderShape(createRect({ x: 0, y: 0 }))?.type).toBe('rect')
    expect(renderShape(createText({ x: 0, y: 0 }))?.type).toBe('text')
    expect(renderShape(createGroup({ x: 0, y: 0 }))).toBeNull()
    expect(isContainer(createGroup({ x: 0, y: 0 }))).toBe(true)
    expect(isContainer(createRect({ x: 0, y: 0 }))).toBe(false)
  })

  it('exports markup per kind and nothing for a hidden node', () => {
    const doc = emptyDoc()
    const visible = createRect({ id: 'a', x: 0, y: 0, width: 10, height: 10 })
    const hidden = createRect({ id: 'b', x: 0, y: 0, visible: false })
    doc.nodes[visible.id] = visible
    doc.nodes[hidden.id] = hidden
    expect(nodeToSvg(doc, visible)).toContain('<rect x="0" y="0"')
    expect(nodeToSvg(doc, hidden)).toBe('')
  })

  it('scales only the extras a kind declares', () => {
    const rect = createRect({ x: 0, y: 0, cornerRadius: 8 })
    const rectPatch: Record<string, unknown> = {}
    scaleNodeExtras(rect, rectPatch, 2)
    expect(rectPatch).toEqual({ cornerRadius: 16 })

    const text = createText({ x: 0, y: 0, fontSize: 12 })
    const textPatch: Record<string, unknown> = {}
    scaleNodeExtras(text, textPatch, 0.5)
    expect(textPatch).toEqual({ fontSize: 6 })

    const group = createGroup({ x: 0, y: 0 })
    const groupPatch: Record<string, unknown> = {}
    scaleNodeExtras(group, groupPatch, 2)
    expect(groupPatch).toEqual({})
  })

  it('gives every registered kind the same shape of definition', () => {
    for (const type of NODE_TYPES) {
      const kind = KINDS[type]
      expect(kind.type).toBe(type)
      expect(typeof kind.create).toBe('function')
      expect(typeof kind.render).toBe('function')
      expect(typeof kind.toSvg).toBe('function')
    }
  })

  it('exports a group as a g holding the markup of its visible children', () => {
    const doc = emptyDoc()
    const group = createGroup({ id: 'g', x: 0, y: 0 })
    const child = createRect({ id: 'a', x: 0, y: 0 })
    doc.nodes[group.id] = group
    doc.nodes[child.id] = { ...child, parentId: group.id }
    doc.childrenByParent = { [ROOT]: [group.id], [group.id]: [child.id] }
    expect(nodeToSvg(doc, group)).toBe('<g><rect x="0" y="0" width="100" height="100" rx="0" fill="#4C8DFF"/></g>')
  })
})
