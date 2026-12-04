import { beforeEach, describe, expect, it } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type SceneNode } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import {
  bringForward,
  bringToFront,
  duplicateNodes,
  groupNodes,
  reorderNodes,
  sendBackward,
  sendToBack,
  ungroupNodes,
} from './structure'

function seed(nodes: SceneNode[], children?: Record<string, string[]>) {
  const doc = emptyDoc()
  for (const n of nodes) doc.nodes[n.id] = n
  doc.childrenByParent = children ?? { [ROOT]: nodes.map((n) => n.id) }
  for (const [parent, kids] of Object.entries(doc.childrenByParent)) {
    for (const id of kids) {
      const node = doc.nodes[id]
      if (node) doc.nodes[id] = { ...node, parentId: parent === ROOT ? null : parent }
    }
  }
  useDocumentStore.getState().loadDoc(doc)
}

const rootKids = () => useDocumentStore.getState().doc.childrenByParent[ROOT]!
const kidsOf = (id: string) => useDocumentStore.getState().doc.childrenByParent[id] ?? []
const node = (id: string) => useDocumentStore.getState().doc.nodes[id]!

const abc = () => [
  createRect({ id: 'a', x: 0, y: 0 }),
  createRect({ id: 'b', x: 10, y: 0 }),
  createRect({ id: 'c', x: 20, y: 0 }),
]

beforeEach(() => {
  seed(abc())
  useSelectionStore.setState({ selectedIds: [], hoveredId: null, enteredGroupId: null })
})

describe('z-order', () => {
  it('bringToFront moves the node to the end of its level', () => {
    bringToFront(['a'])
    expect(rootKids()).toEqual(['b', 'c', 'a'])
  })

  it('sendToBack moves the node to the start of its level', () => {
    sendToBack(['c'])
    expect(rootKids()).toEqual(['c', 'a', 'b'])
  })

  it('bringForward swaps with the next sibling', () => {
    bringForward(['a'])
    expect(rootKids()).toEqual(['b', 'a', 'c'])
  })

  it('sendBackward swaps with the previous sibling', () => {
    sendBackward(['c'])
    expect(rootKids()).toEqual(['a', 'c', 'b'])
  })

  it('bringForward at the top is a no-op without history', () => {
    bringForward(['c'])
    expect(rootKids()).toEqual(['a', 'b', 'c'])
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
  })

  it('multi-selection keeps relative order when brought to front', () => {
    bringToFront(['a', 'b'])
    expect(rootKids()).toEqual(['c', 'a', 'b'])
  })

  it('each z-order change is one undoable step', () => {
    bringToFront(['a'])
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(rootKids()).toEqual(['a', 'b', 'c'])
  })
})

describe('groupNodes', () => {
  it('groups selected nodes in original relative order', () => {
    const g = groupNodes(['c', 'a'])
    expect(g).not.toBeNull()
    expect(kidsOf(g!)).toEqual(['a', 'c'])
    expect(rootKids()).toEqual(['b', g])
    expect(node('a').parentId).toBe(g)
    expect(node('c').parentId).toBe(g)
  })

  it('inserts the group at the highest selected position', () => {
    // a is bottom, c is top → group takes c's slot (the end)
    const g = groupNodes(['a', 'c'])
    expect(rootKids()).toEqual(['b', g])
  })

  it('returns null for fewer than two nodes', () => {
    expect(groupNodes(['a'])).toBeNull()
    expect(groupNodes([])).toBeNull()
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
  })

  it('undoing a group operation restores parent pointers', () => {
    groupNodes(['a', 'c'])
    useDocumentStore.getState().undo()
    expect(node('a').parentId).toBeNull()
    expect(node('c').parentId).toBeNull()
    expect(rootKids()).toEqual(['a', 'b', 'c'])
  })

  it('the new group bounds cover its children', () => {
    const g = groupNodes(['a', 'c'])
    const gn = node(g!)
    expect(gn.x).toBe(0)
    expect(gn.width).toBe(120) // a at 0..100, c at 20..120
  })
})

