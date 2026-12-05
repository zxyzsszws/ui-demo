import type { TextNode } from './types'

export interface TextStyle {
  fontSize: number
  fontFamily: string
  fontWeight: number
  lineHeight: number
  maxWidth?: number
}

export type TextMeasurer = (lines: string[], style: TextStyle) => { width: number; height: number }

/** Fallback character width when no canvas context exists (jsdom, SSR). */
const EST_CHAR = 0.6

let ctx: CanvasRenderingContext2D | null | undefined

function context(): CanvasRenderingContext2D | null {
  if (ctx !== undefined) return ctx
  try {
    ctx = document.createElement('canvas').getContext('2d')
  } catch {
    ctx = null
  }
  return ctx
}

/** The width of one line, measured with canvas 2d when it is available. */
function measureWidth(s: string, style: TextStyle): number {
  const c = context()
  if (!c) return s.length * style.fontSize * EST_CHAR
  c.font = `${style.fontWeight} ${style.fontSize}px ${style.fontFamily}`
  return c.measureText(s).width
}

/** Split lines at maxWidth, breaking long words character by character. */
function wrap(lines: string[], maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = []
  for (const line of lines) {
    if (line === '') {
      out.push('')
      continue
    }
    let current = ''
    for (const ch of line) {
      if (current !== '' && measure(current + ch) > maxWidth) {
        out.push(current)
        current = ch
      } else {
        current += ch
      }
    }
    out.push(current)
  }
  return out
}

/** Wrap `lines` to `maxWidth`, measured the way text nodes are measured. */
export function wrapLines(lines: string[], style: TextStyle, maxWidth: number): string[] {
  return wrap(lines, maxWidth, (s) => measureWidth(s, style))
}

/**
 * Measure text with canvas 2d when available, falling back to a character
 * width estimate (0.6 × fontSize) so tests and SSR never crash. Height is
 * always line count × fontSize × lineHeight.
 */
export const defaultMeasurer: TextMeasurer = (lines, style) => {
  const measure = (s: string): number => measureWidth(s, style)
  const laid = style.maxWidth !== undefined ? wrap(lines, style.maxWidth, measure) : lines
  const longest = Math.max(0, ...laid.map(measure))
  return {
    width: longest,
    height: laid.length * style.fontSize * style.lineHeight,
  }
}

/**
 * The node's box from its content: auto-width grows with the text, fixed
 * width keeps the node's width and only the height follows the content.
 * Empty text keeps a caret-sized box (half the font size) instead of zero.
 */
export function measureNode(node: TextNode, measurer: TextMeasurer = defaultMeasurer): { width: number; height: number } {
  const style: TextStyle = {
    fontSize: node.fontSize,
    fontFamily: node.fontFamily,
    fontWeight: node.fontWeight,
    lineHeight: node.lineHeight,
    maxWidth: node.autoWidth ? undefined : node.width,
  }
  const m = measurer(node.text.split('\n'), style)
  return {
    width: node.autoWidth ? Math.max(m.width, node.fontSize * 0.5) : node.width,
    height: Math.max(m.height, node.fontSize * node.lineHeight),
  }
}
