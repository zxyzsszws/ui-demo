import { SIDES, endPosition, isBindable, sidePoints } from '@/editor/model/connector'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** Handle edge length in screen pixels; divided by zoom to stay constant on screen. */
const HANDLE_PX = 10

/** Invisible grab area around each end handle, in screen pixels. */
const GRAB_PX = 24

/**
 * Connector decoration, drawn in world space inside the overlay layer.
 *
 * - With the connector tool active, the hovered shape shows its four edge
 *   anchors, so it is obvious where a connector can start or land.
 * - A selected connector shows a handle at each end; dragging one re-binds it
 *   to another shape or lets it float.
 *
 * aria-hidden: these are pointer affordances; the properties panel is the
 * keyboard equivalent.
 */
export function ConnectorOverlay() {
  const doc = useDocumentStore((s) => s.doc)
  const selectedIds = useSelectionStore((s) => s.selectedIds)
  const hoveredId = useSelectionStore((s) => s.hoveredId)
  const activeTool = useUIStore((s) => s.activeTool)
  const zoom = useUIStore((s) => s.viewport.zoom)

  const size = HANDLE_PX / zoom
  const hairline = n(1 / zoom)

  const selected = selectedIds.length === 1 ? doc.nodes[selectedIds[0]!] : undefined
  const connector = selected?.type === 'connector' ? selected : undefined

  const hovered = activeTool === 'connector' && hoveredId ? doc.nodes[hoveredId] : undefined
  const anchors = hovered && isBindable(hovered) ? sidePoints(hovered) : null

  if (!connector && !anchors) return null

  return (
    <g data-connector-overlay aria-hidden="true">
      {anchors &&
        SIDES.map((side) => (
          <circle
            key={side}
            data-connector-anchor={side}
            cx={n(anchors[side].x)}
            cy={n(anchors[side].y)}
            r={n(size / 2)}
            fill="var(--bg-panel)"
            stroke="var(--accent)"
            strokeWidth={hairline}
          />
        ))}
      {connector &&
        (['from', 'to'] as const).map((which) => {
          const p = endPosition(connector[which])
          const grab = GRAB_PX / zoom
          return (
            <g key={which} data-connector-end={which} style={{ cursor: 'move' }}>
              {/* The visible square is small; the grab area around it is not. */}
              <rect
                x={n(p.x - grab / 2)}
                y={n(p.y - grab / 2)}
                width={n(grab)}
                height={n(grab)}
                fill="transparent"
                pointerEvents="all"
              />
              <rect
                x={n(p.x - size / 2)}
                y={n(p.y - size / 2)}
                width={n(size)}
                height={n(size)}
                fill="var(--bg-panel)"
                stroke="var(--selection)"
                strokeWidth={hairline}
                pointerEvents="none"
              />
            </g>
          )
        })}
    </g>
  )
}
