import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { arrowHeadPath, arrowLength } from '@/editor/model/connector'
import { createConnector, createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type Doc } from '@/editor/model/types'
import { buildSvg } from '@/editor/io/exportSvg'
import { Canvas } from '@/editor/render/Canvas'
import { useDocumentStore } from '@/editor/store/documentStore'

function scene(arrow: 'none' | 'end' | 'both'): Doc {
  const doc = emptyDoc()
  doc.nodes.a = createRect({ id: 'a', x: 0, y: 0, width: 100, height: 50 })
  doc.nodes.b = createRect({ id: 'b', x: 300, y: 100, width: 100, height: 50 })
  doc.nodes.c = createConnector({
    id: 'c',
    x: 0,
    y: 0,
    arrow,
    from: { nodeId: 'a', side: 'right' },
    to: { nodeId: 'b', side: 'left' },
  })
  doc.childrenByParent[ROOT] = ['a', 'b', 'c']
  return doc
}

describe('connector arrow heads', () => {
  it('sizes the head from the stroke width, with a floor', () => {
    expect(arrowLength(1)).toBe(8)
    expect(arrowLength(5)).toBe(20)
  })

  it('points the head away from the previous point', () => {
    // A head at (100,0) coming from (0,0) points along +x: its base is behind it.
    const d = arrowHeadPath({ x: 100, y: 0 }, { x: 0, y: 0 }, 10)
    expect(d.startsWith('M 100 0')).toBe(true)
    // The two base corners sit at x = 100 - 10 = 90.
    expect(d).toMatch(/L 90 [-\d.]+/)
  })

  it('draws no head when the arrow is none', () => {
    const doc = scene('none')
    expect(buildSvg(doc)).not.toContain('<path d="M')
  })

  it('draws one head at the end for arrow=end', () => {
    const doc = scene('end')
    const svg = buildSvg(doc)
    const heads = svg.match(/<path d="M [^"]*" fill=/g) ?? []
    expect(heads).toHaveLength(1)
  })

  it('draws a head at each end for arrow=both', () => {
    const doc = scene('both')
    const svg = buildSvg(doc)
    const heads = svg.match(/<path d="M [^"]*" fill=/g) ?? []
    expect(heads).toHaveLength(2)
  })

  it('renders a head at each end on the canvas for arrow=both', () => {
    useDocumentStore.getState().loadDoc(scene('both'))
    const { container } = render(<Canvas />)
    expect(container.querySelectorAll('[data-arrow]')).toHaveLength(2)
  })

  it('renders no head on the canvas for arrow=none', () => {
    useDocumentStore.getState().loadDoc(scene('none'))
    const { container } = render(<Canvas />)
    expect(container.querySelectorAll('[data-arrow]')).toHaveLength(0)
  })
})
