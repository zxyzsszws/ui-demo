import { bboxOf, unionRects } from '@/editor/model/geometry'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/**
 * Selection decoration, drawn in world space inside the overlay layer.
 *
 * One outline per selected node (its axis-aligned bounding box) and, for a
 * selection of two or more, one box around them all. A marquee in progress is
 * drawn as well. Stroke widths are divided by the zoom so every line stays
 * one screen pixel wide at any zoom level.
 */
export function SelectionOverlay() {
  const doc = useDocumentStore((s) => s.doc)
  const selectedIds = useSelectionStore((s) => s.selectedIds)
  const marquee = useUIStore((s) => s.marquee)
  const zoom = useUIStore((s) => s.viewport.zoom)

  const selected = selectedIds.map((id) => doc.nodes[id]).filter((node) => node !== undefined)
  // A connector is drawn by its two ends, not by a box around them: only the
  // end handles say anything about where it can be changed.
  const nodes = selected.filter((node) => node.type !== 'connector')
  const boxes = nodes.map(bboxOf)
  const multi = nodes.length >= 2 ? unionRects(boxes) : null
  const hairline = n(1 / zoom)
  const stroke = { fill: 'none', stroke: 'var(--selection)', strokeWidth: hairline }

  return (
    <g data-selection>
      {boxes.map((r, i) => (
        <rect
          key={nodes[i]!.id}
          data-selected={nodes[i]!.id}
          x={n(r.x)}
          y={n(r.y)}
          width={n(r.width)}
          height={n(r.height)}
          {...stroke}
        />
      ))}
      {multi && (
        <rect
          data-selection-box
          x={n(multi.x)}
          y={n(multi.y)}
          width={n(multi.width)}
          height={n(multi.height)}
          {...stroke}
          strokeDasharray={`${n(4 / zoom)} ${n(4 / zoom)}`}
        />
      )}
      {marquee && (
        <rect
          data-marquee
          x={n(marquee.x)}
          y={n(marquee.y)}
          width={n(marquee.width)}
          height={n(marquee.height)}
          {...stroke}
          fill="var(--selection)"
          fillOpacity={0.1}
        />
      )}
    </g>
  )
}
