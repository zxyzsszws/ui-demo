import { create } from 'zustand'
import type { Guide } from '@/editor/model/snap'
import type { NodeId, NodeType, Rect, ShapeType, Vec2 } from '@/editor/model/types'
import type { Viewport } from '@/editor/model/viewport'

export type ToolKind =
  | 'select'
  | 'rect'
  | 'ellipse'
  | 'pen'
  | 'text'
  | 'connector'
  | ShapeType

export interface UIState {
  viewport: Viewport
  activeTool: ToolKind
  editingTextId: NodeId | null
  pathEditingId: NodeId | null
  anchorSelection: number[]
  /** Marquee rectangle in world space while a selection drag is in progress. */
  marquee: Rect | null
  /** Shape preview while a creation drag is in progress; never enters the document. */
  draft: { kind: NodeType; rect: Rect; points?: [Vec2, Vec2] } | null
  /** Smart guide lines shown while a move drag snaps. */
  guides: Guide[]
  /** True while Space is held: dragging the canvas pans it. */
  spaceHeld: boolean
  /** The pen's rubber-band guide: from the last anchor to the pointer. */
  penPreview: { from: Vec2; to: Vec2 } | null
  setViewport: (v: Viewport) => void
  setTool: (t: ToolKind) => void
  setEditingText: (id: NodeId | null) => void
  setPathEditing: (id: NodeId | null) => void
  setAnchorSelection: (idx: number[]) => void
  setMarquee: (r: Rect | null) => void
  setDraft: (d: { kind: NodeType; rect: Rect; points?: [Vec2, Vec2] } | null) => void
  setGuides: (g: Guide[]) => void
  setSpaceHeld: (held: boolean) => void
  setPenPreview: (p: { from: Vec2; to: Vec2 } | null) => void
}

export const useUIStore = create<UIState>()((set) => ({
  viewport: { tx: 0, ty: 0, zoom: 1 },
  activeTool: 'select',
  editingTextId: null,
  pathEditingId: null,
  anchorSelection: [],
  marquee: null,
  draft: null,
  guides: [],
  spaceHeld: false,
  penPreview: null,

  setViewport(v) {
    set({ viewport: v })
  },

  setTool(t) {
    set({ activeTool: t })
  },

  setEditingText(id) {
    set({ editingTextId: id })
  },

  setPathEditing(id) {
    set({ pathEditingId: id, anchorSelection: [] })
  },

  setAnchorSelection(idx) {
    set({ anchorSelection: [...idx] })
  },

  setMarquee(r) {
    set({ marquee: r })
  },

  setDraft(d) {
    set({ draft: d })
  },

  setGuides(g) {
    set({ guides: g })
  },

  setSpaceHeld(held) {
    set({ spaceHeld: held })
  },

  setPenPreview(p) {
    set({ penPreview: p })
  },
}))