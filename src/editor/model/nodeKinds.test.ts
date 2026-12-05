import { beforeEach, describe, expect, it } from 'vitest'
import {
  createEllipse,
  createLine,
  createPath,
  createRect,
  createText,
  resetIdCounter,
} from './factory'
import {
  LEAF_TYPES,
  NODE_KINDS,
  NODE_TYPES,
  createNode,
  isNodeType,
  nodeGeometrySvg,
  scaleNodeExtras,
} from './nodeKinds'
import { emptyDoc } from './types'

/** Geometry for the kinds under test only needs their own node, not the document. */
const ctx = { doc: emptyDoc() }

beforeEach(() => {
  resetIdCounter()
})

describe('node kind registry', () => {
  it('defines every leaf type, so a new kind cannot be added without an entry', () => {
    expect([...LEAF_TYPES].sort()).toEqual(['connector', 'ellipse', 'line', 'path', 'rect', 'text'])
    for (const type of LEAF_TYPES) {
      expect(NODE_KINDS[type], `missing definition for ${type}`).toBeDefined()
      expect(NODE_KINDS[type].type).toBe(type)
    }
  })

  it('lists every node type, group included, for import validation', () => {
    expect([...NODE_TYPES].sort()).toEqual([
      'connector',
      'ellipse',
      'group',
      'line',
      'path',
      'rect',
      'text',
    ])
  })

  it('guards unknown type strings', () => {
    expect(isNodeType('rect')).toBe(true)
    expect(isNodeType('group')).toBe(true)
    expect(isNodeType('star')).toBe(false)
    expect(isNodeType(42)).toBe(false)
    expect(isNodeType(null)).toBe(false)
  })

  it('creates a node through the registry with the same result as the named factory', () => {
    const viaRegistry = createNode('rect', { id: 'r', x: 10, y: 20, width: 30, height: 40 })
    const viaFactory = createRect({ id: 'r', x: 10, y: 20, width: 30, height: 40 })
    expect(viaRegistry).toEqual(viaFactory)
  })

  it('dispatches creation to every kind', () => {
    expect(createNode('rect', { x: 0, y: 0 }).type).toBe('rect')
    expect(createNode('ellipse', { x: 0, y: 0 }).type).toBe('ellipse')
    expect(createNode('line', { x: 0, y: 0 }).type).toBe('line')
    expect(createNode('path', { x: 0, y: 0 }).type).toBe('path')
    expect(createNode('text', { x: 0, y: 0 }).type).toBe('text')
    expect(createNode('connector', { x: 0, y: 0 }).type).toBe('connector')
  })

  it('builds geometry attributes in world coordinates for every kind', () => {
    const at = { id: 'n', x: 100, y: 200, width: 50, height: 40 }
    expect(nodeGeometrySvg(createRect(at), ctx)).toContain('x="100" y="200" width="50" height="40"')
    expect(nodeGeometrySvg(createEllipse(at), ctx)).toContain('cx="125" cy="220" rx="25" ry="20"')
    expect(nodeGeometrySvg(createLine({ ...at, points: [0, 0, 50, 40] }), ctx)).toContain(
      'x1="100" y1="200" x2="150" y2="240"',
    )
    expect(
      nodeGeometrySvg(
        createPath({
          ...at,
          points: [
            { x: 0, y: 0, handleIn: null, handleOut: null },
            { x: 50, y: 40, handleIn: null, handleOut: null },
          ],
        }),
        ctx,
      ),
    ).toContain('d="M 100 200 L 150 240"')
    expect(nodeGeometrySvg(createText({ ...at, text: 'Hi' }), ctx)).toContain('font-size="16"')
  })

  it('names the element and any content each kind draws as', () => {
    expect(NODE_KINDS.rect.element).toBe('rect')
    expect(NODE_KINDS.text.element).toBe('text')
    // Only text has element content; the rest are empty self-closing elements.
    expect(NODE_KINDS.text.content?.(createText({ x: 0, y: 0, text: 'Hi' }))).toContain('>Hi</tspan>')
    expect(NODE_KINDS.rect.content).toBeUndefined()
  })

  it('scales the type-specific extras of a kind', () => {
    const rectPatch: Record<string, unknown> = {}
    scaleNodeExtras(createRect({ x: 0, y: 0, cornerRadius: 4 }), rectPatch, 2)
    expect(rectPatch.cornerRadius).toBe(8)

    const textPatch: Record<string, unknown> = {}
    scaleNodeExtras(createText({ x: 0, y: 0, fontSize: 10 }), textPatch, 3)
    expect(textPatch.fontSize).toBe(30)

    // A kind with no extras leaves the patch alone.
    const ellipsePatch: Record<string, unknown> = {}
    scaleNodeExtras(createEllipse({ x: 0, y: 0 }), ellipsePatch, 2)
    expect(ellipsePatch).toEqual({})
  })
})
