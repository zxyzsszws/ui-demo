import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createNode, isContainer, isLabelable, renderShape } from '@/editor/kinds'
import { isShapeType } from '@/editor/model/shapes'
import { screenToWorld, zoomAt } from '@/editor/model/viewport'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { makeConnectorTool } from '@/editor/tools/connectorTool'
import { makeSelectTool } from '@/editor/tools/selectTool'
import { makePenTool } from '@/editor/tools/penTool'
import { makeShapeTool } from '@/editor/tools/shapeTool'
import { makeTextTool } from '@/editor/tools/textTool'
import { registerTool, useActiveTool } from '@/editor/tools/toolRegistry'
import type { HandleId } from '@/editor/model/transform'
import { GroupNodeView, ShapeNode } from './ShapeNode'
import { ConnectorOverlay } from './ConnectorOverlay'
import { Guides } from './Guides'
import { PathEditOverlay } from './PathEditOverlay'
import { SelectionOverlay } from './SelectionOverlay'
import { TextEditor } from './TextEditor'
import { TransformHandles } from './TransformHandles'
import { useVisibleNodeSet } from './useVisibleNodes'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/** Zoom change per wheel pixel: a 100px notch scales by about 1.16. */
const WHEEL_ZOOM = 0.0015

/** The transform handle under the pointer, if any. */
function handleIdFrom(target: EventTarget | null): HandleId | null {
  const el = target instanceof Element ? target.closest('[data-handle]') : null
  return (el?.getAttribute('data-handle') as HandleId | null) ?? null
}

/** The connector end handle under the pointer, if any. */
function endIdFrom(target: EventTarget | null): 'from' | 'to' | null {
  const el = target instanceof Element ? target.closest('[data-connector-end]') : null
  const id = el?.getAttribute('data-connector-end')
  return id === 'from' || id === 'to' ? id : null
}

/** The node under the pointer, from the closest element that carries a node id. */
function hitIdFrom(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest('[data-node-id]') : null
  return el?.getAttribute('data-node-id') ?? null
}

/**
 * The node under a client point.
 *
 * While a drag is in progress the canvas holds pointer capture, so every later
 * event is retargeted to the <svg> and `e.target` says nothing about what is
 * under the pointer. Asking the document for the elements at the point keeps
 * hit testing honest during a drag (which is what lets a connector end land on
 * a shape). Environments without layout fall back to the event target.
 */
function hitIdAt(clientX: number, clientY: number, target: EventTarget | null): string | null {
  if (typeof document.elementsFromPoint === 'function') {
    for (const el of document.elementsFromPoint(clientX, clientY)) {
      const id = hitIdFrom(el)
      if (id) return id
    }
    return null
  }
  return hitIdFrom(target)
}

/**
 * Every node under a client point, topmost first. A connector end that is being
 * dragged sits exactly under the pointer, so the connector itself is always the
 * topmost hit; tools that bind ends look through it to the shape beneath.
 */
function hitIdsAt(clientX: number, clientY: number, target: EventTarget | null): string[] {
  if (typeof document.elementsFromPoint !== 'function') {
    const id = hitIdFrom(target)
    return id ? [id] : []
  }
  const ids: string[] = []
  for (const el of document.elementsFromPoint(clientX, clientY)) {
    const id = hitIdFrom(el)
    if (id && !ids.includes(id)) ids.push(id)
  }
  return ids
}

/** Preview of the shape being created; lives only in the ui store, never in the document. */
function DraftPreview() {
  const draft = useUIStore((s) => s.draft)
  const zoom = useUIStore((s) => s.viewport.zoom)
  if (!draft) return null
  const { rect } = draft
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
  if (draft.kind === 'connector' && draft.points) {
    const [from, to] = draft.points
    return <line {...common} fill="none" x1={n(from.x)} y1={n(from.y)} x2={n(to.x)} y2={n(to.y)} />
  }
  if (isShapeType(draft.kind)) {
    // A flowchart shape is previewed through the kind registry, so the
    // preview is the very outline the release will create.
    const node = createNode(draft.kind, {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    })
    return (
      <g {...common} transform={`translate(${n(rect.x)} ${n(rect.y)})`}>
        {renderShape(node)}
      </g>
    )
  }
  return <rect {...common} x={n(rect.x)} y={n(rect.y)} width={n(rect.width)} height={n(rect.height)} />
}

/** The pen's rubber-band guide line from the last anchor to the pointer. */
function PenPreview() {
  const preview = useUIStore((s) => s.penPreview)
  const zoom = useUIStore((s) => s.viewport.zoom)
  if (!preview) return null
  const { from, to } = preview
  return (
    <g data-pen-preview>
      <line
        x1={n(from.x)}
        y1={n(from.y)}
        x2={n(to.x)}
        y2={n(to.y)}
        stroke="var(--accent)"
        strokeWidth={n(1 / zoom)}
        strokeDasharray={`${n(4 / zoom)} ${n(3 / zoom)}`}
      />
      <circle cx={n(to.x)} cy={n(to.y)} r={n(3 / zoom)} fill="var(--accent)" />
    </g>
  )
}

