import {
  Cursor,
  Hand,
  LineSegment,
  PenNib,
  Rectangle,
  Circle as CircleIcon,
  TextT,
  LinkSimpleHorizontal,
} from '@phosphor-icons/react'
import { useUIStore, type ToolKind } from '@/editor/store/uiStore'

const TOOLS: { kind: ToolKind; label: string; Icon: typeof Cursor }[] = [
  { kind: 'select', label: '选择', Icon: Cursor },
  { kind: 'rect', label: '矩形', Icon: Rectangle },
  { kind: 'ellipse', label: '椭圆', Icon: CircleIcon },
  { kind: 'line', label: '直线', Icon: LineSegment },
  { kind: 'pen', label: '钢笔', Icon: PenNib },
  { kind: 'text', label: '文本', Icon: TextT },
  { kind: 'connector', label: '连线', Icon: LinkSimpleHorizontal },
  { kind: 'hand', label: '手型', Icon: Hand },
]

/** The vertical tool rail: one button per tool, with pressed state and Chinese labels. */
export function Toolbar() {
  const activeTool = useUIStore((s) => s.activeTool)
  return (
    <nav className="toolbar" data-testid="toolbar" aria-label="工具栏">
      {TOOLS.map(({ kind, label, Icon }) => (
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
      ))}
    </nav>
  )
}
