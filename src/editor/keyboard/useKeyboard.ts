import { useEffect } from 'react'
import { getTool } from '@/editor/tools/toolRegistry'
import { useUIStore, type ToolKind } from '@/editor/store/uiStore'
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
 * Global keyboard handling: the active tool sees the key first (the pen
 * finishes on Enter and undoes a point on Backspace); if it declines, the
 * keydown resolves to a command and runs it. Holding Space temporarily
 * switches to the hand tool and releasing restores the previous tool.
 * Listeners are removed on unmount.
 */
export function useKeyboard(): void {
  useEffect(() => {
    let spaceHeld = false
    let toolBeforeSpace: ToolKind | null = null

    const onKeyDown = (e: KeyboardEvent): void => {
      const editable = isEditable(e.target)
      if (e.key === ' ' && !editable) {
        e.preventDefault()
        if (!spaceHeld) {
          spaceHeld = true
          toolBeforeSpace = useUIStore.getState().activeTool
          useUIStore.getState().setTool('hand')
        }
        return
      }
      // The tool owns keys that are about its own in-progress state.
      if (!editable && getTool(useUIStore.getState().activeTool)?.onKeyDown?.(e)) {
        e.preventDefault()
        return
      }
      const cmd = resolveCommand(e, { targetIsEditable: editable })
      if (cmd) {
        e.preventDefault()
        runCommand(cmd)
      }
    }

    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.key === ' ' && spaceHeld) {
        spaceHeld = false
        if (toolBeforeSpace) useUIStore.getState().setTool(toolBeforeSpace)
        toolBeforeSpace = null
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [])
}
