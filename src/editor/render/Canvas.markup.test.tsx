import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

let errors: string[]

beforeEach(() => {
  errors = []
  // React reports unknown or mis-cased DOM properties through console.error.
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(args.map(String).join(' '))
  })
  const doc = emptyDoc()
  doc.nodes.a = createRect({
    id: 'a',
    x: 0,
    y: 0,
    fill: { type: 'solid', color: '#00FF00', opacity: 0.5 },
    stroke: {
      color: '#FF0000',
      width: 3,
      opacity: 0.25,
      dash: [4, 2],
      cap: 'round',
      join: 'bevel',
    },
    opacity: 0.8,
  })
  doc.childrenByParent[ROOT] = ['a']
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: ['a'], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, marquee: { x: 0, y: 0, width: 10, height: 10 } })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Canvas markup', () => {
  it('reports no invalid DOM properties for shapes, selection or marquee', () => {
  render(<Canvas />)
  expect(errors.filter((m) => m.includes('Invalid DOM property'))).toEqual([])
})

  it('still writes the hyphenated svg attributes to the DOM', () => {
    const { container } = render(<Canvas />)
    const node = container.querySelector('[data-node-id="a"]')!
    expect(node).toHaveAttribute('stroke-width', '3')
    expect(node).toHaveAttribute('fill-opacity', '0.5')
    expect(node).toHaveAttribute('stroke-dasharray', '4 2')
    const marquee = container.querySelector('[data-marquee]')!
    expect(marquee).toHaveAttribute('stroke-width', '1')
    expect(marquee).toHaveAttribute('fill-opacity', '0.1')
  })
})
