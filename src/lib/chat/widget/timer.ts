const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const unit = (locale: string, name: 'day' | 'hour' | 'minute' | 'second', value: number) =>
  new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay: 'short' }).format(value)

/** Time left until `until` in the viewer's locale ("2 hr 14 min", "30 sec"); null once elapsed or invalid. */
export function remaining(until: string, now: number, locale: string): string | null {
  const left = Date.parse(until) - now
  if (!(left > 0)) return null
  if (left < MINUTE) return unit(locale, 'second', Math.ceil(left / 1000))
  if (left < HOUR) return unit(locale, 'minute', Math.floor(left / MINUTE))
  const [big, small, bigUnit, smallUnit] = left < DAY
    ? [Math.floor(left / HOUR), Math.floor((left % HOUR) / MINUTE), 'hour', 'minute'] as const
    : [Math.floor(left / DAY), Math.floor((left % DAY) / HOUR), 'day', 'hour'] as const
  const head = unit(locale, bigUnit, big)
  return small > 0 ? `${head} ${unit(locale, smallUnit, small)}` : head
}

/** Delay of the next tick: a minute while more than a minute is left (landing on the last minute), then a second. */
export function nextTick(left: number): number {
  if (left > MINUTE) return Math.min(MINUTE, left - MINUTE)
  return Math.min(1000, left)
}
