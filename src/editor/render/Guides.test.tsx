import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Guides } from './Guides'

beforeEach(() => {
  useDocumentStore.getState().loadDoc(emptyDoc())
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, guides: [] })
})

describe('Guides', () => {
  it('renders nothing without guides', () => {
    const { container } = render(<Guides />)
    expect(container.querySelectorAll('line')).toHaveLength(0)
  })

  it('draws a vertical line for an x-axis guide', () => {
    useUIStore.getState().setGuides([{ axis: 'x', position: 100, from: 0, to: 500 }])
    const { container } = render(<Guides />)
    const line = container.querySelector('line')!
    expect(line).toHaveAttribute('x1', '100')
    expect(line).toHaveAttribute('x2', '100')
    expect(line).toHaveAttribute('y1', '0')
    expect(line).toHaveAttribute('y2', '500')
  })

  it('draws a horizontal line for a y-axis guide', () => {
    useUIStore.getState().setGuides([{ axis: 'y', position: 50, from: 10, to: 300 }])
    const { container } = render(<Guides />)
    const line = container.querySelector('line')!
    expect(line).toHaveAttribute('y1', '50')
    expect(line).toHaveAttribute('y2', '50')
    expect(line).toHaveAttribute('x1', '10')
    expect(line).toHaveAttribute('x2', '300')
  })

  it('keeps the line one screen pixel wide at any zoom', () => {
    for (const zoom of [0.02, 64]) {
      useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom } })
      useUIStore.getState().setGuides([{ axis: 'x', position: 0, from: 0, to: 1 }])
      const { container, unmount } = render(<Guides />)
      // The width is rounded to 3 decimals for clean markup; within half a
      // thousandth of 1/zoom is the same screen pixel at these zooms.
      expect(Number(container.querySelector('line')!.getAttribute('stroke-width'))).toBeCloseTo(1 / zoom, 3)
      unmount()
    }
  })

  it('uses the guide color token and ignores pointer events', () => {
    useUIStore.getState().setGuides([{ axis: 'x', position: 0, from: 0, to: 1 }])
    const { container } = render(<Guides />)
    const line = container.querySelector('line')!
    expect(line).toHaveAttribute('stroke', 'var(--guide)')
    expect(line).toHaveAttribute('pointer-events', 'none')
  })
})
