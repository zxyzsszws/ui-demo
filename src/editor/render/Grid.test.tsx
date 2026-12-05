import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useUIStore } from '@/editor/store/uiStore'
import { Grid } from './Grid'

function pattern(): Element {
  const el = document.querySelector('[data-layer="grid"] pattern')
  if (!el) throw new Error('no grid pattern')
  return el
}

beforeEach(() => {
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 } })
})

describe('Grid', () => {
  it('never intercepts pointer events', () => {
    render(
      <svg>
        <Grid />
      </svg>,
    )
    expect(document.querySelector('[data-layer="grid"]')).toHaveAttribute('pointer-events', 'none')
  })

  it('scales the pattern spacing with the zoom', () => {
    render(
      <svg>
        <Grid />
      </svg>,
    )
    expect(pattern()).toHaveAttribute('width', '20')
    act(() => {
      useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 2 } })
    })
    expect(pattern()).toHaveAttribute('width', '40')
  })

  it('steps the spacing up instead of turning into a solid wash when zoomed out', () => {
    useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 0.05 } })
    render(
      <svg>
        <Grid />
      </svg>,
    )
    // 20 × 0.05 = 1px is illegible, so the spacing doubles until it clears the floor.
    const spacing = Number(pattern().getAttribute('width'))
    expect(spacing).toBeGreaterThanOrEqual(12)
    expect(spacing % 1).toBe(0)
  })

  it('shifts the pattern with the pan so the grid stays anchored to the canvas', () => {
    useUIStore.setState({ viewport: { tx: 5, ty: 7, zoom: 1 } })
    render(
      <svg>
        <Grid />
      </svg>,
    )
    expect(pattern()).toHaveAttribute('x', '5')
    expect(pattern()).toHaveAttribute('y', '7')
  })

  it('wraps a negative pan into the pattern origin instead of going negative', () => {
    useUIStore.setState({ viewport: { tx: -5, ty: -7, zoom: 1 } })
    render(
      <svg>
        <Grid />
      </svg>,
    )
    expect(pattern()).toHaveAttribute('x', '15')
    expect(pattern()).toHaveAttribute('y', '13')
  })
})
