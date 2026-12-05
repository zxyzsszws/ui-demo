import { useLayoutEffect, useRef, useState } from 'react'
import { isContainer, isLabelable } from '@/editor/kinds'
import { screenToWorld } from '@/editor/model/viewport'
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
  if (draft.kind === 'connector' && draft.points) {
    const [from, to] = draft.points
    return <line {...common} fill="none" x1={n(from.x)} y1={n(from.y)} x2={n(to.x)} y2={n(to.y)} />
  }
  return <rect {...common} x={n(rect.x)} y={n(rect.y)} width={n(rect.width)} height={n(rect.height)} />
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
      handleId: handleIdFrom(e.target),
      endId: endIdFrom(e.target),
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
