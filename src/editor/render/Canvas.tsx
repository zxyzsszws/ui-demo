import { useLayoutEffect, useRef, useState } from 'react'
import { screenToWorld } from '@/editor/model/viewport'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeSelectTool } from '@/editor/tools/selectTool'
import { registerTool, useActiveTool } from '@/editor/tools/toolRegistry'
import { GroupNodeView, ShapeNode } from './ShapeNode'
import { SelectionOverlay } from './SelectionOverlay'
import { useVisibleNodeSet } from './useVisibleNodes'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** The node under the pointer, from the closest element that carries a node id. */
function hitIdFrom(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest('[data-node-id]') : null
  return el?.getAttribute('data-node-id') ?? null
}

// The select tool is always available; other tools register themselves in their own modules.
registerTool('select', makeSelectTool)

/**
 * The drawing surface. A full-size <svg> holding one transformed group with
 * the shapes layer (document nodes) and an overlay layer (selection and
 * marquee decoration) that never intercepts pointer events.
 *
 * Pointer events are translated to world coordinates and handed to the tool
 * matching the active tool kind.
 */
export function Canvas() {
  const doc = useDocumentStore((s) => s.doc)
  const viewport = useUIStore((s) => s.viewport)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const hostRef = useRef<HTMLDivElement>(null)
  const tool = useActiveTool()

  // jsdom has no layout: getBoundingClientRect returns zeros and ResizeObserver
  // is absent, so the size stays 0×0 and culling is skipped there.
  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const measure = (): void => {
      const r = host.getBoundingClientRect()
      setSize((prev) =>
        prev.width === r.width && prev.height === r.height
          ? prev
          : { width: r.width, height: r.height },
      )
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(host)
    return () => ro.disconnect()
  }, [])

  // Run the tool's lifecycle hooks when the active tool instance changes.
  useLayoutEffect(() => {
    tool?.onActivate?.()
    return () => tool?.onDeactivate?.()
  }, [tool])

  const toWorldEvent = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const screen = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    return {
      world: screenToWorld(screen, viewport),
      screen,
      shift: e.shiftKey,
      alt: e.altKey,
      meta: e.metaKey || e.ctrlKey,
      pointerId: e.pointerId,
      hitId: hitIdFrom(e.target),
    }
  }

  const visible = useVisibleNodeSet(doc, viewport, size)
  const top = doc.childrenByParent.root ?? []

  return (
    <div ref={hostRef} className="canvas-host">
      <svg
        className="canvas-svg"
        data-testid="canvas"
        role="application"
        aria-label="画布"
        width={size.width}
        height={size.height}
        style={{ cursor: tool?.cursor ?? 'default' }}
        onPointerDown={(e) => {
          // Keep later pointer events flowing to the canvas even when the
          // pointer leaves it, so a drag is not lost halfway.
          e.currentTarget.setPointerCapture?.(e.pointerId)
          tool?.onPointerDown(toWorldEvent(e))
        }}
        onPointerMove={(e) => tool?.onPointerMove(toWorldEvent(e))}
        onPointerUp={(e) => tool?.onPointerUp(toWorldEvent(e))}
        onPointerCancel={(e) => tool?.onPointerUp(toWorldEvent(e))}
      >
        <g transform={`translate(${n(viewport.tx)},${n(viewport.ty)}) scale(${n(viewport.zoom)})`}>
          <g data-layer="shapes">
            {top.map((id) => {
              const node = doc.nodes[id]
              // Only reachable nodes are drawn: a culled group has nothing visible below it.
              if (!node || !visible.has(id)) return null
              return node.type === 'group' ? (
                <GroupNodeView key={id} node={node} doc={doc} visible={visible} />
              ) : (
                <ShapeNode key={id} node={node} />
              )
            })}
          </g>
          <g data-layer="overlay" pointerEvents="none">
            <SelectionOverlay />
          </g>
        </g>
      </svg>
    </div>
  )
}
