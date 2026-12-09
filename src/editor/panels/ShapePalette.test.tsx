import { fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useUIStore } from '@/editor/store/uiStore'
import { ShapePalette } from './ShapePalette'
import { Toolbar } from './Toolbar'

beforeEach(() => {
  useUIStore.setState({ activeTool: 'select', draft: null, marquee: null })
})

describe('ShapePalette', () => {
  it('lists every flowchart shape', () => {
    const { getAllByRole } = render(<ShapePalette onPick={() => {}} />)
    expect(getAllByRole('button')).toHaveLength(12)
  })

  it('activates the picked shape and reports the pick', () => {
    const onPick = vi.fn()
    const { getByRole } = render(<ShapePalette onPick={onPick} />)
    fireEvent.click(getByRole('button', { name: '菱形' }))
    expect(useUIStore.getState().activeTool).toBe('diamond')
    expect(onPick).toHaveBeenCalled()
  })
})

describe('Toolbar with the shape palette', () => {
  it('opens the palette from the rail and hands the canvas the picked shape', () => {
    const { getByRole, queryByRole } = render(<Toolbar />)
    expect(queryByRole('group', { name: '流程图形状' })).toBeNull()
    fireEvent.click(getByRole('button', { name: '形状' }))
    expect(getByRole('group', { name: '流程图形状' })).not.toBeNull()
    fireEvent.click(getByRole('button', { name: '圆柱' }))
    expect(useUIStore.getState().activeTool).toBe('cylinder')
  })

  it('marks the rail button as pressed while a shape is active', () => {
    const { getByRole } = render(<Toolbar />)
    const button = getByRole('button', { name: '形状' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(button)
    fireEvent.click(getByRole('button', { name: '菱形' }))
    expect(getByRole('button', { name: '形状' })).toHaveAttribute('aria-pressed', 'true')
  })
})
