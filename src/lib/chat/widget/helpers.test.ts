import { describe, it, expect } from 'vitest'
import { pressKey, safeHref, visibleActions, widgetTitle } from './helpers'
import type { WidgetAction, WidgetViewData } from './types'

const act = (id: string, kind: WidgetAction['kind'], patch: Partial<WidgetAction> = {}): WidgetAction =>
  ({ id, label: id, style: 'secondary', kind, ...patch })
const all = [
  act('approve', 'submit'),
  act('rows', 'open'),
  act('site', 'link', { url: 'https://example.com' }),
  act('page', 'route', { route: 'page' })
]
const can = { outdated: false, canOpen: true, canRoute: true }
const ids = (actions: WidgetAction[]) => actions.map((a) => a.id)

describe('visibleActions', () => {
  it('active card → every action', () => {
    expect(ids(visibleActions(all, { state: 'active', ...can }))).toEqual(['approve', 'rows', 'site', 'page'])
    expect(ids(visibleActions(all, { state: 'done', ...can }))).toEqual(['approve', 'rows', 'site', 'page'])
  })

  it('expired / cancelled → only the detail openers', () => {
    expect(ids(visibleActions(all, { state: 'expired', ...can }))).toEqual(['rows'])
    expect(ids(visibleActions(all, { state: 'cancelled', ...can }))).toEqual(['rows'])
  })

  it('closed without openers → nothing', () => {
    expect(visibleActions([act('approve', 'submit'), act('site', 'link', { url: 'https://example.com' })], { state: 'expired', ...can })).toEqual([])
    expect(visibleActions([], { state: 'cancelled', ...can })).toEqual([])
  })

  it('an opener needs a detail handler, closed or not', () => {
    expect(ids(visibleActions(all, { state: 'active', ...can, canOpen: false }))).toEqual(['approve', 'site', 'page'])
    expect(visibleActions(all, { state: 'expired', ...can, canOpen: false })).toEqual([])
  })

  it('outdated hides submit; route needs canRoute and a route; link needs a safe url', () => {
    expect(ids(visibleActions(all, { state: 'active', ...can, outdated: true }))).toEqual(['rows', 'site', 'page'])
    expect(ids(visibleActions(all, { state: 'active', ...can, canRoute: false }))).toEqual(['approve', 'rows', 'site'])
    expect(ids(visibleActions([act('page', 'route'), act('bad', 'link', { url: 'javascript:alert(1)' })], { state: 'active', ...can }))).toEqual([])
  })
})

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
