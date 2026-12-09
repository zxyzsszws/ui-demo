import type { ShapeType } from './types'

/**
 * The flowchart shapes the palette offers, in the order they are listed.
 *
 * These are the standard flowchart symbols: the ones a process diagram needs
 * for its decisions, its data and its stored records.
 */
export const SHAPE_TYPES = [
  'roundRect',
  'diamond',
  'parallelogram',
  'trapezoid',
  'hexagon',
  'prepare',
  'cylinder',
  'document',
  'card',
  'manualInput',
  'storage',
  'display',
] as const satisfies readonly ShapeType[]

/** The Chinese name of each shape; also the default name of a new node. */
export const SHAPE_NAMES: Record<ShapeType, string> = {
  roundRect: '圆角矩形',
  diamond: '菱形',
  parallelogram: '平行四边形',
  trapezoid: '梯形',
  hexagon: '六边形',
  prepare: '准备',
  cylinder: '圆柱',
  document: '文档',
  card: '卡片',
  manualInput: '手动输入',
  storage: '存储',
  display: '显示',
}

/** Whether a value names one of the flowchart shapes. */
export function isShapeType(v: unknown): v is ShapeType {
  return typeof v === 'string' && (SHAPE_TYPES as readonly string[]).includes(v)
}

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/**
 * The outline of a flowchart shape, as SVG path data.
 *
 * The path is drawn in the node's local space, with the origin at the box's
 * top-left corner. `ox` and `oy` shift every coordinate, so the same builder
 * produces both the canvas geometry and the world-space SVG export.
 *
 * Every command is absolute, which keeps the exported path free of
 * transforms and lets the shape rotate around the node's own centre.
 */
export function shapePath(
  type: ShapeType,
  width: number,
  height: number,
  ox = 0,
  oy = 0,
): string {
  const right = ox + width
  const bottom = oy + height
  switch (type) {
    // 起止：两端为半圆的矩形。
    case 'roundRect': {
      const r = Math.min(width, height) / 2
      const x1 = ox + r
      const x2 = right - r
      const y1 = oy + r
      const y2 = bottom - r
      return [
        `M ${n(x1)} ${n(oy)}`,
        `L ${n(x2)} ${n(oy)}`,
        `A ${n(r)} ${n(r)} 0 0 1 ${n(right)} ${n(y1)}`,
        `L ${n(right)} ${n(y2)}`,
        `A ${n(r)} ${n(r)} 0 0 1 ${n(x2)} ${n(bottom)}`,
        `L ${n(x1)} ${n(bottom)}`,
        `A ${n(r)} ${n(r)} 0 0 1 ${n(ox)} ${n(y2)}`,
        `L ${n(ox)} ${n(y1)}`,
        `A ${n(r)} ${n(r)} 0 0 1 ${n(x1)} ${n(oy)}`,
        'Z',
      ].join(' ')
    }
    // 判断：菱形。
    case 'diamond': {
      const cx = ox + width / 2
      const cy = oy + height / 2
      return `M ${n(cx)} ${n(oy)} L ${n(right)} ${n(cy)} L ${n(cx)} ${n(bottom)} L ${n(ox)} ${n(cy)} Z`
    }
    // 输入输出：平行四边形。
    case 'parallelogram': {
      const skew = Math.min(Math.min(width, height) * 0.25, 40)
      return `M ${n(ox + skew)} ${n(oy)} L ${n(right)} ${n(oy)} L ${n(right - skew)} ${n(bottom)} L ${n(ox)} ${n(bottom)} Z`
    }
    // 手动操作：上窄下宽的梯形。
    case 'trapezoid': {
      const inset = width * 0.15
      return `M ${n(ox + inset)} ${n(oy)} L ${n(right - inset)} ${n(oy)} L ${n(right)} ${n(bottom)} L ${n(ox)} ${n(bottom)} Z`
    }
    // 准备：左右尖出的六边形。
    case 'hexagon': {
      const cut = width * 0.2
      const cy = oy + height / 2
      return `M ${n(ox + cut)} ${n(oy)} L ${n(right - cut)} ${n(oy)} L ${n(right)} ${n(cy)} L ${n(right - cut)} ${n(bottom)} L ${n(ox + cut)} ${n(bottom)} L ${n(ox)} ${n(cy)} Z`
    }
    // 准备（不等边）：左边为直边的六边形。
    case 'prepare': {
      const cut = width * 0.6
      const notch = height * 0.28
      return `M ${n(ox)} ${n(oy)} L ${n(ox + cut)} ${n(oy)} L ${n(right)} ${n(oy + notch)} L ${n(right)} ${n(bottom - notch)} L ${n(ox + cut)} ${n(bottom)} L ${n(ox)} ${n(bottom)} Z`
    }
    // 数据库：上下为椭圆弧的圆柱。
    case 'cylinder': {
      const rx = width / 2
      const ry = Math.min(height * 0.18, 16)
      return `M ${n(ox)} ${n(oy + ry)} A ${n(rx)} ${n(ry)} 0 0 1 ${n(right)} ${n(oy + ry)} L ${n(right)} ${n(bottom - ry)} A ${n(rx)} ${n(ry)} 0 0 1 ${n(ox)} ${n(bottom - ry)} Z`
    }
    // 文档：下边缘为波浪的矩形。
    case 'document': {
      const amp = Math.min(Math.min(width, height) * 0.15, 24)
      return `M ${n(ox)} ${n(oy)} L ${n(right)} ${n(oy)} L ${n(right)} ${n(bottom)} Q ${n(ox + width / 2)} ${n(bottom - amp * 2)} ${n(ox)} ${n(bottom)} Z`
    }
    // 卡片：右上角折角的矩形。
    case 'card': {
      const fold = Math.min(Math.min(width, height) * 0.28, 32)
      return `M ${n(ox)} ${n(oy)} L ${n(right - fold)} ${n(oy)} L ${n(right)} ${n(oy + fold)} L ${n(right)} ${n(bottom)} L ${n(ox)} ${n(bottom)} Z`
    }
    // 手动输入：左边斜切的矩形。
    case 'manualInput': {
      const cut = Math.min(Math.min(width, height) * 0.25, 40)
      return `M ${n(ox + cut)} ${n(oy)} L ${n(right)} ${n(oy)} L ${n(right)} ${n(bottom)} L ${n(ox)} ${n(bottom)} Z`
    }
    // 存储：分成上下两格、中间留缝的矩形。
    case 'storage': {
      const band = height * 0.72
      const gap = height * 0.06
      return [
        `M ${n(ox)} ${n(oy)} L ${n(right)} ${n(oy)} L ${n(right)} ${n(oy + band)} L ${n(ox)} ${n(oy + band)} Z`,
        `M ${n(ox)} ${n(oy + band + gap)} L ${n(right)} ${n(oy + band + gap)} L ${n(right)} ${n(bottom)} L ${n(ox)} ${n(bottom)} Z`,
      ].join(' ')
    }
    // 显示：上边缘为波浪的矩形。
    case 'display': {
      const amp = Math.min(height * 0.12, 10)
      return [
        `M ${n(ox)} ${n(oy + amp)}`,
        `Q ${n(ox + width / 4)} ${n(oy)} ${n(ox + width / 2)} ${n(oy + amp)}`,
        `Q ${n(ox + (width * 3) / 4)} ${n(oy + amp * 2)} ${n(right)} ${n(oy + amp)}`,
        `L ${n(right)} ${n(bottom)}`,
        `L ${n(ox)} ${n(bottom)}`,
        'Z',
      ].join(' ')
    }
  }
}