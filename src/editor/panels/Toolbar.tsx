import {
  Cursor,
  FlowArrow,
  PenNib,
  Rectangle,
  Circle as CircleIcon,
  Shapes,
  TextT,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { SHAPE_TYPES } from '@/editor/model/shapes'
import { useUIStore, type ToolKind } from '@/editor/store/uiStore'
import { ShapePalette } from './ShapePalette'

const TOOLS: { kind: ToolKind; label: string; Icon: typeof Cursor }[] = [
  { kind: 'select', label: '选择', Icon: Cursor },
  { kind: 'rect', label: '矩形', Icon: Rectangle },
  { kind: 'ellipse', label: '椭圆', Icon: CircleIcon },
  { kind: 'pen', label: '钢笔', Icon: PenNib },
  { kind: 'text', label: '文本', Icon: TextT },
  { kind: 'connector', label: '连线', Icon: FlowArrow },
]

/** The tools the shape palette hands over to the canvas. */
const SHAPE_TOOLS: ToolKind[] = [...SHAPE_TYPES]

/**
 * The vertical tool rail: the fixed tools plus the shape palette.
 *
 * The flowchart shapes live in a floating palette instead of the rail, so the
 * rail stays compact while the palette holds every shape in one grid. The
 * palette opens next to the shape button, right below the basic shapes.
 */
export function Toolbar() {
  const activeTool = useUIStore((s) => s.activeTool)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const shapesRef = useRef<HTMLDivElement>(null)

  // The palette closes on a click outside it or on Escape.
  useEffect(() => {
    if (!paletteOpen) return
    const onPointerDown = (e: PointerEvent): void => {
      if (!shapesRef.current?.contains(e.target as Node)) setPaletteOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPaletteOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [paletteOpen])

  const toolButton = ({ kind, label, Icon }: (typeof TOOLS)[number]) => (
    <button
      key={kind}
      type="button"
      className="tool-button"
      aria-label={label}
      title={label}
      aria-pressed={activeTool === kind}
      onClick={() => useUIStore.getState().setTool(kind)}
    >
      <Icon size={16} />
    </button>
  )

  return (
    <nav className="toolbar" data-testid="toolbar" aria-label="工具栏">
      {TOOLS.slice(0, 3).map(toolButton)}
      <div className="toolbar-shapes" ref={shapesRef}>
        <button
          type="button"
          className="tool-button"
          aria-label="形状"
          title="形状"
          aria-expanded={paletteOpen}
          aria-pressed={SHAPE_TOOLS.includes(activeTool)}
          onClick={() => setPaletteOpen((v) => !v)}
        >
          <Shapes size={16} />
        </button>
        {paletteOpen && <ShapePalette onPick={() => setPaletteOpen(false)} />}
      </div>
      {TOOLS.slice(3).map(toolButton)}
    </nav>
  )
}
