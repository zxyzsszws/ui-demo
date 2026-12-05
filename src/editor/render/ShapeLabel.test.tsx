import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { buildSvg } from '@/editor/io/exportSvg'
import { createEllipse, createRect, createText } from '@/editor/model/factory'
import { ROOT, emptyDoc, type Doc, type SceneNode, type TextLabel } from '@/editor/model/types'
import { ShapeWithLabel } from './nodeRenderers'

const label: TextLabel = { text: '标题', fontSize: 16, color: 'auto' }

function docWith(...nodes: SceneNode[]): Doc {
  const doc = emptyDoc()
  for (const n of nodes) {
    doc.nodes[n.id] = n
    doc.childrenByParent[ROOT]!.push(n.id)
  }
  return doc
}

describe('shape label on canvas', () => {
  it('draws the label text centred inside the shape', () => {
    const node = createRect({ id: 'r', x: 0, y: 0, width: 200, height: 100, label })
    const { container } = render(
      <svg>
        <ShapeWithLabel node={node} />
      </svg>,
    )
    const text = container.querySelector('[data-label]')!
    expect(text).toHaveTextContent('标题')
    // The group is translated to the node origin, so the centre is local (100, 50).
    expect(text).toHaveAttribute('x', '100')
    expect(text).toHaveAttribute('text-anchor', 'middle')
  })

  it('never lets the label intercept clicks meant for the shape', () => {
    const node = createRect({ id: 'r', x: 0, y: 0, label })
    const { container } = render(
      <svg>
        <ShapeWithLabel node={node} />
      </svg>,
    )
    expect(container.querySelector('[data-label]')).toHaveAttribute('pointer-events', 'none')
  })

  it('draws one tspan per wrapped line', () => {
    const node = createRect({
      id: 'r',
      x: 0,
      y: 0,
      width: 400,
      label: { ...label, text: 'A\nB' },
    })
    const { container } = render(
      <svg>
        <ShapeWithLabel node={node} />
      </svg>,
    )
    expect(container.querySelectorAll('[data-label] tspan')).toHaveLength(2)
  })

  it('drops the lines that would spill outside a short shape', () => {
    // 5 lines at 16 × 1.2 = 19.2 each need 96px; a 50px shape only fits the
    // middle three, so the outer ones are not drawn.
    const node = createRect({ id: 'r', x: 0, y: 0, width: 200, height: 50, label: { ...label, text: '1\n2\n3\n4\n5' } })
    const { container } = render(
      <svg>
        <ShapeWithLabel node={node} />
      </svg>,
    )
    expect(container.querySelectorAll('[data-label] tspan')).toHaveLength(3)
  })

  it('draws no label when no line fits at all', () => {
    // Two lines centre at ±half a line height around the box centre; in a box
    // shorter than that, both fall outside and nothing is drawn.
    const node = createRect({
      id: 'r',
      x: 0,
      y: 0,
      width: 200,
      height: 5,
      label: { ...label, text: 'A\nB' },
    })
    const { container } = render(
      <svg>
        <ShapeWithLabel node={node} />
      </svg>,
    )
    expect(container.querySelector('[data-label]')).toBeNull()
  })

  it('uses a dark colour on a light fill and no label at all when the text is empty', () => {
    const light = createRect({
      id: 'r',
      x: 0,
      y: 0,
      fill: { type: 'solid', color: '#FFFFFF', opacity: 1 },
      label,
    })
    const empty = createRect({ id: 'e', x: 0, y: 0, label: { ...label, text: '' } })
    const { container } = render(
      <svg>
        <ShapeWithLabel node={light} />
        <ShapeWithLabel node={empty} />
      </svg>,
    )
    const text = container.querySelector('[data-label]')!
    expect(text).toHaveAttribute('fill', '#111111')
    expect(container.querySelectorAll('[data-label]')).toHaveLength(1)
  })

  it('draws a label on an ellipse and never on a text node', () => {
    const ellipse = createEllipse({ id: 'e', x: 0, y: 0, width: 100, height: 60, label })
    const textNode = createText({ id: 't', x: 0, y: 0, text: 'X', label })
    const { container } = render(
      <svg>
        <ShapeWithLabel node={ellipse} />
        <ShapeWithLabel node={textNode} />
      </svg>,
    )
    expect(container.querySelectorAll('[data-label]')).toHaveLength(1)
    expect(container.querySelector('[data-label]')).toHaveTextContent('标题')
  })
})

describe('shape label in SVG export', () => {
  it('exports the label as text beside the shape', () => {
    const svg = buildSvg(docWith(createRect({ id: 'r', x: 0, y: 0, width: 200, height: 100, label })))
    expect(svg).toContain('<text')
    expect(svg).toContain('标题')
    expect(svg).toContain('text-anchor="middle"')
  })

  it('centres the exported label in world coordinates', () => {
    const svg = buildSvg(
      docWith(createRect({ id: 'r', x: 100, y: 50, width: 200, height: 100, label })),
    )
    expect(svg).toMatch(/<text x="200"/)
  })

  it('rotates the exported label with its shape', () => {
    const svg = buildSvg(
      docWith(createRect({ id: 'r', x: 0, y: 0, width: 100, height: 50, rotation: 45, label })),
    )
    expect(svg).toContain('transform="rotate(45 50 25)"')
  })

  it('escapes markup in the label text', () => {
    const svg = buildSvg(
      docWith(createRect({ id: 'r', x: 0, y: 0, label: { ...label, text: '<b>&"' } })),
    )
    expect(svg).toContain('&lt;b&gt;&amp;&quot;')
    expect(svg).not.toContain('<b>')
  })

  it('exports no label text for a shape without one', () => {
    const svg = buildSvg(docWith(createRect({ id: 'r', x: 0, y: 0 })))
    expect(svg).not.toContain('<text')
  })
})
