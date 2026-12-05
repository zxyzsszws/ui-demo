import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isLabelable } from '@/editor/model/nodeKinds'
import { screenToWorld } from '@/editor/model/viewport'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeSelectTool } from '@/editor/tools/selectTool'
import { makeHandTool } from '@/editor/tools/handTool'
import { makePenTool } from '@/editor/tools/penTool'
import { makeConnectorTool } from '@/editor/tools/connectorTool'
import { makeShapeTool } from '@/editor/tools/shapeTool'
import { makeTextTool } from '@/editor/tools/textTool'
import { registerTool, useActiveTool } from '@/editor/tools/toolRegistry'
import type { HandleId } from '@/editor/model/transform'
import { ConnectorNodeView, GroupNodeView, ShapeNode } from './ShapeNode'
import { Guides } from './Guides'
import { Grid } from './Grid'
import { PathEditOverlay } from './PathEditOverlay'
import { SelectionOverlay } from './SelectionOverlay'
import { TextEditor } from './TextEditor'
import { TransformHandles } from './TransformHandles'
import { useVisibleNodeSet } from './useVisibleNodes'
import { wheelZoom } from './wheelZoom'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** The transform handle under the pointer, if any. */
function handleIdFrom(target: EventTarget | null): HandleId | null {
  const el = target instanceof Element ? target.closest('[data-handle]') : null
  return (el?.getAttribute('data-handle') as HandleId | null) ?? null
}

/** The node under the pointer, from the closest element that carries a node id. */
function hitIdFrom(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest('[data-node-id]') : null
  return el?.getAttribute('data-node-id') ?? null
}

/** Preview of the shape being created; lives only in the ui store, never in the document. */
function DraftPreview() {
  const draft = useUIStore((s) => s.draft)
  const zoom = useUIStore((s) => s.viewport.zoom)
  if (!draft) return null
  const rect = draft.rect
  const common = {
    'data-draft': true,
    fill: 'var(--accent)',
    fillOpacity: 0.15,
    stroke: 'var(--accent)',
    strokeWidth: n(1 / zoom),
    strokeDasharray: `${n(4 / zoom)} ${n(4 / zoom)}`,
  }
  if (draft.kind === 'ellipse') {
    return (
      <ellipse
        {...common}
        cx={n(rect.x + rect.width / 2)}
        cy={n(rect.y + rect.height / 2)}
        rx={n(rect.width / 2)}
        ry={n(rect.height / 2)}
      />
    )
  }
  if (draft.kind === 'line') {
    return (
      <line
        {...common}
        fill="none"
        x1={n(rect.x)}
        y1={n(rect.y)}
        x2={n(rect.x + rect.width)}
        y2={n(rect.y + rect.height)}
      />
    )
  }
  return <rect {...common} x={n(rect.x)} y={n(rect.y)} width={n(rect.width)} height={n(rect.height)} />
}

/**
 * The pen's rubber-band segment: a dashed line from the last placed anchor to
 * the cursor, plus a dot on the anchor, so the next point is predictable
 * before it is committed.
 */
function PenPreview() {
  const preview = useUIStore((s) => s.penPreview)
  const zoom = useUIStore((s) => s.viewport.zoom)
  if (!preview) return null
  return (
    <g data-pen-preview="true">
      <line
        x1={n(preview.from.x)}
        y1={n(preview.from.y)}
        x2={n(preview.to.x)}
        y2={n(preview.to.y)}
        stroke="var(--accent)"
        strokeWidth={n(1 / zoom)}
        strokeDasharray={`${n(4 / zoom)} ${n(4 / zoom)}`}
      />
      <circle
        cx={n(preview.to.x)}
        cy={n(preview.to.y)}
        r={n(3 / zoom)}
        fill="var(--accent)"
      />
    </g>
  )
}

// The select tool is always available; other tools register themselves in their own modules.
registerTool('select', makeSelectTool)
registerTool({
  rect: () => makeShapeTool('rect'),
  ellipse: () => makeShapeTool('ellipse'),
  line: () => makeShapeTool('line'),
  text: () => makeTextTool(),
  pen: () => makePenTool(),
  connector: () => makeConnectorTool(),
  hand: () => makeHandTool(),
})

