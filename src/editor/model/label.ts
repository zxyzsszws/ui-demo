import { wrapLines, type TextStyle } from './text'
import type { NodeLabel, SceneNode } from './types'

/** The font a shape's inner label is drawn with. */
export const LABEL_FONT = { fontFamily: 'Inter', fontWeight: 500, lineHeight: 1.3 }

/** The font size of a label created by double-clicking a shape. */
export const LABEL_FONT_SIZE = 14

/** An empty label: what a shape has before anything is typed into it. */
export const EMPTY_LABEL: NodeLabel = { text: '', fontSize: LABEL_FONT_SIZE, color: null }

/** Space kept between the label and the shape's edges, in world units. */
const PADDING = 6

/** Text colour on a shape without a fill, matching the canvas text default. */
const UNFILLED_COLOR = '#E6E6E6'

/** Perceived brightness of a #RRGGBB colour, from 0 (black) to 1 (white). */
function brightness(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!match) return 0
  const value = parseInt(match[1]!, 16)
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

/** The label's colour: its own, else black or white by contrast with the fill. */
export function labelColor(node: SceneNode, label: NodeLabel): string {
  if (label.color) return label.color
  if (!node.fill) return UNFILLED_COLOR
  return brightness(node.fill.color) > 0.5 ? '#000000' : '#FFFFFF'
}

export interface LabelLayout {
  /** The lines that fit in the shape, already wrapped. */
  lines: string[]
  lineHeight: number
  color: string
}

/**
 * Lay a label out inside the node box: wrapped to the inner width, centred
 * vertically, and clipped to the lines that fit. The shape never changes
 * size; text that does not fit is cut.
 */
export function layoutLabel(node: SceneNode, label: NodeLabel): LabelLayout {
  const style: TextStyle = {
    fontSize: label.fontSize,
    fontFamily: LABEL_FONT.fontFamily,
    fontWeight: LABEL_FONT.fontWeight,
    lineHeight: LABEL_FONT.lineHeight,
  }
  const maxWidth = Math.max(0, node.width - PADDING * 2)
  const wrapped = wrapLines(label.text.split('\n'), style, maxWidth)
  const lineHeight = label.fontSize * LABEL_FONT.lineHeight
  const fits = node.height > 0 ? Math.floor(node.height / lineHeight) : 0
  return {
    lines: wrapped.slice(0, Math.max(0, fits)),
    lineHeight,
    color: labelColor(node, label),
  }
}
