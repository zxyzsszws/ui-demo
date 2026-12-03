import type { Rect, Vec2 } from './types'

export type Viewport = { tx: number; ty: number; zoom: number }

export const MIN_ZOOM = 0.02
export const MAX_ZOOM = 64

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))
}

export function worldToScreen(p: Vec2, v: Viewport): Vec2 {
  return { x: p.x * v.zoom + v.tx, y: p.y * v.zoom + v.ty }
}

export function screenToWorld(p: Vec2, v: Viewport): Vec2 {
  return { x: (p.x - v.tx) / v.zoom, y: (p.y - v.ty) / v.zoom }
}

export function zoomAt(v: Viewport, screenPoint: Vec2, nextZoom: number): Viewport {
  const z = clampZoom(nextZoom)
  const world = screenToWorld(screenPoint, v)
  return {
    zoom: z,
    tx: screenPoint.x - world.x * z,
    ty: screenPoint.y - world.y * z,
  }
}

export function fitViewport(
  content: Rect,
  viewportSize: { width: number; height: number },
  padding = 40,
): Viewport {
  if (content.width <= 0 || content.height <= 0) {
    return { tx: 0, ty: 0, zoom: 1 }
  }
  const zoom = clampZoom(
    Math.min(
      (viewportSize.width - padding * 2) / content.width,
      (viewportSize.height - padding * 2) / content.height,
      1,
    ),
  )
  return {
    zoom,
    tx: viewportSize.width / 2 - (content.x + content.width / 2) * zoom,
    ty: viewportSize.height / 2 - (content.y + content.height / 2) * zoom,
  }
}
