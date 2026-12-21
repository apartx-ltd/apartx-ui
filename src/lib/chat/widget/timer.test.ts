import { describe, it, expect } from 'vitest'
import { remaining, nextTick } from './timer'

const at = (iso: string) => Date.parse(iso)
const UNTIL = '2030-01-01T02:14:00.000Z'

describe('widget timer: remaining', () => {
  it('hours and minutes, minutes floored', () => {
    expect(remaining(UNTIL, at('2030-01-01T00:00:00Z'), 'en')).toBe('2 hr 14 min')
    expect(remaining(UNTIL, at('2030-01-01T00:00:30Z'), 'en')).toBe('2 hr 13 min')
  })

  it('whole hours drop the zero minutes', () => {
    expect(remaining(UNTIL, at('2030-01-01T00:14:00Z'), 'en')).toBe('2 hr')
  })

  it('days and hours past a day', () => {
    expect(remaining('2030-01-02T02:30:00Z', at('2030-01-01T00:00:00Z'), 'en')).toBe('1 day 2 hr')
  })

  it('minutes only under an hour', () => {
    expect(remaining(UNTIL, at('2030-01-01T01:14:01Z'), 'en')).toBe('59 min')
    expect(remaining(UNTIL, at('2030-01-01T02:12:30Z'), 'en')).toBe('1 min')
  })

  it('seconds in the last minute, rounded up', () => {
    expect(remaining(UNTIL, at('2030-01-01T02:13:30Z'), 'en')).toBe('30 sec')
    expect(remaining(UNTIL, at('2030-01-01T02:13:59.500Z'), 'en')).toBe('1 sec')
  })

  it('null once elapsed or for an invalid date', () => {
    expect(remaining(UNTIL, at(UNTIL), 'en')).toBeNull()
    expect(remaining(UNTIL, at('2030-01-01T03:00:00Z'), 'en')).toBeNull()
    expect(remaining('not a date', at(UNTIL), 'en')).toBeNull()
  })

  it('units follow the locale', () => {
    expect(remaining(UNTIL, at('2030-01-01T00:00:00Z'), 'ru')).toBe('2 ч 14 мин')
  })
})

describe('widget timer: nextTick', () => {
  it('a minute while more than a minute is left, then lands on the last minute', () => {
    expect(nextTick(10 * 60_000)).toBe(60_000)
    expect(nextTick(90_000)).toBe(30_000)
  })

  it('a second in the last minute', () => {
    expect(nextTick(60_000)).toBe(1000)
    expect(nextTick(400)).toBe(400)
  })
})
