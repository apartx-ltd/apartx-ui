import { describe, it, expect, vi } from 'vitest'
import { localizeView } from './localize'
import type { ChatT } from '../types'
import type { WidgetViewData } from './types'
import dump from '../../../../test-data/chat/server-views.json'

const items = dump.items as unknown as { name: string, example: string, role: string, view: WidgetViewData }[]

const base = (): WidgetViewData => ({
  schema: 2,
  name: 'sample',
  layout: 'card',
  provenance: 'system',
  state: 'active',
  version: 1,
  header: { title: 'Price request' },
  blocks: [
    { type: 'rows', alt: 'Price: 100', rows: [{ label: 'Price', value: '100' }] },
    { type: 'section', alt: 'More', title: 'More', blocks: [{ type: 'rows', alt: 'Note', rows: [{ label: 'Note', value: 'x' }] }] }
  ],
  actions: [
    { id: 'accept', label: 'Accept', style: 'primary', kind: 'submit' },
    { id: 'decline', label: 'Decline', kind: 'submit' }
  ]
} as unknown as WidgetViewData)

const ru: Record<string, string> = { 'common.accept': 'Принять', 'common.note': 'Заметка' }
const tRu: ChatT = (key, opts) => ru[key] ?? opts?.defaultValue ?? key

describe('localizeView', () => {
  it('translates the string a record points at and leaves the source alone', () => {
    const view = { ...base(), i18n: [{ path: ['actions', 0, 'label'], key: 'common.accept' }] }
    const before = structuredClone(view)
    const out = localizeView(view, tRu)
    expect(out.actions[0].label).toBe('Принять')
    expect(view).toEqual(before)
    expect(out).not.toBe(view)
    expect(out.actions).not.toBe(view.actions)
    expect(out.actions[1]).toBe(view.actions[1])
    expect(out.blocks).toBe(view.blocks)
    expect(out.header).toBe(view.header)
  })

  it('walks into nested sections', () => {
    const view = { ...base(), i18n: [{ path: ['blocks', 1, 'blocks', 0, 'rows', 0, 'label'], key: 'common.note' }] }
    const out = localizeView(view, tRu) as any
    expect(out.blocks[1].blocks[0].rows[0].label).toBe('Заметка')
    expect(out.blocks[0]).toBe(view.blocks[0])
    expect((view.blocks[1] as any).blocks[0].rows[0].label).toBe('Note')
  })

  it('applies several records sharing a prefix', () => {
    const view = {
      ...base(),
      i18n: [{ path: ['actions', 0, 'label'], key: 'common.accept' }, { path: ['actions', 1, 'label'], key: 'common.decline' }]
    }
    const out = localizeView(view, (key, opts) => (key === 'common.decline' ? 'Отклонить' : tRu(key, opts)))
    expect(out.actions.map((a) => a.label)).toEqual(['Принять', 'Отклонить'])
    expect(view.actions.map((a) => a.label)).toEqual(['Accept', 'Decline'])
  })

  it('hands t the params with the view string as defaultValue', () => {
    const t = vi.fn<ChatT>(() => 'x')
    const view = { ...base(), i18n: [{ path: ['header', 'title'], key: 'chats.price_request', params: { count: 2, ok: true, defaultValue: 'no' } }] }
    localizeView(view, t)
    expect(t).toHaveBeenCalledWith('chats.price_request', { count: 2, ok: true, defaultValue: 'Price request' })
  })

  it('keeps the view string when t gives back the key or an empty string', () => {
    const view = {
      ...base(),
      i18n: [{ path: ['actions', 0, 'label'], key: 'common.accept' }, { path: ['header', 'title'], key: 'chats.price_request' }]
    }
    const out = localizeView(view, (key) => (key === 'common.accept' ? key : ''))
    expect(out.actions[0].label).toBe('Accept')
    expect(out.header!.title).toBe('Price request')
  })

  it('skips a record with a dead path, a non-string target or a prototype step', () => {
    const view = {
      ...base(),
      i18n: [
        { path: ['actions', 5, 'label'], key: 'a' },
        { path: ['blocks', 0, 'rows'], key: 'b' },
        { path: ['actions', 'length'], key: 'c' },
        { path: ['__proto__', 'toString'], key: 'd' },
        { path: ['constructor', 'name'], key: 'e' },
        { path: [], key: 'f' },
        { path: 'actions.0.label', key: 'g' },
        { path: ['actions', 0, 'label'] },
        null,
        { path: ['actions', 0, 'label'], key: 'common.accept' }
      ]
    } as unknown as WidgetViewData
    const before = structuredClone(view)
    let out!: WidgetViewData
    expect(() => { out = localizeView(view, () => 'X') }).not.toThrow()
    expect(out.actions[0].label).toBe('X')
    expect(out.blocks).toBe(view.blocks)
    expect(({} as any).toString).toBe(Object.prototype.toString)
    expect(view).toEqual(before)
  })

  it.each(['id', 'key', 'value'])('skips a record that ends on an identifier (%s)', (last) => {
    const view = {
      ...base(),
      blocks: [{ type: 'select', alt: 'Pick', options: [{ id: 'a', key: 'a', value: 'a', label: 'A' }] }],
      i18n: [{ path: ['blocks', 0, 'options', 0, last], key: 'common.accept' }]
    } as unknown as WidgetViewData
    const out = localizeView(view, () => 'X')
    expect(out).toEqual(view)
    expect(out.blocks).toBe(view.blocks)
  })

  it('returns the same object for a view without i18n', () => {
    const view = base()
    expect(localizeView(view, () => 'X')).toBe(view)
    const empty = { ...base(), i18n: [] }
    expect(localizeView(empty, () => 'X')).toBe(empty)
  })

  describe('server views dump', () => {
    it('carries i18n records', () => {
      expect(items.some((item) => (item.view.i18n?.length ?? 0) > 0)).toBe(true)
    })

    items.forEach((item) => {
      it(`${item.name} / ${item.example} / ${item.role}: keys and texts agree`, () => {
        const view = structuredClone(item.view)
        // Every record points at a string of the view.
        for (const record of view.i18n ?? []) {
          let node: any = view
          for (const step of record.path) node = node?.[step]
          expect(typeof node, `${record.key} at ${record.path.join('.')}`).toBe('string')
        }
        expect(localizeView(view, (_key, opts) => opts!.defaultValue)).toEqual(item.view)
        // A translating t reaches every record.
        const marked = localizeView(view, (_key, opts) => `«${opts!.defaultValue}»`)
        for (const record of view.i18n ?? []) {
          let node: any = marked
          for (const step of record.path) node = node?.[step]
          expect(node).toMatch(/^«[\s\S]*»$/)
        }
      })
    })
  })
})
