import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** Anchor square edge in screen pixels. */
const ANCHOR_PX = 6
/** Handle dot diameter in screen pixels. */
const HANDLE_PX = 5

/**
 * Path editing decoration: a square per anchor (accent-filled when selected)
 * and, for selected anchors, their bezier handles as dots with connecting
 * lines. Sizes divide by zoom to stay constant on screen. Only anchors and
 * handle dots accept pointer events; the lines never do.
 */
export function PathEditOverlay() {
  const pathEditingId = useUIStore((s) => s.pathEditingId)
  const anchorSelection = useUIStore((s) => s.anchorSelection)
  const zoom = useUIStore((s) => s.viewport.zoom)
  const doc = useDocumentStore((s) => s.doc)

  const node = pathEditingId ? doc.nodes[pathEditingId] : undefined
  if (node?.type !== 'path') return null

  const size = ANCHOR_PX / zoom
  const dot = HANDLE_PX / zoom
  const hairline = n(1 / zoom)
  const selected = new Set(anchorSelection)
  // The node's local origin offsets its points into world space.
  const ox = node.x
  const oy = node.y

  return (
    <g data-path-edit>
      {node.points.map((p, i) => {
        const wx = ox + p.x
        const wy = oy + p.y
        const isSel = selected.has(i)
        return (
          <g key={i}>
            {isSel &&
              (['in', 'out'] as const).map((which) => {
                const h = which === 'in' ? p.handleIn : p.handleOut
                if (!h) return null
                const hx = wx + h.x
                const hy = wy + h.y
                return (
                  <g key={which}>
                    <line
                      data-handle-line
                      x1={n(wx)}
                      y1={n(wy)}
                      x2={n(hx)}
                      y2={n(hy)}
                      stroke="var(--selection)"
                      strokeWidth={hairline}
                      pointerEvents="none"
                    />
                    <circle
                      data-handle-dot
                      data-handle-which={which}
                      data-anchor-owner={i}
                      cx={n(hx)}
                      cy={n(hy)}
                      r={n(dot / 2)}
                      fill="var(--bg-panel)"
                      stroke="var(--selection)"
                      strokeWidth={hairline}
                      pointerEvents="all"
                    />
                  </g>
                )
              })}
            <rect
              data-anchor-index={i}
              x={n(wx - size / 2)}
              y={n(wy - size / 2)}
              width={n(size)}
              height={n(size)}
              fill={isSel ? 'var(--accent)' : 'var(--bg-panel)'}
              stroke="var(--selection)"
              strokeWidth={hairline}
              pointerEvents="all"
            />
          </g>
        )
      })}
    </g>
  )
}
