import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NumberInput } from './NumberInput'

function setup(props: Partial<Parameters<typeof NumberInput>[0]> = {}) {
  const onCommit = vi.fn()
  render(<NumberInput value={100} label="宽" onCommit={onCommit} {...props} />)
  const input = screen.getByLabelText('宽') as HTMLInputElement
  return { input, onCommit }
}

describe('NumberInput', () => {
  it('shows the value', () => {
    const { input } = setup()
    expect(input.value).toBe('100')
  })

  it('shows 混合 when the value is null', () => {
    const { input } = setup({ value: null })
    expect(input.value).toBe('混合')
  })

  it('commits a valid number on Enter', () => {
    const { input, onCommit } = setup()
    fireEvent.change(input, { target: { value: '200' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledWith(200)
  })

  it('commits on blur', () => {
    const { input, onCommit } = setup()
    fireEvent.change(input, { target: { value: '42.5' } })
    fireEvent.blur(input)
    expect(onCommit).toHaveBeenCalledWith(42.5)
  })

  it('reverts on Escape without committing', () => {
    const { input, onCommit } = setup()
    fireEvent.change(input, { target: { value: '999' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.value).toBe('100')
  })

  it.each(['', '-', '1e999', 'abc'])('rejects the invalid input %j and reverts', (bad) => {
    const { input, onCommit } = setup()
    fireEvent.change(input, { target: { value: bad } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.value).toBe('100')
  })

  it('does not commit an unchanged value', () => {
    const { input, onCommit } = setup()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('steps up with ArrowUp by the given step', () => {
    const onCommit = vi.fn()
    const { rerender } = render(<NumberInput value={100} label="宽" step={2} onCommit={onCommit} />)
    const input = screen.getByLabelText('宽') as HTMLInputElement
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(onCommit).toHaveBeenCalledWith(102)
    // The parent applies the commit; the field then shows the new value.
    rerender(<NumberInput value={102} label="宽" step={2} onCommit={onCommit} />)
    expect(input.value).toBe('102')
  })

  it('steps down with ArrowDown', () => {
    const { input, onCommit } = setup()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(onCommit).toHaveBeenCalledWith(99)
  })

  it('shift multiplies the step by ten', () => {
    const { input, onCommit } = setup()
    fireEvent.keyDown(input, { key: 'ArrowUp', shiftKey: true })
    expect(onCommit).toHaveBeenCalledWith(110)
  })

  it('respects the minimum when stepping', () => {
    const { input, onCommit } = setup({ value: 1, min: 1 })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    // Already at the minimum: nothing to commit.
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.value).toBe('1')
  })

  it('clamps a committed value to the minimum', () => {
    const { input, onCommit } = setup({ min: 1 })
    fireEvent.change(input, { target: { value: '-5' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCommit).toHaveBeenCalledWith(1)
  })

  it('steps from zero when the value is mixed', () => {
    const { input, onCommit } = setup({ value: null })
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(onCommit).toHaveBeenCalledWith(1)
  })

  it('is disabled when asked', () => {
    const { input } = setup({ disabled: true })
    expect(input).toBeDisabled()
  })

  it('follows external value changes when not being edited', () => {
    const onCommit = vi.fn()
    const { rerender } = render(<NumberInput value={100} label="宽" onCommit={onCommit} />)
    rerender(<NumberInput value={300} label="宽" onCommit={onCommit} />)
    expect((screen.getByLabelText('宽') as HTMLInputElement).value).toBe('300')
  })
})
