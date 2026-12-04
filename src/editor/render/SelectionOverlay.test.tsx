import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createRect } from '@/editor/model/factory'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { SelectionOverlay } from './SelectionOverlay'

function seed() {
  const s = useDocumentStore.getState()
  s.loadDoc({ nodes: {}, childrenByParent: { root: [] } })
  s.addNode(createGroup({ id: 'g', x: 0, y: 0 }))
  s.addNode(createRect({ id: 'c1', x: 0, y: 0, width: 100, height: 50 }), 'g')
  s.addNode(createRect({ id: 'c2', x: 200, y: 0, width: 100, height: 50 }), 'g')
  s.addNode(createRect({ id: 'a', x: 400, y: 300, width: 100, height: 50 }))
}

/** Outline rectangles: everything the overlay draws except the marquee. */
function rects(): SVGRectElement[] {
  return Array.from(document.querySelectorAll('[data-selection] > rect:not([data-marquee])'))
}

const box = (r: SVGRectElement) => ({
  x: Number(r.getAttribute('x')),
  y: Number(r.getAttribute('y')),
  width: Number(r.getAttribute('width')),
  height: Number(r.getAttribute('height')),
})

beforeEach(() => {
  seed()
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, marquee: null })
})

describe('SelectionOverlay', () => {
  it('renders nothing when nothing is selected', () => {
    render(<SelectionOverlay />)
    expect(rects()).toHaveLength(0)
  })

  it('draws one outline per selected node in world coordinates', () => {
    useSelectionStore.getState().enterGroup('g')
    useSelectionStore.getState().select(['c1', 'c2'])
    render(<SelectionOverlay />)
    const drawn = rects().map(box)
    expect(drawn).toContainEqual({ x: 0, y: 0, width: 100, height: 50 })
    expect(drawn).toContainEqual({ x: 200, y: 0, width: 100, height: 50 })
  })

  it('draws the group bounds when the group is selected', () => {
    useSelectionStore.getState().select(['g'])
    render(<SelectionOverlay />)
    const drawn = rects().map(box)
    expect(drawn).toContainEqual({ x: 0, y: 0, width: 300, height: 50 })
  })

  it('draws a rotated node by its axis-aligned bounding box', () => {
    useDocumentStore.getState().mutate((d) => {
      d.nodes.a!.rotation = 90
    })
    useSelectionStore.getState().select(['a'])
    render(<SelectionOverlay />)
    // 100×50 rotated 90° about its centre (450, 325) spans 50×100.
    expect(rects().map(box)).toContainEqual({ x: 425, y: 275, width: 50, height: 100 })
  })

  it('draws one extra box around a multi-selection', () => {
    useSelectionStore.getState().select(['g', 'a'])
    render(<SelectionOverlay />)
    expect(rects().map(box)).toContainEqual({ x: 0, y: 0, width: 500, height: 350 })
  })

  it('draws no multi-selection box for a single selected node', () => {
    useSelectionStore.getState().select(['a'])
    render(<SelectionOverlay />)
    expect(rects()).toHaveLength(1)
  })

  it('ignores selected ids that are no longer in the document', () => {
    useSelectionStore.setState({ selectedIds: ['a', 'gone'] })
    render(<SelectionOverlay />)
    expect(rects()).toHaveLength(1)
  })

  it('draws the marquee in world coordinates', () => {
    useUIStore.getState().setMarquee({ x: 10, y: 20, width: 30, height: 40 })
    render(<SelectionOverlay />)
    const marquee = document.querySelector('[data-marquee]')
    expect(marquee).not.toBeNull()
    expect(box(marquee as SVGRectElement)).toEqual({ x: 10, y: 20, width: 30, height: 40 })
  })

  it('does not draw a marquee when there is none', () => {
    render(<SelectionOverlay />)
    expect(document.querySelector('[data-marquee]')).toBeNull()
  })

  it('never intercepts pointer events', () => {
    useSelectionStore.getState().select(['a'])
    const { container } = render(
      <svg>
        <g data-layer="overlay" pointerEvents="none">
          <SelectionOverlay />
        </g>
      </svg>,
    )
    const drawn = container.querySelectorAll('[data-selection], [data-selection] *')
    expect(drawn.length).toBeGreaterThan(0)
    // The overlay group is what stops pointer events; the decorations add no pointer-events of their own.
    for (const el of drawn) {
      expect(el).not.toHaveAttribute('pointer-events')
    }
    expect(container.querySelector('[data-layer="overlay"]')).toHaveAttribute('pointer-events', 'none')
  })

  it('follows the selection without remounting', () => {
    render(<SelectionOverlay />)
    expect(rects()).toHaveLength(0)
    act(() => {
      useSelectionStore.getState().select(['a'])
    })
    expect(rects()).toHaveLength(1)
  })
})