describe('ungroupNodes', () => {
  it('restores children at the group position in order', () => {
    const g = groupNodes(['a', 'c'])!
    const dissolved = ungroupNodes([g])
    expect(dissolved).toEqual([g])
    expect(rootKids()).toEqual(['b', 'a', 'c'])
    expect(node('a').parentId).toBeNull()
    expect(useDocumentStore.getState().doc.nodes[g]).toBeUndefined()
  })

  it('nests groups and ungroups one level at a time', () => {
    const g2 = groupNodes(['a', 'b'])!
    const g1 = groupNodes([g2, 'c'])!
    expect(kidsOf(g1)).toEqual([g2, 'c'])
    ungroupNodes([g1])
    expect(rootKids()).toEqual([g2, 'c'])
    expect(node(g2).parentId).toBeNull()
    expect(kidsOf(g2)).toEqual(['a', 'b'])
    ungroupNodes([g2])
    expect(rootKids()).toEqual(['a', 'b', 'c'])
  })

  it('clears the entered group when it is dissolved', () => {
    const g = groupNodes(['a', 'c'])!
    useSelectionStore.getState().enterGroup(g)
    ungroupNodes([g])
    expect(useSelectionStore.getState().enteredGroupId).toBeNull()
  })

  it('ignores non-group ids', () => {
    expect(ungroupNodes(['a'])).toEqual([])
    expect(rootKids()).toEqual(['a', 'b', 'c'])
  })

  it('selects the released children', () => {
    const g = groupNodes(['a', 'c'])!
    ungroupNodes([g])
    expect(useSelectionStore.getState().selectedIds).toEqual(['a', 'c'])
  })
})

describe('duplicateNodes', () => {
  it('deep-copies descendants with new ids', () => {
    const g = groupNodes(['a', 'c'])!
    const copies = duplicateNodes([g])
    expect(copies).toHaveLength(1)
    const copy = copies[0]!
    expect(copy).not.toBe(g)
    const doc = useDocumentStore.getState().doc
    // a,b,c + g (4) plus the copied group and its 2 children (3) → 7.
    expect(Object.keys(doc.nodes)).toHaveLength(7)
    const copyKids = kidsOf(copy)
    expect(copyKids).toHaveLength(2)
    for (const id of copyKids) {
      expect(['a', 'c']).not.toContain(id)
      expect(node(id).parentId).toBe(copy)
    }
  })

  it('offsets the copy by 10px and inserts it after the original', () => {
    const copies = duplicateNodes(['a'])
    const copy = copies[0]!
    expect(node(copy).x).toBe(10)
    expect(node(copy).y).toBe(10)
    expect(rootKids()).toEqual(['a', copy, 'b', 'c'])
  })

  it('offsets group descendants too', () => {
    const g = groupNodes(['a', 'c'])!
    const copy = duplicateNodes([g])[0]!
    for (const id of kidsOf(copy)) {
      const orig = id === kidsOf(copy)[0] ? 'a' : 'c'
      expect(node(id).x).toBe(node(orig).x + 10)
    }
  })

  it('selects the copies and is one undo step', () => {
    const copies = duplicateNodes(['a', 'b'])
    expect(useSelectionStore.getState().selectedIds).toEqual(copies)
    expect(useDocumentStore.getState().historyDepth()).toBe(1)
    useDocumentStore.getState().undo()
    expect(rootKids()).toEqual(['a', 'b', 'c'])
  })
})

describe('reorderNodes', () => {
  it('before/after move within the same level', () => {
    reorderNodes('c', 'a', 'before')
    expect(rootKids()).toEqual(['c', 'a', 'b'])
    reorderNodes('c', 'b', 'after')
    expect(rootKids()).toEqual(['a', 'b', 'c'])
  })

  it('inside moves a node into a group at the end', () => {
    const g = groupNodes(['a', 'b'])!
    reorderNodes('c', g, 'inside')
    expect(kidsOf(g)).toEqual(['a', 'b', 'c'])
    expect(node('c').parentId).toBe(g)
    expect(rootKids()).toEqual([g])
  })

  it('cross-group before moves out of the old parent', () => {
    const g = groupNodes(['a', 'b'])!
    // After grouping a,b (both below c), root is [g, c]; moving a before c
    // inserts it between them.
    expect(rootKids()).toEqual([g, 'c'])
    reorderNodes('a', 'c', 'before')
    expect(kidsOf(g)).toEqual(['b'])
    expect(rootKids()).toEqual([g, 'a', 'c'])
    expect(node('a').parentId).toBeNull()
  })

  it('refuses to move a group into its own descendant', () => {
    const g2 = groupNodes(['a', 'b'])!
    const g1 = groupNodes([g2, 'c'])!
    const depthBefore = useDocumentStore.getState().historyDepth()
    reorderNodes(g1, g2, 'inside')
    expect(kidsOf(g1)).toEqual([g2, 'c'])
    expect(useDocumentStore.getState().historyDepth()).toBe(depthBefore)
  })

  it('dropping onto itself is a no-op', () => {
    reorderNodes('a', 'a', 'before')
    expect(rootKids()).toEqual(['a', 'b', 'c'])
    expect(useDocumentStore.getState().historyDepth()).toBe(0)
  })
})
