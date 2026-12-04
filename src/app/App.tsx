import './styles/global.css'
import { TopBar } from '@/editor/panels/TopBar'
import { Canvas } from '@/editor/render/Canvas'
import { Toolbar } from '@/editor/panels/Toolbar'

export default function App() {
  return (
    <div className="app-shell">
      <TopBar />
      <div className="app-body">
        <Toolbar />
        <main className="app-canvas">
          <Canvas />
        </main>
        <aside className="app-sidebar" data-testid="sidebar" aria-label="属性与图层">
          <section className="sidebar-section" aria-label="属性" />
          <section className="sidebar-section" aria-label="图层" />
        </aside>
      </div>
    </div>
  )
}
