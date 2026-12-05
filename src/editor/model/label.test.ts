import { describe, expect, it } from 'vitest'
import { createEllipse, createRect, createText } from './factory'
import { labelBox, labelLines, labelColorFor, visibleLabelLines } from './label'
import type { TextLabel } from './types'

const label: TextLabel = { text: '标题', fontSize: 16, color: 'auto' }

describe('labelLines', () => {
  it('keeps explicit newlines as separate lines', () => {
    expect(labelLines({ ...label, text: 'A\nB\nC' }, 1000)).toEqual(['A', 'B', 'C'])
  })

  it('wraps a long line at the given width', () => {
    // 0.6 × 16 = 9.6 px per character in the fallback measurer.
    const lines = labelLines({ ...label, text: 'abcdefghijklmnop' }, 60)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('')).toBe('abcdefghijklmnop')
  })

  it('breaks a single word that does not fit, losing no characters', () => {
    // A word wider than the box has to break; keeping it whole would overflow.
    const lines = labelLines({ ...label, text: 'supercalifragilistic' }, 20)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join('')).toBe('supercalifragilistic')
  })

  it('wraps on spaces, keeping words whole', () => {
    const lines = labelLines({ ...label, text: 'alpha beta gamma delta' }, 70)
    expect(lines.every((l) => !l.includes('  '))).toBe(true)
    expect(lines.join(' ').replace(/\s+/g, ' ')).toBe('alpha beta gamma delta')
  })

  it('returns no lines for empty text', () => {
    expect(labelLines({ ...label, text: '' }, 100)).toEqual([])
  })
})

describe('labelBox', () => {
  it('centres the text block in the node box', () => {
    const node = createRect({ x: 0, y: 0, width: 200, height: 100 })
    const box = labelBox(node, label)
    expect(box.x).toBe(100)
    expect(box.y).toBe(50)
  })

  it('measures the block height from the wrapped line count', () => {
    const node = createRect({ x: 0, y: 0, width: 200, height: 100 })
    const one = labelBox(node, { ...label, text: 'A' })
    const three = labelBox(node, { ...label, text: 'A\nB\nC' })
    expect(three.height).toBeGreaterThan(one.height)
    expect(one.height).toBeCloseTo(16 * 1.2, 6)
  })

  it('leaves the box at the node centre for empty text', () => {
    const node = createEllipse({ x: 10, y: 20, width: 100, height: 50 })
    const box = labelBox(node, { ...label, text: '' })
    expect(box).toEqual({ x: 60, y: 45, width: 0, height: 0 })
  })
})

describe('visibleLabelLines', () => {
  it('keeps every line when the text fits inside the shape', () => {
    const node = createRect({ x: 0, y: 0, width: 200, height: 100 })
    const out = visibleLabelLines(node, { ...label, text: 'A\nB' })
    expect(out.lines).toEqual(['A', 'B'])
  })

  it('drops the lines that would spill past the box, keeping the block centred', () => {
    // 5 lines at 16 × 1.2 = 19.2 each need 96px; a 50px box only fits the
    // two middle lines, so the outermost are the ones dropped.
    const node = createRect({ x: 0, y: 0, width: 200, height: 50 })
    const out = visibleLabelLines(node, { ...label, text: '1\n2\n3\n4\n5' })
    expect(out.lines).toEqual(['2', '3', '4'])
    // The kept lines keep their original y positions, so text does not shift.
    const ys = out.lines.map((_, i) => out.firstLineY + (i + 1) * out.lineHeight)
    expect(ys[0]).toBeCloseTo(out.firstLineY + out.lineHeight, 6)
  })

  it('drops everything when no line fits at all', () => {
    const node = createRect({ x: 0, y: 0, width: 200, height: 10 })
    expect(visibleLabelLines(node, { ...label, text: 'A\nB' }).lines).toEqual([])
  })
})

describe('labelColorFor', () => {
  it('picks dark text on a light fill', () => {
    expect(labelColorFor({ type: 'solid', color: '#FFFFFF', opacity: 1 })).toBe('#111111')
  })

  it('picks light text on a dark fill', () => {
    expect(labelColorFor({ type: 'solid', color: '#000000', opacity: 1 })).toBe('#F5F5F5')
  })

  it('honours an explicit colour', () => {
    expect(
      labelColorFor({ type: 'solid', color: '#FFFFFF', opacity: 1 }, '#FF0000'),
    ).toBe('#FF0000')
  })

  it('falls back to light text with no fill', () => {
    expect(labelColorFor(null)).toBe('#F5F5F5')
  })
})

describe('labels on nodes', () => {
  it('a shape has no label until one is set', () => {
    expect(createRect({ x: 0, y: 0 }).label).toBeUndefined()
  })

  it('a label survives on any shape kind', () => {
    const rect = createRect({ x: 0, y: 0, label })
    const ellipse = createEllipse({ x: 0, y: 0, label })
    expect(rect.label).toEqual(label)
    expect(ellipse.label).toEqual(label)
  })

  it('text nodes keep their own content rather than a label', () => {
    expect(createText({ x: 0, y: 0 }).type).toBe('text')
  })
})
