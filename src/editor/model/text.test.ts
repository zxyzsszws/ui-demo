import { describe, expect, it } from 'vitest'
import { createText } from './factory'
import { defaultMeasurer, measureNode, type TextMeasurer } from './text'

/** Every character is 10px wide; wrapping happens at maxWidth. */
const fake: TextMeasurer = (lines, style) => {
  const out: string[] = []
  for (const line of lines) {
    if (style.maxWidth === undefined) {
      out.push(line)
      continue
    }
    const perLine = Math.max(1, Math.floor(style.maxWidth / 10))
    for (let i = 0; i < line.length; i += perLine) out.push(line.slice(i, i + perLine))
    if (line.length === 0) out.push('')
  }
  const longest = Math.max(0, ...out.map((l) => l.length * 10))
  return { width: longest, height: out.length * style.fontSize * style.lineHeight }
}

describe('measureNode', () => {
  it('auto-width text grows with content', () => {
    const n = createText({ x: 0, y: 0, text: 'abc', autoWidth: true })
    expect(measureNode(n, fake).width).toBe(30)
    const longer = { ...n, text: 'abcdef' }
    expect(measureNode(longer, fake).width).toBe(60)
  })

  it('fixed-width text keeps its width and wraps', () => {
    const n = createText({ x: 0, y: 0, text: 'abcdefgh', autoWidth: false, width: 40 })
    const m = measureNode(n, fake)
    expect(m.width).toBe(40)
    // 8 chars at 10px into 40px lines → 2 lines
    expect(m.height).toBe(2 * n.fontSize * n.lineHeight)
  })

  it('height is the line count times line height', () => {
    const n = createText({ x: 0, y: 0, text: 'a\nb\nc', fontSize: 20, lineHeight: 1.2 })
    expect(measureNode(n, fake).height).toBe(72)
  })

  it('empty text keeps a caret-sized box instead of zero', () => {
    const n = createText({ x: 0, y: 0, text: '', fontSize: 16 })
    const m = measureNode(n, fake)
    expect(m.width).toBeGreaterThanOrEqual(16 * 0.5)
    expect(m.height).toBeGreaterThan(0)
  })

  it('auto-width uses the longest line', () => {
    const n = createText({ x: 0, y: 0, text: 'a\nabcd\nab' })
    expect(measureNode(n, fake).width).toBe(40)
  })
})

describe('defaultMeasurer', () => {
  it('falls back to character estimation without a canvas context', () => {
    // jsdom has no 2d context; the fallback estimates 0.6 × fontSize per char.
    const m = defaultMeasurer(['abc'], {
      fontSize: 10,
      fontFamily: 'Inter',
      fontWeight: 400,
      lineHeight: 1.5,
    })
    expect(m.width).toBeCloseTo(18, 6)
    expect(m.height).toBeCloseTo(15, 6)
  })

  it('wraps at maxWidth in the fallback', () => {
    const m = defaultMeasurer(['aaaaaaaaaa'], {
      fontSize: 10,
      fontFamily: 'Inter',
      fontWeight: 400,
      lineHeight: 1,
      maxWidth: 30,
    })
    // 6px per char → 5 chars per line → 2 lines
    expect(m.height).toBe(20)
  })

  it('keeps explicit newlines', () => {
    const m = defaultMeasurer(['a', 'b', 'c'], {
      fontSize: 10,
      fontFamily: 'Inter',
      fontWeight: 400,
      lineHeight: 2,
    })
    expect(m.height).toBe(60)
  })
})
