import type { Money, WidgetValue } from './types'

export function formatMoney(money: Money, locale: string): string {
  try {
    const probe = new Intl.NumberFormat(locale, { style: 'currency', currency: money.currency, currencyDisplay: 'narrowSymbol' })
    const digits = probe.resolvedOptions().maximumFractionDigits ?? 2
    return probe.format(money.value / 10 ** digits)
  } catch {
    const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(money.value / 100)
    return `${number} ${money.currency}`
  }
}

const dateOnly = /^\d{4}-\d{2}-\d{2}$/

export function formatDate(value: string, opts: { locale: string, tz?: string }): string {
  if (dateOnly.test(value)) {
    return new Intl.DateTimeFormat(opts.locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  try {
    return new Intl.DateTimeFormat(opts.locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: opts.tz }).format(date)
  } catch {
    return new Intl.DateTimeFormat(opts.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  }
}

export function formatValue(value: WidgetValue | null | undefined, locale: string): string {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'object') return String(value)
  if ('money' in value && value.money) return formatMoney(value.money, locale)
  if ('date' in value && typeof value.date === 'string') return formatDate(value.date, { locale, tz: value.tz })
  return ''
}

export function formatBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let size = bytes
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++ }
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(size)
  return `${number} ${units[unit]}`
}
