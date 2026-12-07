import { useMemo } from 'react'
import type { HandleId } from '@/editor/model/transform'
import type { NodeId, Rect, Vec2 } from '@/editor/model/types'
import { useUIStore, type ToolKind } from '@/editor/store/uiStore'

/**
 * A pointer event handed to a tool. Coordinates are already converted to
 * world space; `hitId` is the node under the pointer, `handleId` the transform
 * handle under it and `endId` the connector end under it, all resolved by the
 * canvas from the event target before dispatch, so tools stay free of DOM types.
 */
export interface WorldEvent {
  world: Vec2
  screen: Vec2
  shift: boolean
  alt: boolean
  meta: boolean
  pointerId: number
  hitId: NodeId | null
  /** Every node under the pointer, topmost first (includes `hitId`). */
  hitIds?: NodeId[]
  handleId?: HandleId | null
  /** Which end of a connector the pointer pressed, when it pressed one. */
  endId?: 'from' | 'to' | null
}

/** Minimum pointer travel, in screen pixels, before a press counts as a drag. */
export const DRAG_THRESHOLD = 4

export interface Tool {
  cursor: string
  onPointerDown(e: WorldEvent): void
  onPointerMove(e: WorldEvent): void
  onPointerUp(e: WorldEvent): void
  /** Returns true when the tool consumed the key. */
  onKeyDown?(e: KeyboardEvent): boolean
  onActivate?(): void
  onDeactivate?(): void
}

export type ToolFactory = () => Tool

/** Marquee rectangle in world space while a selection drag is in progress. */
export interface MarqueeState {
  marquee: Rect | null
  setMarquee: (r: Rect | null) => void
}

const factories = new Map<ToolKind, ToolFactory>()
const instances = new Map<ToolKind, Tool>()

/** Registers the factory that builds the tool for `kind`. */
export function registerTool(kind: ToolKind, factory: ToolFactory): void
/** Registers every tool the module provides: rect → tool. */
export function registerTool(tools: Partial<Record<ToolKind, ToolFactory>>): void
export function registerTool(
  kind: ToolKind | Partial<Record<ToolKind, ToolFactory>>,
  factory?: ToolFactory,
): void {
  if (typeof kind === 'string') {
    factories.set(kind, factory!)
    instances.delete(kind)
    return
  }
  for (const [k, f] of Object.entries(kind) as [ToolKind, ToolFactory][]) {
    factories.set(k, f)
    instances.delete(k)
  }
}

/** Whether a tool is registered for `kind`. */
export function hasTool(kind: ToolKind): boolean {
  return factories.has(kind)
}

/**
 * The tool instance for `kind`, built on first use and kept from then on.
 * One instance per kind lets a tool hold drag state across pointer events.
 */
export function getTool(kind: ToolKind): Tool | null {
  const existing = instances.get(kind)
  if (existing) return existing
  const factory = factories.get(kind)
  if (!factory) return null
  const tool = factory()
  instances.set(kind, tool)
  return tool
}

/**
 * The tool instance matching the active kind (see getTool), or null when no
 * tool is registered for that kind. Callers own calling onActivate and
 * onDeactivate when the returned instance changes.
 */
export function useActiveTool(): Tool | null {
  const kind = useUIStore((s) => s.activeTool)
  return useMemo(() => getTool(kind), [kind])
}
