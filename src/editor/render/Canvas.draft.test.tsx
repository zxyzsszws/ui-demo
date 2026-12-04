import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

beforeEach(() => {
  useDocumentStore.getState().loadDoc(emptyDoc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, draft: null, marquee: null })
})

describe('Canvas draft preview', () => {
  it('draws the draft rect while a creation drag is in progress', () => {
    const { container } = render(<Canvas />)
    act(() => {
      useUIStore.getState().setDraft({ kind: 'rect', rect: { x: 10, y: 20, width: 30, height: 40 } })
    })
    const draft = container.querySelector('[data-draft]')!
    expect(draft).not.toBeNull()
    expect(draft.tagName.toLowerCase()).toBe('rect')
    expect(draft).toHaveAttribute('x', '10')
    expect(draft).toHaveAttribute('width', '30')
  })

  it('draws an ellipse draft as an ellipse', () => {
    const { container } = render(<Canvas />)
    act(() => {
      useUIStore.getState().setDraft({ kind: 'ellipse', rect: { x: 0, y: 0, width: 50, height: 20 } })
    })
    const draft = container.querySelector('[data-draft]')!
    expect(draft.tagName.toLowerCase()).toBe('ellipse')
    expect(draft).toHaveAttribute('rx', '25')
    expect(draft).toHaveAttribute('ry', '10')
  })

  it('draws nothing when there is no draft', () => {
    const { container } = render(<Canvas />)
    expect(container.querySelector('[data-draft]')).toBeNull()
  })

  it('never intercepts pointer events', () => {
    const { container } = render(<Canvas />)
    act(() => {
      useUIStore.getState().setDraft({ kind: 'rect', rect: { x: 0, y: 0, width: 10, height: 10 } })
    })
    // The draft lives inside the overlay layer, which ignores pointer events.
    const overlay = container.querySelector('[data-layer="overlay"]')!
    expect(overlay).toHaveAttribute('pointer-events', 'none')
    expect(overlay.contains(container.querySelector('[data-draft]'))).toBe(true)
  })
})
