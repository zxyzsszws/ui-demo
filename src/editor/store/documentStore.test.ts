import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { resetIdCounter } from '@/editor/model/ids'
import { ROOT, type Doc } from '@/editor/model/types'
import { useDocumentStore } from './documentStore'

function reset() {
  resetIdCounter()
  useDocumentStore.getState().loadDoc({ nodes: {}, childrenByParent: { [ROOT]: [] } })
}

beforeEach(reset)

describe('document store', () => {
  it('adds a node to the root children at the end (topmost)', () => {
    const n = createRect({ x: 0, y: 0, width: 10, height: 10 })
    useDocumentStore.getState().addNode(n)
    expect(useDocumentStore.getState().doc.childrenByParent[ROOT]).toEqual([n.id])
  })

  it('coalesces every mutation between begin and end into one undo step', () => {
    const s = useDocumentStore.getState()
    const n = createRect({ x: 0, y: 0, width: 10, height: 10 })
    // addNode inside the transaction so the whole thing is a single history entry
    s.begin('move')
    s.addNode(n)
    for (let i = 1; i <= 50; i++) {
      useDocumentStore.getState().mutate((d) => {
        d.nodes[n.id]!.x = i
      })
    }
    useDocumentStore.getState().end()
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(useDocumentStore.getState().doc.nodes[n.id]).toBeUndefined()
    expect(useDocumentStore.getState().canUndo()).toBe(false)
  })

  it('redo restores the undone state', () => {
    const n = createRect({ x: 0, y: 0, width: 10, height: 10 })
    useDocumentStore.getState().addNode(n)
    useDocumentStore.getState().begin('move')
    useDocumentStore.getState().mutate((d) => {
      d.nodes[n.id]!.x = 50
    })
    useDocumentStore.getState().end()
    useDocumentStore.getState().undo()
    expect(useDocumentStore.getState().doc.nodes[n.id]!.x).toBe(0)
    useDocumentStore.getState().redo()
    expect(useDocumentStore.getState().doc.nodes[n.id]!.x).toBe(50)
  })

  it('cascades deletion to descendants', () => {
    const g = createRect({ x: 0, y: 0 })
    const c1 = createRect({ x: 0, y: 0 })
    const c2 = createRect({ x: 0, y: 0 })
    const store = useDocumentStore.getState()
    store.addNode(g)
    store.addNode(c1, g.id)
    store.addNode(c2, g.id)
    useDocumentStore.getState().removeNodes([g.id])
    const doc = useDocumentStore.getState().doc
    expect(doc.nodes[g.id]).toBeUndefined()
    expect(doc.nodes[c1.id]).toBeUndefined()
    expect(doc.nodes[c2.id]).toBeUndefined()
    expect(doc.childrenByParent[ROOT]).toEqual([])
  })

  it('caps history at 100 entries', () => {
    const n = createRect({ x: 0, y: 0 })
    useDocumentStore.getState().addNode(n)
    for (let i = 0; i < 150; i++) {
      useDocumentStore.getState().begin('n')
      useDocumentStore.getState().mutate((d) => {
        d.nodes[n.id]!.x = i
      })
      useDocumentStore.getState().end()
    }
    expect(useDocumentStore.getState().historyDepth()).toBe(100)
  })

  it('does not push an entry when nothing changed', () => {
    useDocumentStore.getState().begin('noop')
    useDocumentStore.getState().end()
    expect(useDocumentStore.getState().canUndo()).toBe(false)
  })

  it('syncs group bounds to the union of its children', () => {
    const g = createRect({ x: 0, y: 0, width: 0, height: 0, name: '组' })
    const c1 = createRect({ x: 0, y: 0, width: 10, height: 10 })
    const c2 = createRect({ x: 20, y: 20, width: 10, height: 10 })
    const store = useDocumentStore.getState()
    store.addNode(g)
    store.addNode(c1, g.id)
    store.addNode(c2, g.id)
    useDocumentStore.getState().mutate((d) => {
      const group = d.nodes[g.id]!
      group.type = 'group'
      group.fill = null
    })
    const group = useDocumentStore.getState().doc.nodes[g.id]!
    expect({ x: group.x, y: group.y, width: group.width, height: group.height }).toEqual({
      x: 0,
      y: 0,
      width: 30,
      height: 30,
    })
  })
})

export type _Doc = Doc
