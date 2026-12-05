import { useEffect, useRef } from 'react'
import { isLabelable } from '@/editor/kinds'
import { EMPTY_LABEL, LABEL_FONT_SIZE, labelColor } from '@/editor/model/label'
import type { ConnectorArrow, ConnectorCurve, SceneNode, TextAlign } from '@/editor/model/types'
import { useDocumentStore } from '@/editor/store/documentStore'
import { useSelectionStore } from '@/editor/store/selectionStore'
import { ColorField } from './ColorField'
import { NumberInput } from './NumberInput'
import { Section } from './Section'

/** The common value of a field across the selection; null when they disagree. */
function common<T>(nodes: SceneNode[], get: (n: SceneNode) => T): T | null {
  if (nodes.length === 0) return null
  const first = get(nodes[0]!)
  return nodes.every((n) => get(n) === first) ? first : null
}

const FONTS = [
  'Inter',
  'Helvetica, Arial, sans-serif',
  'Segoe UI',
  'Roboto',
  'Georgia',
  'Times New Roman',
  'Menlo',
  'JetBrains Mono',
]

const WEIGHTS = [400, 500, 600, 700]

const ALIGNMENTS: { value: TextAlign; label: string }[] = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中对齐' },
  { value: 'right', label: '右对齐' },
]

const ARROWS: { value: ConnectorArrow; label: string }[] = [
  { value: 'none', label: '无' },
  { value: 'end', label: '终点' },
  { value: 'both', label: '两端' },
]

const CURVES: { value: ConnectorCurve; label: string }[] = [
  { value: 'straight', label: '直线' },
  { value: 'curved', label: '曲线' },
]

/** Debounce window that coalesces rapid property edits into one history step. */
const COMMIT_DELAY = 300

/**
 * The properties sidebar for the current selection.
 *
 * Fields show the common value across selected nodes (混合 when they
 * disagree) and write to every selected node. Edits open a transaction on
 * the first change and close it 300ms after the last, so a burst of typing
 * or stepping is one undo step.
 */
