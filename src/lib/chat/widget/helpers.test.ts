import { describe, it, expect } from 'vitest'
import { pressKey, safeHref, widgetTitle } from './helpers'
import type { WidgetViewData } from './types'

describe('widget helpers', () => {
  it('pressKey: UUIDv4 shape, unique per call', () => {
    const keys = Array.from({ length: 50 }, () => pressKey())
    expect(new Set(keys).size).toBe(50)
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('safeHref: http, https, mailto, tel pass (trimmed, any case)', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a')
    expect(safeHref('  HTTP://example.com ')).toBe('HTTP://example.com')
    expect(safeHref('mailto:a@b.c')).toBe('mailto:a@b.c')
    expect(safeHref('TEL:+100')).toBe('TEL:+100')
  })

  it('safeHref: javascript:, data:, relative and non-strings → undefined', () => {
    expect(safeHref('javascript:alert(1)')).toBeUndefined()
    expect(safeHref(' JaVaScript:alert(1)')).toBeUndefined()
    expect(safeHref('java\nscript:alert(1)')).toBeUndefined()
    expect(safeHref('data:text/html,<b>x</b>')).toBeUndefined()
    expect(safeHref('/relative/path')).toBeUndefined()
    expect(safeHref('example.com')).toBeUndefined()
    expect(safeHref('//example.com')).toBeUndefined()
    expect(safeHref('')).toBeUndefined()
    expect(safeHref(undefined)).toBeUndefined()
    expect(safeHref(42)).toBeUndefined()
  })

  it('widgetTitle: header title, else the first block alt, else empty', () => {
    const base = { schema: 1, name: 'n', layout: 'line', provenance: 'system', state: 'done', version: 1, actions: [] } as const
    expect(widgetTitle({ ...base, header: { title: 'Title' }, blocks: [{ type: 'text', alt: 'Alt', text: 'x' }] } as WidgetViewData)).toBe('Title')
    expect(widgetTitle({ ...base, blocks: [{ type: 'text', alt: 'Alt', text: 'x' }] } as WidgetViewData)).toBe('Alt')
    expect(widgetTitle({ ...base, blocks: [] } as WidgetViewData)).toBe('')
  })
})
