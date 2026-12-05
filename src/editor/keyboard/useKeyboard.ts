import { useEffect } from 'react'
import { useUIStore } from '@/editor/store/uiStore'
import { getTool } from '@/editor/tools/toolRegistry'
import { resolveCommand, runCommand } from './shortcuts'

/** Whether the event target is a text-entry element. */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  )
}

/**
 * Global keyboard handling. The active tool sees a key first (the pen needs
 * Enter, Escape and Backspace while it draws); a key it does not consume then
 * resolves to a command and runs it. Holding Space marks the canvas as
 * panning: dragging with it held moves the viewport, whatever tool is active.
 * Listeners are removed on unmount.
 */
export function useKeyboard(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const editable = isEditable(e.target)
      if (e.key === ' ' && !editable) {
        e.preventDefault()
        useUIStore.getState().setSpaceHeld(true)
        return
      }
      if (!editable) {
        const tool = getTool(useUIStore.getState().activeTool)
        if (tool?.onKeyDown?.(e)) {
          e.preventDefault()
          return
        }
      }
      const cmd = resolveCommand(e, { targetIsEditable: editable })
      if (cmd) {
        e.preventDefault()
        runCommand(cmd)
      }
    }

    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.key === ' ') useUIStore.getState().setSpaceHeld(false)
    }

    // A key released while the window is unfocused never reaches keyup.
    const onBlur = (): void => useUIStore.getState().setSpaceHeld(false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])
}
