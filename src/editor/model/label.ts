import { defaultMeasurer, type TextStyle, type TextMeasurer } from './text'
import type { Paint, Rect, SceneNode, TextLabel } from './types'

/** Line height for labels, relative to the font size. */
export const LABEL_LINE_HEIGHT = 1.2
/** Font used for labels; they have no family of their own. */
const LABEL_FONT = 'Inter'

/** Dark and light text colours picked for contrast against a fill. */
const DARK_TEXT = '#111111'
const LIGHT_TEXT = '#F5F5F5'

/** Relative luminance of a #RRGGBB colour, 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 1
  const n = parseInt(m[1]!, 16)
  const channel = (v: number): number => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

/**
 * The colour a label should use: the explicit one when given, otherwise black
 * or white chosen for contrast against the fill. No fill means the canvas
 * background, which is dark, so light text.
 */
export function labelColorFor(fill: Paint | null, explicit?: string): string {
  if (explicit && explicit !== 'auto') return explicit
  if (!fill) return LIGHT_TEXT
  return luminance(fill.color) > 0.45 ? DARK_TEXT : LIGHT_TEXT
}

function styleFor(label: TextLabel): TextStyle {
  return {
    fontSize: label.fontSize,
    fontFamily: LABEL_FONT,
    fontWeight: 400,
    lineHeight: LABEL_LINE_HEIGHT,
  }
}

/** Break one over-long word into chunks that each fit `maxWidth`. */
function breakWord(word: string, maxWidth: number, measure: (s: string) => number): string[] {
  const chunks: string[] = []
  let current = ''
  for (const ch of word) {
    if (current !== '' && measure(current + ch) > maxWidth) {
      chunks.push(current)
      current = ch
    } else {
      current += ch
    }
  }
  if (current !== '') chunks.push(current)
  return chunks
}

/**
 * The label's text split into the lines it draws, wrapped to `maxWidth`.
 * Lines break on spaces and keep words whole; a single word wider than the
 * box is broken by character so it never overflows the shape.
 */
export function labelLines(
  label: TextLabel,
  maxWidth: number,
  measurer: TextMeasurer = defaultMeasurer,
): string[] {
  if (label.text === '') return []
  const style = styleFor(label)
  const measure = (s: string): number => measurer([s], style).width

  const out: string[] = []
  for (const line of label.text.split('\n')) {
    if (line === '') {
      out.push('')
      continue
    }
    let current = ''
    for (const word of line.split(' ')) {
      const candidate = current === '' ? word : `${current} ${word}`
      if (current !== '' && measure(candidate) > maxWidth) {
        out.push(current)
        current = word
      } else {
        current = candidate
      }
    }
    // `current` now holds a run that did not fit after a break, or the tail.
    if (current !== '' && measure(current) > maxWidth) {
      const chunks = breakWord(current, maxWidth, measure)
      out.push(...chunks.slice(0, -1))
      current = chunks[chunks.length - 1] ?? ''
    }
    out.push(current)
  }
  return out
}

export interface LabelLayout {
  /** The wrapped lines, in draw order. */
  lines: string[]
  /** Distance between line centres. */
  lineHeight: number
  width: number
  height: number
  /** Centre of the text block, in the same space as the node box passed in. */
  x: number
  y: number
}

/**
 * Everything the three label consumers (canvas, inline editor, SVG export)
 * need: the wrapped lines and where the block sits. Passing a node whose
 * origin is 0,0 gives local space; the node's own origin gives world space.
 */
export function labelLayout(
  node: Pick<SceneNode, 'x' | 'y' | 'width' | 'height'>,
  label: TextLabel,
  measurer: TextMeasurer = defaultMeasurer,
): LabelLayout {
  const lines = labelLines(label, Math.max(node.width, label.fontSize), measurer)
  const m = measurer(lines, styleFor(label))
  return {
    lines,
    lineHeight: label.fontSize * LABEL_LINE_HEIGHT,
    width: m.width,
    height: m.height,
    x: node.x + node.width / 2,
    y: node.y + node.height / 2,
  }
}

/**
 * Where a label's text block sits: its centre in world coordinates and its
 * size. The block is centred in the node box; its width is the widest wrapped
 * line and its height is the line count times the line height.
 */
export function labelBox(
  node: Pick<SceneNode, 'x' | 'y' | 'width' | 'height'>,
  label: TextLabel,
  measurer: TextMeasurer = defaultMeasurer,
): Rect {
  if (label.text === '') {
    return {
      x: node.x + node.width / 2,
      y: node.y + node.height / 2,
      width: 0,
      height: 0,
    }
  }
  const { x, y, width, height } = labelLayout(node, label, measurer)
  return { x, y, width, height }
}

/**
 * The lines that fit inside the shape. A label never resizes its shape, so
 * text that would spill past the box is dropped line by line: a line whose
 * centre falls outside the box is not drawn. The block stays centred, so the
 * dropped lines are the outermost ones and the visible text stays in place.
 */
export function visibleLabelLines(
  node: Pick<SceneNode, 'x' | 'y' | 'width' | 'height'>,
  label: TextLabel,
  measurer: TextMeasurer = defaultMeasurer,
): { lines: string[]; firstLineY: number; lineHeight: number; x: number } {
  const layout = labelLayout(node, label, measurer)
  const firstLineY = layout.y - layout.height / 2 + layout.lineHeight / 2
  const top = node.y
  const bottom = node.y + node.height
  const kept: string[] = []
  layout.lines.forEach((line, i) => {
    const y = firstLineY + i * layout.lineHeight
    if (y >= top && y <= bottom) kept.push(line)
  })
  return { lines: kept, firstLineY, lineHeight: layout.lineHeight, x: layout.x }
}
