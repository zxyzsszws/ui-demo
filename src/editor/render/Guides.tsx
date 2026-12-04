import { useUIStore } from '@/editor/store/uiStore'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/**
 * Smart guide lines while a move drag snaps, drawn in world space with a
 * 1/zoom stroke so they stay one screen pixel wide. Never intercepts pointer
 * events.
 */
export function Guides() {
  const guides = useUIStore((s) => s.guides)
  const zoom = useUIStore((s) => s.viewport.zoom)
  if (guides.length === 0) return null
  const width = n(1 / zoom)
  return (
    <g data-guides>
      {guides.map((g, i) =>
        g.axis === 'x' ? (
          <line
            key={i}
            x1={n(g.position)}
            y1={n(g.from)}
            x2={n(g.position)}
            y2={n(g.to)}
            stroke="var(--guide)"
            strokeWidth={width}
            pointerEvents="none"
          />
        ) : (
          <line
            key={i}
            x1={n(g.from)}
            y1={n(g.position)}
            x2={n(g.to)}
            y2={n(g.position)}
            stroke="var(--guide)"
            strokeWidth={width}
            pointerEvents="none"
          />
        ),
      )}
    </g>
  )
}
