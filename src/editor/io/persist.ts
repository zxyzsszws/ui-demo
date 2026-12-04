import type { Doc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { exportJson, importJson } from './fileIO'

export const STORAGE_KEY = 'vector-editor.doc.v1'

/** Persist the document to localStorage under the versioned key. */
export function saveToStorage(doc: Doc): void {
  try {
    localStorage.setItem(STORAGE_KEY, exportJson(doc))
  } catch {
    // Storage full or unavailable: autosave is best-effort.
  }
}

/** Read the persisted document, or null when absent or malformed. */
export function loadFromStorage(): Doc | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return importJson(raw)
  } catch {
    return null
  }
}

/** Debounce window for autosave writes. */
const AUTOSAVE_DELAY = 1000

/**
 * Subscribe to document changes and save 1s after the last one. Returns a
 * function that unsubscribes and cancels any pending write.
 */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  const unsubscribe = useDocumentStore.subscribe((state, prev) => {
    if (state.doc === prev.doc) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      saveToStorage(useDocumentStore.getState().doc)
    }, AUTOSAVE_DELAY)
  })
  return () => {
    unsubscribe()
    if (timer) clearTimeout(timer)
    timer = null
  }
}
