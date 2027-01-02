import { describe, it, expect, afterEach } from 'vitest'
import { chartHeight, missingInput, pressKey, safeHref, visibleActions, widgetTitle } from './helpers'
import { resetWidgetModels, widgetModel } from './model.svelte'
import type { ChartBlock, ChoiceBlock, FieldsBlock, UploadBlock, WidgetAction, WidgetBlock, WidgetField, WidgetInput, WidgetViewData } from './types'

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

describe('missingInput', () => {
  afterEach(() => resetWidgetModels())

  /** The missing keys of a card with these blocks, its input taken from the model (view values under the draft). */
  const missing = (blocks: WidgetBlock[], draft: WidgetInput = {}) => {
    resetWidgetModels()
    const view: WidgetViewData = {
      schema: 1, name: 'n', layout: 'card', provenance: 'system', state: 'active', version: 1, blocks, actions: [act('send', 'submit')]
    }
    const model = widgetModel('m1', view, () => undefined)
    for (const [key, value] of Object.entries(draft)) model.setValue(key, value)
    return missingInput(model.view, model.input)
  }
  const choice = (patch: Partial<ChoiceBlock> = {}): ChoiceBlock =>
    ({ type: 'choice', alt: 'Pick', key: 'pick', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], ...patch })
  const field = (patch: Partial<WidgetField> = {}): FieldsBlock =>
    ({ type: 'fields', alt: 'Form', key: 'form', fields: [{ key: 'name', type: 'text', label: 'Name', required: true, ...patch }] })
  const upload = (patch: Partial<UploadBlock> = {}): UploadBlock => ({ type: 'upload', alt: 'Photos', key: 'photos', ...patch })

  it('choice: one option is needed by default', () => {
    expect(missing([choice()])).toEqual(['pick'])
    expect(missing([choice()], { pick: ['a'] })).toEqual([])
    expect(missing([choice({ selected: ['a'] })])).toEqual([])
    expect(missing([choice({ selected: ['a'] })], { pick: [] })).toEqual(['pick'])
  })

  it('choice: `min` sets how many; 0 makes it optional', () => {
    expect(missing([choice({ min: 0 })])).toEqual([])
    expect(missing([choice({ multi: true, min: 2 })], { pick: ['a'] })).toEqual(['pick'])
    expect(missing([choice({ multi: true, min: 2 })], { pick: ['a', 'b'] })).toEqual([])
  })

  it('readonly blocks are never missing', () => {
    expect(missing([choice({ readonly: true })])).toEqual([])
    expect(missing([{ ...field(), readonly: true }])).toEqual([])
    expect(missing([upload({ minFiles: 1, readonly: true })])).toEqual([])
  })

  it('fields: a required text is missing when empty; an optional one never', () => {
    expect(missing([field()])).toEqual(['form.name'])
    expect(missing([field()], { form: { name: '' } })).toEqual(['form.name'])
    expect(missing([field()], { form: { name: 'a' } })).toEqual([])
    expect(missing([field({ value: 'a' })])).toEqual([])
    expect(missing([field({ value: 'a' })], { form: {} })).toEqual(['form.name'])
    expect(missing([field({ required: false })], { form: { name: '' } })).toEqual([])
  })

  it('fields: whitespace counts as filled — the server accepts it, the kit is never stricter', () => {
    expect(missing([field()], { form: { name: '   ' } })).toEqual([])
  })

  it('fields: a required toggle = false and number = 0 are filled; without a value both are missing', () => {
    expect(missing([field({ type: 'toggle' })], { form: { name: false } })).toEqual([])
    expect(missing([field({ type: 'toggle' })])).toEqual(['form.name'])
    expect(missing([field({ type: 'number' })], { form: { name: 0 } })).toEqual([])
    expect(missing([field({ type: 'number' })], { form: { name: undefined } })).toEqual(['form.name'])
  })

  it('fields: a required select is missing until an option is picked', () => {
    const select = field({ type: 'select', options: [{ id: 'x', label: 'X' }] })
    expect(missing([select])).toEqual(['form.name'])
    expect(missing([select], { form: { name: 'x' } })).toEqual([])
  })

  it('fields: a required dateRange needs both ends', () => {
    const range = field({ type: 'dateRange' })
    expect(missing([range])).toEqual(['form.name'])
    expect(missing([range], { form: { name: { from: '2027-01-02' } } })).toEqual(['form.name'])
    expect(missing([range], { form: { name: { to: '2027-01-05' } } })).toEqual(['form.name'])
    expect(missing([range], { form: { name: { from: '2027-01-02', to: '2027-01-05' } } })).toEqual([])
  })

  it('upload: `minFiles` uploaded files are needed, none by default', () => {
    expect(missing([upload()])).toEqual([])
    expect(missing([upload({ minFiles: 1 })])).toEqual(['photos'])
    expect(missing([upload({ minFiles: 1 })], { photos: ['f1'] })).toEqual([])
    expect(missing([upload({ minFiles: 1, files: [{ fileId: 'f1', name: 'a', status: 'failed' }] })])).toEqual(['photos'])
  })

  it('blocks inside a section count too, in the order of the view', () => {
    expect(missing([{ type: 'section', alt: 'More', title: 'More', blocks: [choice(), field()] }, upload({ minFiles: 1 })]))
      .toEqual(['pick', 'form.name', 'photos'])
  })

  it('a view without input blocks has nothing missing', () => {
    expect(missing([{ type: 'text', alt: 'Text', text: 'Hello' }])).toEqual([])
    expect(missing([])).toEqual([])
  })
})

describe('chartHeight: horizontal bars', () => {
  const rows = (n: number, count = 1, over: Partial<ChartBlock> = {}): ChartBlock => ({
    type: 'chart', alt: 'Chart', kind: 'bar', horizontal: true, labels: Array.from({ length: n }, (_, i) => `Item ${i}`),
    series: Array.from({ length: count }, (_, s) => ({ label: `S${s}`, values: Array.from({ length: n }, () => 1) })), ...over
  })

  it('grows with the number of labels, from the usual minimum', () => {
    expect([2, 4, 9, 12, 31].map((n) => chartHeight(rows(n)))).toEqual([180, 180, 210, 270, 650])
  })

  it('side-by-side bars make the row taller; a stack and a line over bars do not', () => {
    expect(chartHeight(rows(12, 2))).toBe(30 + 12 * 24 + 28)
    expect(chartHeight(rows(31, 3))).toBe(30 + 31 * 28 + 28)
    expect(chartHeight(rows(12, 3, { stacked: true }))).toBe(30 + 12 * 20 + 28)
    const mixed = rows(12, 2)
    mixed.series[1].kind = 'line'
    expect(chartHeight(mixed)).toBe(30 + 12 * 20 + 28)
  })

  it('vertical bars keep their height', () => {
    expect(chartHeight(rows(31, 1, { horizontal: false }))).toBe(180)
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
