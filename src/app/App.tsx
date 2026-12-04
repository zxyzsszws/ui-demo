import './styles/global.css'
import { useEffect, useState } from 'react'
import { useKeyboard } from '@/editor/keyboard/useKeyboard'
import { setViewportSize } from '@/editor/keyboard/shortcuts'
import { loadFromStorage, startAutosave } from '@/editor/io/persist'
import { AlignBar } from '@/editor/panels/AlignBar'
import { LayersPanel } from '@/editor/panels/LayersPanel'
import { PropertiesPanel } from '@/editor/panels/PropertiesPanel'
import { TopBar } from '@/editor/panels/TopBar'
import { Canvas } from '@/editor/render/Canvas'
import { Toolbar } from '@/editor/panels/Toolbar'
import { useDocumentStore } from '@/editor/store/documentStore'

export default function App() {
  useKeyboard()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Restore the persisted document once, then autosave every change.
  useEffect(() => {
    const saved = loadFromStorage()
    if (saved) useDocumentStore.getState().loadDoc(saved)
    return startAutosave()
  }, [])

  // Keep view commands aware of the real canvas size.
  useEffect(() => {
    const measure = (): void => {
      const el = document.querySelector('.app-canvas')
      if (!el) return
      const r = el.getBoundingClientRect()
      setViewportSize({ width: r.width, height: r.height })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return (
    <div className="app-shell">
      <TopBar />
      <div className="app-body">
        <Toolbar />
        <main className="app-canvas">
          <Canvas />
        </main>
        <button
          type="button"
          className="sidebar-toggle"
          aria-label={sidebarOpen ? '收起面板' : '展开面板'}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((v) => !v)}
        >
          面板
        </button>
        <aside
          className={`app-sidebar${sidebarOpen ? ' is-open' : ''}`}
          data-testid="sidebar"
          aria-label="属性与图层"
        >
          <section className="sidebar-section" aria-label="属性">
            <AlignBar />
            <PropertiesPanel />
          </section>
          <section className="sidebar-section" aria-label="图层">
            <LayersPanel />
          </section>
        </aside>
        <p className="mobile-hint">建议在桌面端使用</p>
      </div>
    </div>
  )
}