// The select tool is always available; other tools register themselves in their own modules.
registerTool('select', makeSelectTool)
registerTool({
  rect: () => makeShapeTool('rect'),
  ellipse: () => makeShapeTool('ellipse'),
  roundRect: () => makeShapeTool('roundRect'),
  diamond: () => makeShapeTool('diamond'),
  parallelogram: () => makeShapeTool('parallelogram'),
  trapezoid: () => makeShapeTool('trapezoid'),
  hexagon: () => makeShapeTool('hexagon'),
  prepare: () => makeShapeTool('prepare'),
  cylinder: () => makeShapeTool('cylinder'),
  document: () => makeShapeTool('document'),
  card: () => makeShapeTool('card'),
  manualInput: () => makeShapeTool('manualInput'),
  storage: () => makeShapeTool('storage'),
  display: () => makeShapeTool('display'),
  text: () => makeTextTool(),
  pen: () => makePenTool(),
  connector: () => makeConnectorTool(),
})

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
  const spaceHeld = useUIStore((s) => s.spaceHeld)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const hostRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const tool = useActiveTool()
  /** The pointer drag that pans the viewport (Space or middle button), with its last screen position. */
  const pan = useRef<{ pointerId: number; last: { x: number; y: number } } | null>(null)
  const [panning, setPanning] = useState(false)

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

  // Wheel zooms about the cursor. The listener is native and non-passive so the
  // page never scrolls or pinch-zooms underneath the canvas.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const rect = svg.getBoundingClientRect()
      const at = { x: e.clientX - rect.left, y: e.clientY - rect.top }
      const { viewport: v, setViewport } = useUIStore.getState()
      // A trackpad reports lines; a mouse wheel reports pixels.
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      setViewport(zoomAt(v, at, v.zoom * Math.exp(-delta * WHEEL_ZOOM)))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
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
      hitId: hitIdAt(e.clientX, e.clientY, e.target),
      hitIds: hitIdsAt(e.clientX, e.clientY, e.target),
      handleId: handleIdFrom(e.target),
      endId: endIdFrom(e.target),
    }
  }

  /** Move the viewport by a screen-space delta; nothing is clamped, the board is endless. */
  const panBy = (dx: number, dy: number): void => {
    const { viewport: v, setViewport } = useUIStore.getState()
    setViewport({ ...v, tx: v.tx + dx, ty: v.ty + dy })
  }

  let gridStep = 24 * viewport.zoom
  while (gridStep < 12) gridStep *= 2

  const visible = useVisibleNodeSet(doc, viewport, size)
  const top = doc.childrenByParent.root ?? []

  return (
    <div
      ref={hostRef}
      className="canvas-host"
      style={{
        // A dot grid that pans and zooms with the board, thinned out when zoomed far out.
        backgroundImage: 'radial-gradient(circle, rgb(255 255 255 / 0.1) 1px, transparent 1.4px)',
        backgroundSize: `${gridStep}px ${gridStep}px`,
        backgroundPosition: `${viewport.tx - gridStep / 2}px ${viewport.ty - gridStep / 2}px`,
      }}
    >
      <svg
        ref={svgRef}
        className="canvas-svg"
        data-testid="canvas"
        role="application"
        aria-label="画布"
        width={size.width}
        height={size.height}
        style={{ cursor: panning ? 'grabbing' : spaceHeld ? 'grab' : (tool?.cursor ?? 'default') }}
        onPointerDown={(e) => {
          // Space or the middle button pans for the length of this drag, whatever tool is active.
          if (e.button === 1 || (spaceHeld && e.button === 0)) {
            e.preventDefault()
            const rect = e.currentTarget.getBoundingClientRect()
            pan.current = { pointerId: e.pointerId, last: { x: e.clientX - rect.left, y: e.clientY - rect.top } }
            setPanning(true)
            e.currentTarget.setPointerCapture?.(e.pointerId)
            return
          }
          // Keep later pointer events flowing to the canvas even when the
          // pointer leaves it, so a drag is not lost halfway.
          e.currentTarget.setPointerCapture?.(e.pointerId)
          tool?.onPointerDown(toWorldEvent(e))
        }}
        onPointerMove={(e) => {
          const drag = pan.current
          if (drag && e.pointerId === drag.pointerId) {
            const rect = e.currentTarget.getBoundingClientRect()
            const now = { x: e.clientX - rect.left, y: e.clientY - rect.top }
            panBy(now.x - drag.last.x, now.y - drag.last.y)
            drag.last = now
            return
          }
          tool?.onPointerMove(toWorldEvent(e))
        }}
        onPointerUp={(e) => {
          if (pan.current) {
            pan.current = null
            setPanning(false)
            return
          }
          tool?.onPointerUp(toWorldEvent(e))
        }}
        onPointerCancel={(e) => {
          if (pan.current) {
            pan.current = null
            setPanning(false)
            return
          }
          tool?.onPointerUp(toWorldEvent(e))
        }}
        onPointerLeave={() => useUIStore.getState().setPenPreview(null)}
        onDoubleClick={(e) => {
          const id = hitIdAt(e.clientX, e.clientY, e.target)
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
            // Double-click a shape to edit the text inside it.
            useSelectionStore.getState().select([node.id])
            useUIStore.getState().setEditingText(node.id)
          } else if (!node) {
            // Double-click empty space exits path editing.
            useUIStore.getState().setPathEditing(null)
          }
        }}
      >
        <g transform={`translate(${n(viewport.tx)},${n(viewport.ty)}) scale(${n(viewport.zoom)})`}>
          <g data-layer="shapes">
            {top.map((id) => {
              const node = doc.nodes[id]
              // Only reachable nodes are drawn: a culled group has nothing visible below it.
              if (!node || !visible.has(id)) return null
              return isContainer(node) ? (
                <GroupNodeView key={id} node={node} doc={doc} visible={visible} />
              ) : (
                <ShapeNode key={id} node={node} />
              )
            })}
          </g>
          <g data-layer="overlay" pointerEvents="none">
            <SelectionOverlay />
            <DraftPreview />
            <PenPreview />
            <Guides />
            <PathEditOverlay />
            <ConnectorOverlay />
            <TransformHandles />
          </g>
        </g>
      </svg>
      <TextEditor />
    </div>
  )
}
