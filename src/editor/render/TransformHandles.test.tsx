import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { TransformHandles } from './TransformHandles'

function seedOne(extra = {}) {
  const doc = emptyDoc()
  doc.nodes.r = createRect({ id: 'r', x: 0, y: 0, width: 100, height: 50, ...extra })
  doc.childrenByParent[ROOT] = ['r']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: ['r'], hoveredId: null, enteredGroupId: null })
}

beforeEach(() => {
  seedOne()
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, marquee: null, draft: null })
})

const handles = () => Array.from(document.querySelectorAll('[data-handle]'))
const handle = (id: string) => document.querySelector(`[data-handle="${id}"]`)

describe('TransformHandles', () => {
  it('renders nothing without a selection', () => {
    useSelectionStore.getState().clear()
    render(<TransformHandles />)
    expect(handles()).toHaveLength(0)
  })

  it('renders eight resize handles and four rotation zones for one unrotated node', () => {
    render(<TransformHandles />)
    expect(handles()).toHaveLength(12)
    for (const id of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'rotate-nw', 'rotate-ne', 'rotate-se', 'rotate-sw']) {
      expect(handle(id)).not.toBeNull()
    }
  })

  it('keeps only corners and rotation for a rotated node', () => {
    seedOne({ rotation: 30 })
    render(<TransformHandles />)
    expect(handles()).toHaveLength(8)
    expect(handle('n')).toBeNull()
    expect(handle('e')).toBeNull()
  })

  it('keeps handles at constant screen size at zoom 0.02 and 64', () => {
    for (const zoom of [0.02, 64]) {
      useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom } })
      const { unmount } = render(<TransformHandles />)
      const se = handle('se') as SVGRectElement
      expect(Number(se.getAttribute('width'))).toBeCloseTo(8 / zoom, 6)
      expect(Number(se.getAttribute('height'))).toBeCloseTo(8 / zoom, 6)
      unmount()
    }
  })

  it('places the corner handles on the box corners', () => {
    render(<TransformHandles />)
    const nw = handle('nw') as SVGRectElement
    const size = Number(nw.getAttribute('width'))
    // Centered on the corner (0,0): x = -size/2
    expect(Number(nw.getAttribute('x'))).toBeCloseTo(-size / 2, 6)
    const se = handle('se') as SVGRectElement
    expect(Number(se.getAttribute('x'))).toBeCloseTo(100 - size / 2, 6)
    expect(Number(se.getAttribute('y'))).toBeCloseTo(50 - size / 2, 6)
  })

  it('puts rotation zones outside the corners at a constant screen distance', () => {
    useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 2 } })
    render(<TransformHandles />)
    const zone = handle('rotate-nw') as SVGRectElement
    const size = Number(zone.getAttribute('width'))
    // 24 screen px → 12 world px at zoom 2; the zone sits outside the corner.
    expect(size).toBeCloseTo(24 / 2, 6)
    expect(Number(zone.getAttribute('x'))).toBeLessThan(0)
    expect(Number(zone.getAttribute('y'))).toBeLessThan(0)
  })

  it('is hidden from assistive technology; the properties panel is the keyboard path', () => {
    const { container } = render(<TransformHandles />)
    const root = container.querySelector('[data-transform-handles]')!
    expect(root).toHaveAttribute('aria-hidden', 'true')
  })

  it('enables pointer events on handles even inside a pointer-events-none overlay', () => {
    const { container } = render(
      <svg>
        <g pointerEvents="none">
          <TransformHandles />
        </g>
      </svg>,
    )
    for (const el of container.querySelectorAll('[data-handle]')) {
      expect(el).toHaveAttribute('pointer-events', 'all')
    }
  })

  it('draws around the union box of a multi-selection', () => {
    // Build the whole document before loading: the store keeps it immutable.
    const doc = emptyDoc()
    doc.nodes.r = createRect({ id: 'r', x: 0, y: 0, width: 100, height: 50 })
    doc.nodes.b = createRect({ id: 'b', x: 200, y: 100, width: 100, height: 50 })
    doc.childrenByParent[ROOT] = ['r', 'b']
    useDocumentStore.getState().loadDoc(doc)
    useSelectionStore.getState().select(['r', 'b'])
    render(<TransformHandles />)
    const se = handle('se') as SVGRectElement
    const size = Number(se.getAttribute('width'))
    expect(Number(se.getAttribute('x'))).toBeCloseTo(300 - size / 2, 6)
    expect(Number(se.getAttribute('y'))).toBeCloseTo(150 - size / 2, 6)
  })
})
