import { describe, expect, it } from 'vitest'
import { resolveCommand } from './shortcuts'

const key = (k: string, mods: Partial<KeyboardEventInit> = {}): KeyboardEvent =>
  new KeyboardEvent('keydown', { key: k, ...mods })

const plain = { targetIsEditable: false }
const editable = { targetIsEditable: true }

describe('resolveCommand', () => {
  it('maps V R O P T C to tools', () => {
    expect(resolveCommand(key('v'), plain)).toBe('tool.select')
    expect(resolveCommand(key('r'), plain)).toBe('tool.rect')
    expect(resolveCommand(key('o'), plain)).toBe('tool.ellipse')
    expect(resolveCommand(key('p'), plain)).toBe('tool.pen')
    expect(resolveCommand(key('t'), plain)).toBe('tool.text')
    expect(resolveCommand(key('c'), plain)).toBe('tool.connector')
    // The line and hand tools are gone.
    expect(resolveCommand(key('l'), plain)).toBeNull()
    expect(resolveCommand(key('h'), plain)).toBeNull()
  })

  it('is case-insensitive for tool letters', () => {
    expect(resolveCommand(key('V', { shiftKey: true }), plain)).toBe('tool.select')
  })

  it('ignores shortcuts inside inputs and textareas except Escape', () => {
    expect(resolveCommand(key('v'), editable)).toBeNull()
    expect(resolveCommand(key('z', { metaKey: true }), editable)).toBeNull()
    expect(resolveCommand(key('Escape'), editable)).toBe('edit.escape')
  })

  it('maps cmd/ctrl+z to undo and shift+z to redo', () => {
    expect(resolveCommand(key('z', { metaKey: true }), plain)).toBe('edit.undo')
    expect(resolveCommand(key('z', { ctrlKey: true }), plain)).toBe('edit.undo')
    expect(resolveCommand(key('z', { metaKey: true, shiftKey: true }), plain)).toBe('edit.redo')
    expect(resolveCommand(key('Z', { ctrlKey: true, shiftKey: true }), plain)).toBe('edit.redo')
  })

  it('maps cmd+d duplicate, cmd+g group, shift+cmd+g ungroup', () => {
    expect(resolveCommand(key('d', { metaKey: true }), plain)).toBe('edit.duplicate')
    expect(resolveCommand(key('g', { ctrlKey: true }), plain)).toBe('edit.group')
    expect(resolveCommand(key('g', { metaKey: true, shiftKey: true }), plain)).toBe('edit.ungroup')
  })

  it('maps Delete and Backspace to delete', () => {
    expect(resolveCommand(key('Delete'), plain)).toBe('edit.delete')
    expect(resolveCommand(key('Backspace'), plain)).toBe('edit.delete')
  })

  it('maps cmd+] and shift+cmd+] to order commands', () => {
    expect(resolveCommand(key(']', { metaKey: true }), plain)).toBe('order.forward')
    expect(resolveCommand(key('[', { ctrlKey: true }), plain)).toBe('order.backward')
    expect(resolveCommand(key(']', { metaKey: true, shiftKey: true }), plain)).toBe('order.front')
    expect(resolveCommand(key('[', { ctrlKey: true, shiftKey: true }), plain)).toBe('order.back')
  })

  it('maps view commands', () => {
    expect(resolveCommand(key('0', { metaKey: true }), plain)).toBe('view.fit')
    expect(resolveCommand(key('1', { ctrlKey: true }), plain)).toBe('view.zoom100')
    expect(resolveCommand(key('=', { metaKey: true }), plain)).toBe('view.zoomIn')
    expect(resolveCommand(key('+', { metaKey: true }), plain)).toBe('view.zoomIn')
    expect(resolveCommand(key('-', { metaKey: true }), plain)).toBe('view.zoomOut')
  })

  it('maps Enter to enterPath and Escape to escape', () => {
    expect(resolveCommand(key('Enter'), plain)).toBe('edit.enterPath')
    expect(resolveCommand(key('Escape'), plain)).toBe('edit.escape')
  })

  it('does not fire when a modifier-only key is pressed', () => {
    expect(resolveCommand(key('Shift', { shiftKey: true }), plain)).toBeNull()
    expect(resolveCommand(key('Control', { ctrlKey: true }), plain)).toBeNull()
    expect(resolveCommand(key('Meta', { metaKey: true }), plain)).toBeNull()
    expect(resolveCommand(key('Alt', { altKey: true }), plain)).toBeNull()
  })

  it('unmodified z alone is not undo', () => {
    expect(resolveCommand(key('z'), plain)).toBeNull()
  })

  it('unknown keys return null', () => {
    expect(resolveCommand(key('F9'), plain)).toBeNull()
  })
})
