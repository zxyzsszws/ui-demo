import { describe, expect, it } from 'vitest'
import { pathToSvgD } from './bezier'

describe('pathToSvgD', () => {
  it('emits M C L Z for a mixed path', () => {
    expect(
      pathToSvgD(
        [
          { x: 0, y: 0, handleIn: null, handleOut: { x: 10, y: 0 } },
          { x: 50, y: 50, handleIn: null, handleOut: null },
        ],
        true,
      ),
    ).toBe('M 0 0 C 10 0 50 50 50 50 Z')
  })

  it('leaves an open path unclosed', () => {
    expect(
      pathToSvgD(
        [
          { x: 0, y: 0, handleIn: null, handleOut: null },
          { x: 10, y: 10, handleIn: null, handleOut: null },
        ],
        false,
      ),
    ).toBe('M 0 0 L 10 10')
  })

  it('closes with a curve when the end handles are set', () => {
    expect(
      pathToSvgD(
        [
          { x: 0, y: 0, handleIn: { x: 0, y: -10 }, handleOut: null },
          { x: 40, y: 0, handleIn: null, handleOut: { x: 0, y: 10 } },
        ],
        true,
      ),
    ).toBe('M 0 0 L 40 0 C 40 10 0 -10 0 0 Z')
  })

  it('returns an empty string for fewer than two points', () => {
    expect(pathToSvgD([], true)).toBe('')
    expect(pathToSvgD([{ x: 1, y: 2, handleIn: null, handleOut: null }], true)).toBe('')
  })
})