export function PropertiesPanel() {
  const doc = useDocumentStore((s) => s.doc)
  const selectedIds = useSelectionStore((s) => s.selectedIds)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const open = useRef(false)

  const nodes = selectedIds
    .map((id) => doc.nodes[id])
    .filter((n): n is SceneNode => n !== undefined)

  // Close any pending transaction when the panel unmounts or the selection changes.
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
      if (open.current) {
        useDocumentStore.getState().end()
        open.current = false
      }
    }
  }, [selectedIds])

  if (nodes.length === 0) {
    return <p className="panel-empty">未选中图形</p>
  }

  /** Write a patch to every selected node inside the debounced transaction. */
  const edit = (patch: (n: SceneNode) => Partial<SceneNode> | null): void => {
    const store = useDocumentStore.getState()
    if (!open.current) {
      store.begin('属性')
      open.current = true
    }
    store.mutate((draft) => {
      for (const id of selectedIds) {
        const node = draft.nodes[id]
        if (!node) continue
        const p = patch(node)
        if (p) Object.assign(node, p)
      }
    })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      if (open.current) {
        useDocumentStore.getState().end()
        open.current = false
      }
    }, COMMIT_DELAY)
  }

  const setField = (field: 'x' | 'y' | 'width' | 'height' | 'rotation', min?: number) => (v: number) => {
    edit(() => ({ [field]: min !== undefined ? Math.max(min, v) : v }))
  }

  const allRects = nodes.every((n) => n.type === 'rect')
  const allTexts = nodes.every((n) => n.type === 'text')
  const allConnectors = nodes.every((n) => n.type === 'connector')
  const allLabelable = nodes.every((n) => isLabelable(n))
  const fill = common(nodes, (n) => n.fill?.color ?? null)
  const strokeColor = common(nodes, (n) => n.stroke?.color ?? null)
  const strokeWidth = common(nodes, (n) => n.stroke?.width ?? 0)
  const opacityPct = common(nodes, (n) => Math.round(n.opacity * 100))
  const autoWidthOff = allTexts && nodes.every((n) => n.type === 'text' && !n.autoWidth)

  return (
    <div className="properties-panel">
      {!allConnectors && (
        <Section title="位置与尺寸">
          <div className="field-grid">
            <NumberInput label="X" value={common(nodes, (n) => n.x)} onCommit={setField('x')} />
            <NumberInput label="Y" value={common(nodes, (n) => n.y)} onCommit={setField('y')} />
            <NumberInput label="宽" value={common(nodes, (n) => n.width)} min={1} onCommit={setField('width', 1)} />
            <NumberInput label="高" value={common(nodes, (n) => n.height)} min={1} onCommit={setField('height', 1)} />
            <NumberInput label="旋转" value={common(nodes, (n) => n.rotation)} onCommit={setField('rotation')} />
            {allRects && (
              <NumberInput
                label="圆角"
                value={common(nodes, (n) => (n.type === 'rect' ? n.cornerRadius : 0))}
                min={0}
                onCommit={(v) => edit((n) => (n.type === 'rect' ? { cornerRadius: v } : null))}
              />
            )}
          </div>
        </Section>
      )}

      {allConnectors && (
        <Section title="连线">
          <label className="select-field">
            <span className="number-field-label">线条</span>
            <select
              aria-label="线条"
              value={common(nodes, (n) => (n.type === 'connector' ? n.curve : '')) ?? ''}
              onChange={(e) => {
                const curve = e.target.value as ConnectorCurve
                edit((n) => (n.type === 'connector' ? { curve } : null))
              }}
            >
              <option value="" disabled>
                混合
              </option>
              {CURVES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="select-field">
            <span className="number-field-label">箭头</span>
            <select
              aria-label="箭头"
              value={common(nodes, (n) => (n.type === 'connector' ? n.arrow : '')) ?? ''}
              onChange={(e) => {
                const arrow = e.target.value as ConnectorArrow
                edit((n) => (n.type === 'connector' ? { arrow } : null))
              }}
            >
              <option value="" disabled>
                混合
              </option>
              {ARROWS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </Section>
      )}

      {allLabelable && (
        <Section title="图形文字">
          <div className="field-grid">
            <label className="number-field">
              <span className="number-field-label">内容</span>
              <input
                type="text"
                aria-label="图形文字"
                value={common(nodes, (n) => n.label?.text ?? '') ?? ''}
                onChange={(e) => {
                  const text = e.target.value
                  edit((n) => ({ label: { ...(n.label ?? EMPTY_LABEL), text } }))
                }}
              />
            </label>
            <NumberInput
              label="图形字号"
              value={common(nodes, (n) => n.label?.fontSize ?? LABEL_FONT_SIZE)}
              min={1}
              onCommit={(v) => edit((n) => ({ label: { ...(n.label ?? EMPTY_LABEL), fontSize: v } }))}
            />
          </div>
          <ColorField
            label="文字颜色"
            value={common(nodes, (n) => labelColor(n, n.label ?? EMPTY_LABEL))}
            onChange={(hex) => edit((n) => ({ label: { ...(n.label ?? EMPTY_LABEL), color: hex } }))}
          />
        </Section>
      )}

      {!allConnectors && (
        <Section title="填充">
          <ColorField
            label="填充颜色"
            value={fill}
            onChange={(hex) =>
              edit((n) => ({ fill: { type: 'solid', color: hex, opacity: n.fill?.opacity ?? 1 } }))
            }
          />
        </Section>
      )}

      <Section title="描边">
        <ColorField
          label="描边颜色"
          value={strokeColor}
          onChange={(hex) =>
            edit((n) => ({
              stroke: {
                color: hex,
                width: n.stroke?.width ?? 1,
                opacity: n.stroke?.opacity ?? 1,
                dash: n.stroke?.dash ?? null,
                cap: n.stroke?.cap ?? 'butt',
                join: n.stroke?.join ?? 'miter',
              },
            }))
          }
        />
        <NumberInput
          label="描边宽度"
          value={strokeWidth}
          min={0}
          onCommit={(v) =>
            edit((n) =>
              n.stroke ? { stroke: { ...n.stroke, width: v } } : null,
            )
          }
        />
      </Section>

      <Section title="图层不透明度">
        <NumberInput
          label="不透明度"
          value={opacityPct}
          min={0}
          onCommit={(v) => edit(() => ({ opacity: Math.min(100, v) / 100 }))}
        />
      </Section>

      {allTexts && (
        <Section title="文本">
          <label className="select-field">
            <span className="number-field-label">字体</span>
            <select
              aria-label="字体"
              value={common(nodes, (n) => (n.type === 'text' ? n.fontFamily : '')) ?? ''}
              onChange={(e) => {
                const family = e.target.value
                edit((n) => (n.type === 'text' ? { fontFamily: family } : null))
              }}
            >
              <option value="" disabled>
                混合
              </option>
              {FONTS.map((f) => (
                <option key={f} value={f}>
                  {f.split(',')[0]}
                </option>
              ))}
            </select>
          </label>
          <div className="field-grid">
            <NumberInput
              label="字号"
              value={common(nodes, (n) => (n.type === 'text' ? n.fontSize : 0))}
              min={1}
              onCommit={(v) => edit((n) => (n.type === 'text' ? { fontSize: v } : null))}
            />
            <NumberInput
              label="行高"
              value={common(nodes, (n) => (n.type === 'text' ? n.lineHeight : 0))}
              min={0.5}
              step={0.1}
              onCommit={(v) => edit((n) => (n.type === 'text' ? { lineHeight: v } : null))}
            />
          </div>
          <label className="select-field">
            <span className="number-field-label">字重</span>
            <select
              aria-label="字重"
              value={String(common(nodes, (n) => (n.type === 'text' ? n.fontWeight : 0)) ?? '')}
              onChange={(e) => {
                const weight = Number(e.target.value)
                edit((n) => (n.type === 'text' ? { fontWeight: weight } : null))
              }}
            >
              <option value="" disabled>
                混合
              </option>
              {WEIGHTS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
          <div className="align-buttons" role="group" aria-label="对齐">
            {ALIGNMENTS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-label={label}
                title={label}
                aria-pressed={common(nodes, (n) => (n.type === 'text' ? n.align : '')) === value}
                disabled={!autoWidthOff}
                onClick={() => edit((n) => (n.type === 'text' ? { align: value } : null))}
              >
                {label.slice(0, 1)}
              </button>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}