/**
 * The drawing surface. A full-size <svg> holding a viewport-tracking grid, one
 * transformed group with the shapes layer (document nodes) and an overlay
 * layer (selection and marquee decoration) that never intercepts pointer
 * events.
 *
 * Pointer, wheel and double-click events are translated to world coordinates
 * and handed to the tool matching the active tool kind; the wheel zooms and a
 * middle-button drag pans, both independently of the active tool.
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

  // React's onWheel is passive, so the page would still scroll behind the
  // canvas. A native non-passive listener on the host lets the canvas own the
  // wheel: it zooms, and the browser never scrolls the surrounding page.
  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const onWheel = (e: WheelEvent): void => e.preventDefault()
    host.addEventListener('wheel', onWheel, { passive: false })
    return () => host.removeEventListener('wheel', onWheel)
  }, [])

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
      handleId: handleIdFrom(e.target),
    }
  }

  const visible = useVisibleNodeSet(doc, viewport, size)
  const top = doc.childrenByParent.root ?? []
  // A middle-button drag pans from any tool, the way every design editor works.
  // The pan itself is the hand tool's behaviour, so it is delegated to it rather
  // than duplicated; the active tool is left alone so the drag does not switch.
  const pan = useMemo(() => makeHandTool(), [])
  const middle = useRef(false)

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
          if (e.button === 1) {
            e.preventDefault()
            middle.current = true
            pan.onPointerDown(toWorldEvent(e))
            return
          }
          tool?.onPointerDown(toWorldEvent(e))
        }}
        onPointerMove={(e) => {
          if (middle.current) pan.onPointerMove(toWorldEvent(e))
          else tool?.onPointerMove(toWorldEvent(e))
        }}
        onPointerUp={(e) => {
          if (middle.current) {
            pan.onPointerUp(toWorldEvent(e))
            middle.current = false
            return
          }
          tool?.onPointerUp(toWorldEvent(e))
        }}
        onPointerCancel={(e) => {
          if (middle.current) {
            pan.onPointerUp(toWorldEvent(e))
            middle.current = false
            return
          }
          tool?.onPointerUp(toWorldEvent(e))
        }}
        onWheel={(e) => {
          // Wheel zooms around the cursor. React attaches wheel listeners
          // passively, so preventDefault here would warn; the host div below
          // owns the non-passive listener that stops the page from scrolling.
          const rect = e.currentTarget.getBoundingClientRect()
          const screen = { x: e.clientX - rect.left, y: e.clientY - rect.top }
          const v = useUIStore.getState().viewport
          const next = wheelZoom(v, screen, e.deltaY, { pinch: e.ctrlKey || e.metaKey })
          if (next !== v) useUIStore.getState().setViewport(next)
        }}
        onDoubleClick={(e) => {
          const id = hitIdFrom(e.target)
          const node = id ? doc.nodes[id] : undefined
          if (node?.type === 'text') {
            // Double-click a text node to edit it in place.
            useSelectionStore.getState().select([node.id])
            useUIStore.getState().setEditingText(node.id)
          } else if (node?.type === 'path') {
            // Double-click a path to enter path editing mode.
            useSelectionStore.getState().select([node.id])
            useUIStore.getState().setPathEditing(node.id)
          } else if (node && isLabelable(node)) {
            // Any other shape: double-click edits the text inside it.
            useSelectionStore.getState().select([node.id])
            useUIStore.getState().setEditingText(node.id)
          } else if (!node) {
            // Double-click empty space exits path editing.
            useUIStore.getState().setPathEditing(null)
          }
        }}
      >
        <Grid />
        <g transform={`translate(${n(viewport.tx)},${n(viewport.ty)}) scale(${n(viewport.zoom)})`}>
          <g data-layer="shapes">
            {top.map((id) => {
              const node = doc.nodes[id]
              // Only reachable nodes are drawn: a culled group has nothing visible below it.
              if (!node || !visible.has(id)) return null
              if (node.type === 'group') {
                return <GroupNodeView key={id} node={node} doc={doc} visible={visible} />
              }
              if (node.type === 'connector') {
                return <ConnectorNodeView key={id} node={node} doc={doc} />
              }
              return <ShapeNode key={id} node={node} />
            })}
          </g>
          <g data-layer="overlay" pointerEvents="none">
            <SelectionOverlay />
            <DraftPreview />
            <PenPreview />
            <Guides />
            <PathEditOverlay />
            <TransformHandles />
          </g>
        </g>
      </svg>
      <TextEditor />
    </div>
  )
}
