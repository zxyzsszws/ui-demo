import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { AlignBar } from './AlignBar'

beforeEach(() => {
  const doc = emptyDoc()
  for (const id of ['a', 'b', 'c']) {
    doc.nodes[id] = createRect({ id, x: 0, y: 0 })
    doc.childrenByParent[ROOT]!.push(id)
  }
  useDocumentStore.getState().loadDoc(doc)
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
})

describe('AlignBar', () => {
  it('offers six align and two distribute buttons with Chinese labels', () => {
    render(<AlignBar />)
    for (const label of ['左对齐', '水平居中对齐', '右对齐', '顶对齐', '垂直居中对齐', '底对齐', '水平等距分布', '垂直等距分布']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
  })

  it('disables everything below two selected nodes', () => {
    useSelectionStore.getState().select(['a'])
    render(<AlignBar />)
    expect(screen.getByLabelText('左对齐')).toBeDisabled()
    expect(screen.getByLabelText('水平等距分布')).toBeDisabled()
  })

  it('enables align at two and distribute only at three', () => {
    useSelectionStore.getState().select(['a', 'b'])
    render(<AlignBar />)
    expect(screen.getByLabelText('左对齐')).not.toBeDisabled()
    expect(screen.getByLabelText('水平等距分布')).toBeDisabled()
    act(() => {
      useSelectionStore.getState().select(['a', 'b', 'c'])
    })
    expect(screen.getByLabelText('水平等距分布')).not.toBeDisabled()
  })

  it('clicking align left moves the selection', () => {
    // Mutate through the store; the loaded document is immutable.
    useDocumentStore.getState().mutate((d) => {
      d.nodes.b!.x = 50
    })
    useSelectionStore.getState().select(['a', 'b'])
    render(<AlignBar />)
    act(() => {
      screen.getByLabelText('左对齐').click()
    })
    expect(useDocumentStore.getState().doc.nodes.b!.x).toBe(0)
  })
})
