import { bboxOf, unionRects } from '@/editor/model/geometry'
import { availableHandles, type HandleId } from '@/editor/model/transform'
import type { Rect } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** Handle edge length in screen pixels; divided by zoom to stay constant on screen. */
const HANDLE_PX = 8
/** Rotation hot zone edge length in screen pixels, outside each corner. */
const ROTATE_PX = 24

/** Anchor point of a resize handle on the box, as fractions of width/height. */
const ANCHOR: Record<string, [number, number]> = {
  nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5],
  se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5],
}

/** Outward direction of each rotation zone from its corner. */
const OUTWARD: Record<string, [number, number]> = {
  'rotate-nw': [-1, -1],
  'rotate-ne': [1, -1],
  'rotate-se': [1, 1],
  'rotate-sw': [-1, 1],
}

function cornerOf(box: Rect, id: HandleId): [number, number] {
  const dir = OUTWARD[id]!
  return [dir[0] < 0 ? box.x : box.x + box.width, dir[1] < 0 ? box.y : box.y + box.height]
}

/**
 * Resize handles and rotation zones for the current selection, drawn in
 * world space with sizes divided by zoom so they stay constant on screen.
 *
 * aria-hidden: these are pointer affordances; the properties panel is the
 * keyboard equivalent for every transform.
 */
export function TransformHandles() {
  const doc = useDocumentStore((s) => s.doc)
  const selectedIds = useSelectionStore((s) => s.selectedIds)
  const zoom = useUIStore((s) => s.viewport.zoom)

  const nodes = selectedIds.map((id) => doc.nodes[id]).filter((node) => node !== undefined)
  if (nodes.length === 0) return null
  const box = unionRects(nodes.map(bboxOf))
  if (!box) return null

  const ids = availableHandles(nodes)
  const size = HANDLE_PX / zoom
  const zone = ROTATE_PX / zoom

  return (
    <g data-transform-handles aria-hidden="true">
      {ids.map((id) => {
        if (id.startsWith('rotate-')) {
          const [cx, cy] = cornerOf(box, id)
          const dir = OUTWARD[id]!
          // The zone's inner corner touches the box corner; it extends outward.
          const x = dir[0] < 0 ? cx - zone : cx
          const y = dir[1] < 0 ? cy - zone : cy
          return (
            <rect
              key={id}
              data-handle={id}
              x={n(x)}
              y={n(y)}
              width={n(zone)}
              height={n(zone)}
              fill="transparent"
              pointerEvents="all"
              style={{ cursor: 'grab' }}
            />
          )
        }
        const [fx, fy] = ANCHOR[id]!
        return (
          <rect
            key={id}
            data-handle={id}
            x={n(box.x + box.width * fx - size / 2)}
            y={n(box.y + box.height * fy - size / 2)}
            width={n(size)}
            height={n(size)}
            fill="var(--bg-panel)"
            stroke="var(--selection)"
            strokeWidth={n(1 / zoom)}
            pointerEvents="all"
            style={{ cursor: `${id}-resize` }}
          />
        )
      })}
    </g>
  )
}
