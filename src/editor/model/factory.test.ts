import {
  createEllipse,
  createGroup,
  createLine,
  createPath,
  createRect,
  createText,
} from './factory'
import { resetIdCounter } from './ids'

beforeEach(() => {
  resetIdCounter()
})

it('creates a rect with a unique id and default styling', () => {
  const a = createRect({ x: 0, y: 0 })
  const b = createRect({ x: 0, y: 0 })
  expect(a.id).not.toBe(b.id)
  expect(a.type).toBe('rect')
  expect(a.name).toBe('矩形')
  expect(a.fill).toEqual({ type: 'solid', color: '#4C8DFF', opacity: 1 })
  expect(a.stroke).toBeNull()
  expect(a.cornerRadius).toBe(0)
})

it('applies overrides after defaults', () => {
  const r = createRect({ x: 10, y: 20, width: 40, height: 30, cornerRadius: 8, name: '卡片' })
  expect(r).toMatchObject({ x: 10, y: 20, width: 40, height: 30, cornerRadius: 8, name: '卡片' })
})

it('creates each shape type with its own defaults', () => {
  expect(createEllipse({ x: 0, y: 0 })).toMatchObject({ type: 'ellipse', name: '椭圆' })
  expect(createLine({ x: 0, y: 0 })).toMatchObject({ type: 'line', name: '直线', fill: null })
  expect(createPath({ x: 0, y: 0 })).toMatchObject({
    type: 'path',
    name: '路径',
    points: [],
    closed: false,
  })
  expect(createText({ x: 0, y: 0 })).toMatchObject({ type: 'text', name: '文本', autoWidth: true })
  expect(createGroup({ x: 0, y: 0 })).toMatchObject({
    type: 'group',
    name: '组',
    fill: null,
    stroke: null,
  })
})
