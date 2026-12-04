import { useLayoutEffect, useRef, useState } from 'react'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'
import { GroupNodeView, ShapeNode } from './ShapeNode'
import { useVisibleNodeSet } from './useVisibleNodes'

const n = (v: number): string => String(Math.round(v * 1000) / 1000)

/**
 * The drawing surface. A full-size <svg> holding one transformed group with
 * the shapes layer (document nodes) and an overlay layer (selection, guides;
 * filled in by later tasks) that never intercepts pointer events.
 */
export function Canvas() {
  const doc = useDocumentStore((s) => s.doc)
  const viewport = useUIStore((s) => s.viewport)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const hostRef = useRef<HTMLDivElement>(null)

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
          <g data-layer="overlay" pointerEvents="none" />
        </g>
      </svg>
    </div>
  )
}
