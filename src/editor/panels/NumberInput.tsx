import { useEffect, useRef, useState } from 'react'

export interface NumberInputProps {
  /** null means the selection disagrees; shown as 混合. */
  value: number | null
  label: string
  min?: number
  step?: number
  onCommit: (v: number) => void
  disabled?: boolean
}

const MIXED = '混合'

function format(v: number): string {
  return String(Math.round(v * 1000) / 1000)
}

/** Parse a draft strictly: empty, lone minus and non-finite results are invalid. */
function parse(text: string): number | null {
  const t = text.trim()
  if (t === '' || t === '-' || t === '+' || t === '.') return null
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}

/**
 * A numeric field with a string draft while editing.
 *
 * Enter and blur commit; Escape reverts; ArrowUp/Down step (Shift ×10).
 * Invalid drafts never reach onCommit and revert to the current value.
 * Values clamp to `min` when given. Unchanged values do not commit.
 */
export function NumberInput({ value, label, min, step = 1, onCommit, disabled }: NumberInputProps) {
  const shown = value === null ? MIXED : format(value)
  const [draft, setDraft] = useState<string | null>(null)
  const ref = useRef<HTMLInputElement>(null)

  // Follow external changes whenever the field is not being edited.
  useEffect(() => {
    setDraft(null)
  }, [value])

  const text = draft ?? shown

  const clamp = (v: number): number => (min !== undefined ? Math.max(min, v) : v)

  const commit = (raw: string): void => {
    const parsed = parse(raw)
    if (parsed === null) {
      setDraft(null)
      return
    }
    const next = clamp(parsed)
    setDraft(null)
    if (value === null || next !== value) onCommit(next)
  }

  const stepBy = (dir: 1 | -1, big: boolean): void => {
    const baseValue = value ?? 0
    const next = clamp(baseValue + dir * step * (big ? 10 : 1))
    setDraft(null)
    if (value === null || next !== value) onCommit(next)
  }

  return (
    <label className="number-field">
      <span className="number-field-label">{label}</span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={text}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => {
          if (draft !== null) commit(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit(text)
          } else if (e.key === 'Escape') {
            setDraft(null)
            e.currentTarget.blur()
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            stepBy(1, e.shiftKey)
          } else if (e.key === 'ArrowDown') {
            e.preventDefault()
            stepBy(-1, e.shiftKey)
          }
        }}
      />
    </label>
  )
}
