import { describe, expect, it } from 'vitest'
import { createPath, createRect } from './factory'
import { EMPTY_LABEL, LABEL_FONT_SIZE, labelColor, layoutLabel } from './label'
import type { NodeLabel } from './types'

const label = (over: Partial<NodeLabel> = {}): NodeLabel => ({ ...EMPTY_LABEL, ...over })

/** jsdom has no canvas context, so text measures 0.6 × fontSize per character. */
const box = (width: number, height: number) => createRect({ x: 0, y: 0, width, height })

describe('labelColor', () => {
  it('picks black on a light fill and white on a dark one', () => {
    expect(labelColor(createRect({ x: 0, y: 0, fill: { type: 'solid', color: '#FFFFFF', opacity: 1 } }), label())).toBe('#000000')
    expect(labelColor(createRect({ x: 0, y: 0, fill: { type: 'solid', color: '#101010', opacity: 1 } }), label())).toBe('#FFFFFF')
  })

  it('uses the shape-free default on a shape without a fill', () => {
    expect(labelColor(createRect({ x: 0, y: 0, fill: null }), label())).toBe('#E6E6E6')
  })

  it('prefers the colour the label sets itself', () => {
    const node = createRect({ x: 0, y: 0 })
    expect(labelColor(node, label({ color: '#FF0000' }))).toBe('#FF0000')
  })
})

describe('layoutLabel', () => {
  it('keeps a short label on one line', () => {
    const layout = layoutLabel(box(200, 100), label({ text: 'hi' }))
    expect(layout.lines).toEqual(['hi'])
    expect(layout.lineHeight).toBeCloseTo(LABEL_FONT_SIZE * 1.3, 6)
  })

  it('wraps to the inner width of the shape', () => {
    // 14px font → 8.4px per char; a 100px box leaves 88px → 10 chars per line.
    const layout = layoutLabel(box(100, 100), label({ text: 'abcdefghijklmno' }))
    expect(layout.lines).toEqual(['abcdefghij', 'klmno'])
  })

  it('keeps explicit newlines', () => {
    expect(layoutLabel(box(200, 100), label({ text: 'a\nb' })).lines).toEqual(['a', 'b'])
  })

  it('clips the lines that do not fit the height', () => {
    // 100px tall, line height 18.2 → five lines fit.
    const layout = layoutLabel(box(200, 100), label({ text: 'a\nb\nc\nd\ne\nf\ng' }))
    expect(layout.lines).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('draws nothing in a shape too short for one line', () => {
    expect(layoutLabel(box(200, 10), label({ text: 'hi' })).lines).toEqual([])
  })

  it('never changes the node size', () => {
    const node = box(100, 50)
    layoutLabel(node, label({ text: 'a very long label that will not fit' }))
    expect(node).toMatchObject({ width: 100, height: 50 })
  })

  it('lays a label out in any labelable shape', () => {
    const path = createPath({
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      points: [
        { x: 0, y: 0, handleIn: null, handleOut: null },
        { x: 200, y: 100, handleIn: null, handleOut: null },
      ],
    })
    expect(layoutLabel(path, label({ text: 'hi' })).lines).toEqual(['hi'])
  })
})
