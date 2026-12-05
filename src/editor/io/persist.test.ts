import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRect } from '@/editor/model/factory'
import { ROOT, emptyDoc, type Doc } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { exportJson, importJson } from './fileIO'
import { loadFromStorage, saveToStorage, startAutosave, STORAGE_KEY } from './persist'

function sampleDoc(): Doc {
  const doc = emptyDoc()
  doc.nodes.a = createRect({ id: 'a', x: 10, y: 20, width: 100, height: 50 })
  doc.childrenByParent[ROOT] = ['a']
  return doc
}

beforeEach(() => {
  localStorage.clear()
  useDocumentStore.getState().loadDoc(emptyDoc())
})

describe('exportJson / importJson', () => {
  it('round-trips a document through JSON', () => {
    const doc = sampleDoc()
    expect(importJson(exportJson(doc))).toEqual(doc)
  })

  it('rejects corrupt json without throwing away the current doc', () => {
    expect(() => importJson('{"version":2}')).toThrow('文件格式不正确')
    expect(() => importJson('not json')).toThrow('文件格式不正确')
    expect(() => importJson('{}')).toThrow('文件格式不正确')
  })

  it('rejects a payload whose node ids and children are inconsistent', () => {
    const doc = sampleDoc()
    const raw = JSON.parse(exportJson(doc)) as { doc: Doc }
    raw.doc.childrenByParent[ROOT] = ['ghost']
    expect(() => importJson(JSON.stringify(raw))).toThrow('文件格式不正确')
  })

  it('round-trips a shape label', () => {
    const doc = sampleDoc()
    doc.nodes.a!.label = { text: '标题', fontSize: 18, color: '#FF0000' }
    expect(importJson(exportJson(doc)).nodes.a!.label).toEqual({
      text: '标题',
      fontSize: 18,
      color: '#FF0000',
    })
  })

  it('rejects a malformed label instead of crashing the canvas later', () => {
    const doc = sampleDoc()
    const raw = JSON.parse(exportJson(doc)) as { doc: Doc }
    ;(raw.doc.nodes.a as unknown as Record<string, unknown>).label = {
      text: 42,
      fontSize: 16,
      color: 'auto',
    }
    expect(() => importJson(JSON.stringify(raw))).toThrow('文件格式不正确')
  })

  it('rejects a child whose parent pointer disagrees with the children list', () => {
    const doc = sampleDoc()
    const raw = JSON.parse(exportJson(doc)) as { doc: Doc }
    raw.doc.nodes.a!.parentId = 'elsewhere'
    expect(() => importJson(JSON.stringify(raw))).toThrow('文件格式不正确')
  })

  it('rejects a node missing required fields', () => {
    const raw = { version: 1, doc: { nodes: { a: { id: 'a' } }, childrenByParent: { root: ['a'] } } }
    expect(() => importJson(JSON.stringify(raw))).toThrow('文件格式不正确')
  })
})

describe('saveToStorage / loadFromStorage', () => {
  it('writes and reads back from storage', () => {
    const doc = sampleDoc()
    saveToStorage(doc)
    expect(loadFromStorage()).toEqual(doc)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).version).toBe(1)
  })

  it('returns null for missing or malformed storage', () => {
    expect(loadFromStorage()).toBeNull()
    localStorage.setItem(STORAGE_KEY, 'broken{')
    expect(loadFromStorage()).toBeNull()
    localStorage.setItem(STORAGE_KEY, '{"version":9}')
    expect(loadFromStorage()).toBeNull()
  })
})

describe('startAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('autosave debounces to a single write', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem')
    useDocumentStore.getState().loadDoc(sampleDoc())
    const stop = startAutosave()
    for (let i = 0; i < 5; i++) {
      useDocumentStore.getState().mutate((d) => {
        d.nodes.a!.x = i
      })
    }
    vi.advanceTimersByTime(1000)
    const writes = spy.mock.calls.filter(([k]) => k === STORAGE_KEY)
    expect(writes).toHaveLength(1)
    stop()
    spy.mockRestore()
  })

  it('the returned function stops further writes', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem')
    useDocumentStore.getState().loadDoc(sampleDoc())
    const stop = startAutosave()
    stop()
    useDocumentStore.getState().mutate((d) => {
      d.nodes.a!.x = 99
    })
    vi.advanceTimersByTime(2000)
    expect(spy.mock.calls.filter(([k]) => k === STORAGE_KEY)).toHaveLength(0)
    spy.mockRestore()
  })

  it('a pending write is cancelled on stop', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem')
    useDocumentStore.getState().loadDoc(sampleDoc())
    const stop = startAutosave()
    useDocumentStore.getState().mutate((d) => {
      d.nodes.a!.x = 1
    })
    stop()
    vi.advanceTimersByTime(2000)
    expect(spy.mock.calls.filter(([k]) => k === STORAGE_KEY)).toHaveLength(0)
    spy.mockRestore()
  })
})
