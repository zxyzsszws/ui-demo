import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPath } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'
import { PathEditOverlay } from './PathEditOverlay'

beforeEach(() => {
  const doc = emptyDoc()
  doc.nodes.p = createPath({
    id: 'p',
    x: 0,
    y: 0,
    points: [
      { x: 0, y: 0, handleIn: null, handleOut: { x: 10, y: 0 } },
      { x: 50, y: 0, handleIn: { x: -10, y: 0 }, handleOut: null },
      { x: 100, y: 50, handleIn: null, handleOut: null },
    ],
  })
  doc.childrenByParent[ROOT] = ['p']
  useDocumentStore.getState().loadDoc(doc)
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, pathEditingId: null, anchorSelection: [] })
})

describe('PathEditOverlay', () => {
  it('renders nothing outside path editing mode', () => {
    const { container } = render(<PathEditOverlay />)
    expect(container.querySelectorAll('[data-anchor-index]')).toHaveLength(0)
  })

  it('draws one square per anchor when editing', () => {
    useUIStore.getState().setPathEditing('p')
    const { container } = render(<PathEditOverlay />)
    const anchors = container.querySelectorAll('[data-anchor-index]')
    expect(anchors).toHaveLength(3)
    expect(anchors[0]!.tagName.toLowerCase()).toBe('rect')
    expect(anchors[0]).toHaveAttribute('x', '-3') // 6px square centered on (0,0)
  })

  it('keeps anchors at constant screen size at extreme zoom', () => {
    useUIStore.getState().setPathEditing('p')
    for (const zoom of [0.02, 64]) {
      useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom } })
      const { container, unmount } = render(<PathEditOverlay />)
      const a = container.querySelector('[data-anchor-index="0"]') as SVGRectElement
      expect(Number(a.getAttribute('width'))).toBeCloseTo(6 / zoom, 3)
      unmount()
    }
  })

  it('shows handles only for selected anchors', () => {
    useUIStore.getState().setPathEditing('p')
    const { container, rerender } = render(<PathEditOverlay />)
    expect(container.querySelectorAll('[data-handle-dot]')).toHaveLength(0)
    act(() => {
      useUIStore.getState().setAnchorSelection([0])
    })
    rerender(<PathEditOverlay />)
    // Anchor 0 has only an out-handle.
    const dots = container.querySelectorAll('[data-handle-dot]')
    expect(dots).toHaveLength(1)
    expect(dots[0]!.tagName.toLowerCase()).toBe('circle')
    expect(container.querySelectorAll('[data-handle-line]')).toHaveLength(1)
  })

  it('marks selected anchors with the accent fill', () => {
    useUIStore.getState().setPathEditing('p')
    useUIStore.getState().setAnchorSelection([1])
    const { container } = render(<PathEditOverlay />)
    expect(container.querySelector('[data-anchor-index="1"]')).toHaveAttribute('fill', 'var(--accent)')
    expect(container.querySelector('[data-anchor-index="0"]')).toHaveAttribute('fill', 'var(--bg-panel)')
  })

  it('only anchors and handles accept pointer events', () => {
    useUIStore.getState().setPathEditing('p')
    useUIStore.getState().setAnchorSelection([0])
    const { container } = render(<PathEditOverlay />)
    for (const el of container.querySelectorAll('[data-anchor-index], [data-handle-dot]')) {
      expect(el).toHaveAttribute('pointer-events', 'all')
    }
    for (const el of container.querySelectorAll('[data-handle-line]')) {
      expect(el).toHaveAttribute('pointer-events', 'none')
    }
  })
})
