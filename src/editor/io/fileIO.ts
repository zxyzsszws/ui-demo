import { isNodeType, validateNodeData } from '@/editor/kinds'
import { ROOT, type Doc, type SceneNode } from '@/editor/model/types'

const BAD_FORMAT = '文件格式不正确'

/** Serialize the document as a versioned JSON file. */
export function exportJson(doc: Doc): string {
  return JSON.stringify({ version: 1, doc }, null, 2)
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** Whether a node carries every field the editor relies on. */
function validNode(n: unknown): n is SceneNode {
  if (typeof n !== 'object' || n === null) return false
  const o = n as Record<string, unknown>
  if (
    typeof o.id !== 'string' ||
    typeof o.type !== 'string' ||
    !isNodeType(o.type) ||
    typeof o.name !== 'string' ||
    !(o.parentId === null || typeof o.parentId === 'string') ||
    !isFiniteNumber(o.x) ||
    !isFiniteNumber(o.y) ||
    !isFiniteNumber(o.width) ||
    !isFiniteNumber(o.height) ||
    !isFiniteNumber(o.rotation) ||
    !isFiniteNumber(o.opacity) ||
    typeof o.visible !== 'boolean' ||
    typeof o.locked !== 'boolean'
  ) {
    return false
  }
  // Kinds with fields of their own declare the extra checks.
  return validateNodeData(o.type, o) && validLabel(o.label)
}

/** The optional text inside a shape: absent, or an object with usable fields. */
function validLabel(v: unknown): boolean {
  if (v === undefined || v === null) return true
  if (typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return (
    typeof o.text === 'string' &&
    isFiniteNumber(o.fontSize) &&
    (o.color === null || typeof o.color === 'string')
  )
}

/**
 * Parse and validate a JSON file. Throws Error('文件格式不正确') for anything
 * that is not a version-1 document with consistent nodes and children lists;
 * the caller's current document is never touched.
 */
export function importJson(raw: string): Doc {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(BAD_FORMAT)
  }
  if (typeof parsed !== 'object' || parsed === null) throw new Error(BAD_FORMAT)
  const envelope = parsed as { version?: unknown; doc?: unknown }
  if (envelope.version !== 1) throw new Error(BAD_FORMAT)
  const doc = envelope.doc as Doc | undefined
  if (
    typeof doc !== 'object' ||
    doc === null ||
    typeof doc.nodes !== 'object' ||
    doc.nodes === null ||
    typeof doc.childrenByParent !== 'object' ||
    doc.childrenByParent === null
  ) {
    throw new Error(BAD_FORMAT)
  }

  for (const [id, node] of Object.entries(doc.nodes)) {
    if (!validNode(node) || node.id !== id) throw new Error(BAD_FORMAT)
  }

  const seen = new Set<string>()
  for (const [parent, kids] of Object.entries(doc.childrenByParent)) {
    if (!Array.isArray(kids)) throw new Error(BAD_FORMAT)
    if (parent !== ROOT && !doc.nodes[parent]) throw new Error(BAD_FORMAT)
    for (const id of kids) {
      const node = doc.nodes[id]
      if (!node) throw new Error(BAD_FORMAT)
      const expectedParent = parent === ROOT ? null : parent
      if (node.parentId !== expectedParent) throw new Error(BAD_FORMAT)
      if (seen.has(id)) throw new Error(BAD_FORMAT)
      seen.add(id)
    }
  }
  // Every node must be reachable exactly once through the children lists.
  if (seen.size !== Object.keys(doc.nodes).length) throw new Error(BAD_FORMAT)
  if (!doc.childrenByParent[ROOT]) throw new Error(BAD_FORMAT)

  return doc
}
