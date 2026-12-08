import { useMemo } from 'react'
import { createNode, renderShape } from '@/editor/kinds'
import { SHAPE_NAMES } from '@/editor/model/shapes'
import type { ShapeType } from '@/editor/model/types'
import { useUIStore } from '@/editor/store/uiStore'

/** The shapes grouped the way the palette lists them. */
const GROUPS: { title: string; types: ShapeType[] }[] = [
  {
    title: '流程',
    types: ['roundRect', 'diamond', 'parallelogram', 'trapezoid', 'hexagon', 'prepare'],
  },
  {
    title: '数据与存储',
    types: ['cylinder', 'document', 'card', 'manualInput', 'storage', 'display'],
  },
]

/**
 * The shape's own outline, drawn small as the palette's icon.
 *
 * The glyph comes from the kind registry, so it is the very shape a click
 * creates and never drifts from it.
 */
function ShapeGlyph({ type }: { type: ShapeType }) {
  const node = useMemo(
    () => createNode(type, { x: 0, y: 0, width: 28, height: 20 }),
    [type],
  )
  return (
    <svg className="shape-glyph" viewBox="0 0 28 20" aria-hidden="true" focusable="false">
      {renderShape(node)}
    </svg>
  )
}

export interface ShapePaletteProps {
  /** Called after a shape is picked, so the host can close the palette. */
  onPick: () => void
}

/** The floating palette of flowchart shapes, grouped by purpose. */
export function ShapePalette({ onPick }: ShapePaletteProps) {
  const activeTool = useUIStore((s) => s.activeTool)
  return (
    <div className="shape-palette" role="group" aria-label="流程图形状">
      {GROUPS.map((group) => (
        <div key={group.title} className="shape-palette-group">
          <p className="shape-palette-title">{group.title}</p>
          <div className="shape-palette-grid">
            {group.types.map((type) => (
              <button
                key={type}
                type="button"
                className="shape-item"
                aria-pressed={activeTool === type}
                onClick={() => {
                  useUIStore.getState().setTool(type)
                  onPick()
                }}
              >
                <ShapeGlyph type={type} />
                <span>{SHAPE_NAMES[type]}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
