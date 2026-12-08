import { describe, expect, it } from 'vitest'
import { createNode, isNodeType, renderShape } from '@/editor/kinds'
import { createShape } from './factory'
import { SHAPE_NAMES, SHAPE_TYPES, isShapeType, shapePath } from './shapes'

describe('flowchart shapes', () => {
  it('offers the standard flowchart symbols', () => {
    expect(SHAPE_TYPES).toHaveLength(12)
    expect(new Set(SHAPE_TYPES).size).toBe(SHAPE_TYPES.length)
    for (const type of SHAPE_TYPES) {
      expect(isShapeType(type)).toBe(true)
      expect(isNodeType(type)).toBe(true)
      expect(SHAPE_NAMES[type]).toBeTruthy()
    }
    expect(isShapeType('rect')).toBe(false)
    expect(isShapeType('triangle')).toBe(false)
    expect(isShapeType(42)).toBe(false)
  })

  it('draws every shape as a closed path without NaN', () => {
    for (const type of SHAPE_TYPES) {
      const d = shapePath(type, 120, 80)
      expect(d).not.toContain('NaN')
      expect(d.startsWith('M ')).toBe(true)
      expect(d.endsWith('Z')).toBe(true)
    }
  })

  it('keeps every coordinate inside the shape box', () => {
    for (const type of SHAPE_TYPES) {
      const numbers = shapePath(type, 120, 80).match(/-?\d+(\.\d+)?/g)!.map(Number)
      expect(numbers.length).toBeGreaterThan(4)
      for (const value of numbers) {
        expect(Number.isFinite(value)).toBe(true)
        expect(value).toBeGreaterThan(-1)
        expect(value).toBeLessThan(121)
      }
    }
  })

  it('offsets the path into world space', () => {
    const local = shapePath('diamond', 100, 60)
    const world = shapePath('diamond', 100, 60, 10, 20)
    expect(world).not.toBe(local)
    // The top vertex sits at the centre of the box, moved by the origin.
    expect(world).toContain('M 60 20')
    expect(local).toContain('M 50 0')
  })

  it('creates a node per shape through the registry', () => {
    for (const type of SHAPE_TYPES) {
      const node = createShape(type, { x: 5, y: 6 })
      expect(node.type).toBe(type)
      expect(node.name).toBe(SHAPE_NAMES[type])
      expect(node.x).toBe(5)
      expect(node.y).toBe(6)
      expect(node.width).toBe(100)
      expect(node.height).toBe(100)
      expect(node.fill).toEqual({ type: 'solid', color: '#4C8DFF', opacity: 1 })
      expect(renderShape(node)?.type).toBe('path')
    }
  })

  it('builds a shape through the generic registry entry', () => {
    const node = createNode('diamond', { x: 0, y: 0 })
    expect(node).toMatchObject({ type: 'diamond', name: '菱形' })
    expect(renderShape(node)?.type).toBe('path')
  })
})
