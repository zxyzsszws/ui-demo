import {
  AlignBottom,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignLeft,
  AlignRight,
  AlignTop,
  ArrowsOutLineHorizontal,
  ArrowsOutLineVertical,
} from '@phosphor-icons/react'
import { alignNodes, distributeNodes, type AlignEdge } from '@/editor/ops/align'
import { useSelectionStore } from '@/editor/store/selectionStore'

const ALIGN_BUTTONS: { edge: AlignEdge; label: string; Icon: typeof AlignLeft }[] = [
  { edge: 'left', label: '左对齐', Icon: AlignLeft },
  { edge: 'hcenter', label: '水平居中对齐', Icon: AlignCenterHorizontal },
  { edge: 'right', label: '右对齐', Icon: AlignRight },
  { edge: 'top', label: '顶对齐', Icon: AlignTop },
  { edge: 'vcenter', label: '垂直居中对齐', Icon: AlignCenterVertical },
  { edge: 'bottom', label: '底对齐', Icon: AlignBottom },
]

/** Align (≥2 selected) and distribute (≥3 selected) actions for the selection. */
export function AlignBar() {
  const selectedIds = useSelectionStore((s) => s.selectedIds)
  const canAlign = selectedIds.length >= 2
  const canDistribute = selectedIds.length >= 3

  return (
    <div className="align-bar" role="group" aria-label="对齐与分布">
      {ALIGN_BUTTONS.map(({ edge, label, Icon }) => (
        <button
          key={edge}
          type="button"
          aria-label={label}
          title={label}
          disabled={!canAlign}
          onClick={() => alignNodes(selectedIds, edge)}
        >
          <Icon size={16} />
        </button>
      ))}
      <button
        type="button"
        aria-label="水平等距分布"
        title="水平等距分布"
        disabled={!canDistribute}
        onClick={() => distributeNodes(selectedIds, 'h')}
      >
        <ArrowsOutLineHorizontal size={16} />
      </button>
      <button
        type="button"
        aria-label="垂直等距分布"
        title="垂直等距分布"
        disabled={!canDistribute}
        onClick={() => distributeNodes(selectedIds, 'v')}
      >
        <ArrowsOutLineVertical size={16} />
      </button>
    </div>
  )
}
