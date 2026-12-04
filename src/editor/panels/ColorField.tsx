import { useEffect, useState } from 'react'

export interface ColorFieldProps {
  /** null means the selection disagrees. */
  value: string | null
  label: string
  onChange: (hex: string) => void
}

const HEX = /^#[0-9a-fA-F]{6}$/

/**
 * A color swatch backed by a native color input, plus a #RRGGBB text field.
 * The text field commits on Enter or blur when it holds a valid hex color;
 * invalid drafts revert.
 */
export function ColorField({ value, label, onChange }: ColorFieldProps) {
  const shown = value ?? ''
  const [draft, setDraft] = useState<string | null>(null)

  useEffect(() => {
    setDraft(null)
  }, [value])

  const text = draft ?? shown

  const commit = (raw: string): void => {
    const t = raw.trim()
    const normalized = t.startsWith('#') ? t : `#${t}`
    setDraft(null)
    if (HEX.test(normalized) && normalized.toLowerCase() !== (value ?? '').toLowerCase()) {
      onChange(normalized.toUpperCase())
    }
  }

  return (
    <div className="color-field">
      <input
        type="color"
        aria-label={`${label}色板`}
        className="color-swatch"
        value={HEX.test(shown) ? shown : '#000000'}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
      />
      <input
        type="text"
        aria-label={label}
        className="color-hex"
        value={value === null && draft === null ? '混合' : text}
        placeholder="#RRGGBB"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => {
          if (draft !== null) commit(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(text)
          else if (e.key === 'Escape') {
            setDraft(null)
            e.currentTarget.blur()
          }
        }}
      />
    </div>
  )
}
