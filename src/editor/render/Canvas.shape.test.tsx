import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDiamond } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { useUIStore } from '@/editor/store/uiStore'
import { Canvas } from './Canvas'

beforeEach(() => {
  useDocumentStore.getState().loadDoc(emptyDoc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
  useUIStore.setState({ viewport: { tx: 0, ty: 0, zoom: 1 }, draft: null, marquee: null })
})

describe('Canvas with the flowchart shapes', () => {
  it('draws a shape as its outline, in the local space of the node', () => {
    const doc = emptyDoc()
    const node = createDiamond({ id: 'd', x: 10, y: 20, width: 100, height: 60 })
    doc.nodes[node.id] = node
    doc.childrenByParent = { [ROOT]: [node.id] }
    useDocumentStore.getState().loadDoc(doc)
    const { container } = render(<Canvas />)
    const path = container.querySelector('[data-node-id="d"] path')!
    expect(path).not.toBeNull()
    expect(path.getAttribute('d')).toContain('M 50 0')
  })

  it('previews a flowchart shape with the outline it will get', () => {
    const { container } = render(<Canvas />)
    act(() => {
      useUIStore.getState().setDraft({
        kind: 'diamond',
        rect: { x: 0, y: 0, width: 100, height: 60 },
      })
    })
    const draft = container.querySelector('[data-draft]')!
    expect(draft).not.toBeNull()
    const path = draft.querySelector('path')!
    expect(path.getAttribute('d')).toContain('M 50 0')
  })
})
