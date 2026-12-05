import { useUIStore } from '@/editor/store/uiStore'

/** Base grid spacing in world units, and how many world units between dots. */
const CELL = 20
/** Screen spacing below which the grid is too dense to be useful. */
const MIN_SCREEN_SPACING = 12

/**
 * A dotted background grid in screen space that tracks the viewport, so
 * panning and zooming are visible even on an otherwise empty canvas. The grid
 * steps up in powers of two as it gets dense, so zooming out never turns it
 * into a solid wash. It is decoration only: it sits under the shapes layer and
 * ignores pointer events.
 */
export function Grid() {
  const viewport = useUIStore((s) => s.viewport)
  const zoom = viewport.zoom

  // Choose the smallest power-of-two multiple of CELL that stays legible.
  let spacing = CELL * zoom
  while (spacing < MIN_SCREEN_SPACING) spacing *= 2
  // Dots are drawn in screen space, so the pattern is anchored to the pan.
  const ox = ((viewport.tx % spacing) + spacing) % spacing
  const oy = ((viewport.ty % spacing) + spacing) % spacing

  return (
    <g data-layer="grid" pointerEvents="none" aria-hidden="true">
      <defs>
        <pattern
          id="canvas-grid"
          width={spacing}
          height={spacing}
          patternUnits="userSpaceOnUse"
          x={ox}
          y={oy}
        >
          <circle cx={0} cy={0} r={Math.max(0.6, Math.min(1.4, zoom))} fill="var(--grid-dot)" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#canvas-grid)" />
    </g>
  )
}
