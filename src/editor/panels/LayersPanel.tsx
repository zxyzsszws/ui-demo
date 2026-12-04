import { ROOT, type NodeId } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { LayerRow } from './LayerRow'

/**
 * The layer tree, topmost layer first (childrenByParent reversed), children
 * under their group. Clicking a row selects exactly that node — the panel is
 * not bound by the canvas's outermost-group rule, and locked nodes are
 * selectable here.
 */
export function LayersPanel() {
  const doc = useDocumentStore((s) => s.doc)

  const renderLevel = (parentId: NodeId, depth: number): React.ReactNode => {
    const kids = doc.childrenByParent[parentId] ?? []
    // Reverse: the last child is the topmost layer and lists first.
    return [...kids].reverse().map((id) => {
      const node = doc.nodes[id]
      if (!node) return null
      return (
        <div key={id}>
          <LayerRow node={node} depth={depth} />
          {node.type === 'group' && renderLevel(id, depth + 1)}
        </div>
      )
    })
  }

  return (
    <div role="tree" aria-label="图层" className="layers-panel">
      {renderLevel(ROOT, 1)}
    </div>
  )
}
