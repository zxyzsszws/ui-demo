import type { ReactNode } from 'react'

/** A titled group of property fields in the sidebar. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel-section" aria-label={title}>
      <h3 className="panel-section-title">{title}</h3>
      <div className="panel-section-body">{children}</div>
    </section>
  )
}
