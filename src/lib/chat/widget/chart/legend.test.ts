import { describe, expect, it } from 'vitest'
import { legendRows } from './legend'

// Ten px a character: an item is its text plus 15.5 px of the color box.
const rows = (names: string[], width: number) => legendRows(names, width, (text) => text.length * 10)

describe('legendRows', () => {
  it('names that fit share a row, the next one wraps', () => {
    expect(rows(['aaaaa', 'bbbbb', 'ccccc'], 300)).toBe(1)
    expect(rows(['aaaaa', 'bbbbb', 'ccccc'], 200)).toBe(2)
    expect(rows(['aaaaa', 'bbbbb', 'ccccc'], 100)).toBe(3)
  })

  it('a name wider than the chart takes one row, not two', () => {
    expect(rows(['a'.repeat(40)], 100)).toBe(1)
    expect(rows(['a'.repeat(40), 'b'], 100)).toBe(2)
  })
})
