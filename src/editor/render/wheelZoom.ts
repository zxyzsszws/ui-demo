import { clampZoom, zoomAt, type Viewport } from '@/editor/model/viewport'
import type { Vec2 } from '@/editor/model/types'

/** How fast a plain wheel zooms; a pinch (ctrl+wheel) uses the finer factor. */
const WHEEL_FACTOR = 1.0015
const PINCH_FACTOR = 1.008

/**
 * The viewport after one wheel event, zooming around the point under the
 * cursor. A trackpad pinch arrives as ctrl+wheel and gets a finer curve; a
 * plain wheel zooms by an exponential factor so every notch feels equal.
 * Only the vertical delta zooms — a horizontal-only swipe is not a zoom.
 */
export function wheelZoom(
  viewport: Viewport,
  cursor: Vec2,
  deltaY: number,
  opts: { pinch?: boolean } = {},
): Viewport {
  if (deltaY === 0) return viewport
  const factor = opts.pinch ? PINCH_FACTOR : WHEEL_FACTOR
  const next = clampZoom(viewport.zoom * factor ** -deltaY)
  if (next === viewport.zoom) return viewport
  return zoomAt(viewport, cursor, next)
}
