// @vitest-environment jsdom
// Client-side translation of a view: the strings named in `i18n` follow the client's language, and a language
// switch keeps what the user typed but has not sent.
import { describe, it, expect, afterEach, afterAll } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import ViewHarness from './widget-view.harness.svelte'
import PinnedHarness from './widget-pinned.harness.svelte'
import { resetWidgetModels } from './model.svelte'
import { setChatI18n } from '../i18n'
import type { WidgetHandlers, WidgetViewData } from './types'
import dump from '../../../../test-data/chat/server-views.json'

const items = dump.items as unknown as { name: string, example: string, role: string, view: WidgetViewData }[]
// cleaning_offer for the guest: header, a rows label, a number field (the counter price) and two submits, all keyed.
const offer = () => structuredClone(items.find((i) => i.name === 'cleaning_offer' && i.example === 'open' && i.role === 'guest')!.view)

const dictionaries: Record<string, Record<string, string>> = {
  ru: { 'chats.price_request': 'Запрос цены', 'common.price': 'Цена', 'common.offer_a_price': 'Предложить цену', 'common.accept': 'Принять', 'chat.widget.pinned_title': 'Ждут вас' },
  kk: { 'chats.price_request': 'Баға сұрауы', 'common.accept': 'Қабылдау' }
}
let language = 'en'
setChatI18n((key, opts) => dictionaries[language]?.[key] ?? opts?.defaultValue ?? key)

let comp: any = null
let target: HTMLElement

function mountIn(component: any, props: Record<string, unknown>) {
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(component, { target, props: props as any })
  flushSync()
  return comp
}
const switchTo = (next: string) => {
  language = next
  comp.setLocale(next)
  flushSync()
}
const q = (id: string) => target.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
const label = (id: string) => {
  const el = target.querySelector(`[data-action-id="${id}"]`) as HTMLElement
  const main = el.getAttribute('data-testid') === 'widget-action' ? el : el.querySelector('[data-testid="widget-action"]')
  return main!.textContent!.trim()
}
const priceInput = () => target.querySelector('[data-testid="widget-field"][data-field-key="price"] input') as HTMLInputElement

afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  document.body.innerHTML = ''
  resetWidgetModels()
  language = 'en'
})

afterAll(() => {
  setChatI18n((key, opts) => (opts && typeof opts.defaultValue === 'string' ? opts.defaultValue : key))
})

describe('widget translation on the client', () => {
  it('a language switch translates the header, labels and buttons and keeps the typed price', () => {
    mountIn(ViewHarness, { view: offer(), locale: 'en' })
    expect(q('widget-header')!.textContent).toContain('Price request')
    expect(label('accept')).toBe('Accept')

    const input = priceInput()
    input.value = '12500'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    flushSync()

    switchTo('ru')
    expect(q('widget-header')!.textContent).toContain('Запрос цены')
    expect(label('accept')).toBe('Принять')
    expect(label('counter')).toBe('Предложить цену')
    expect(q('widget-block-rows')!.textContent).toContain('Цена')
    expect(target.querySelector('[data-field-key="price"]')!.textContent).toContain('Цена')
    expect(priceInput().value).toBe('12500')

    // A key missing on this language shows the server text, not the key.
    switchTo('kk')
    expect(q('widget-header')!.textContent).toContain('Баға сұрауы')
    expect(label('accept')).toBe('Қабылдау')
    expect(label('counter')).toBe('Offer a price')
    expect(priceInput().value).toBe('12500')
  })

  it('the kit strings follow the language too', () => {
    const view = { ...offer(), provenance: 'agent' as const }
    mountIn(ViewHarness, { view, locale: 'en' })
    expect(q('widget-provenance')!.textContent).toBe('From the assistant')
    dictionaries.ru['chat.widget.from_agent'] = 'От ассистента'
    try {
      switchTo('ru')
      expect(q('widget-provenance')!.textContent).toBe('От ассистента')
    } finally {
      delete dictionaries.ru['chat.widget.from_agent']
    }
  })

  it('the detail view is translated page by page and on a switch', async () => {
    const detail: WidgetViewData = {
      ...offer(),
      actions: [],
      blocks: [{ type: 'rows', alt: 'Price', rows: [{ label: 'Price', value: '1' }] }],
      i18n: [{ path: ['header', 'title'], key: 'chats.price_request' }, { path: ['blocks', 0, 'rows', 0, 'label'], key: 'common.price' }]
    }
    const handlers = {
      act: async () => ({ status: 'ok', view: offer() }),
      detail: async () => ({ view: structuredClone(detail) })
    } as unknown as WidgetHandlers
    const view = { ...offer(), actions: [{ id: 'more', label: 'More', style: 'secondary' as const, kind: 'open' as const }], i18n: [] }
    mountIn(ViewHarness, { view, handlers, locale: 'en' })
    ;(target.querySelector('[data-action-id="more"]') as HTMLElement).click()
    for (let i = 0; i < 3; i++) await Promise.resolve()
    await new Promise((r) => setTimeout(r, 0))
    flushSync()
    const dialog = () => document.querySelector('[data-testid="widget-detail"]') as HTMLElement
    expect(dialog().textContent).toContain('Price request')
    switchTo('ru')
    expect(dialog().textContent).toContain('Запрос цены')
    expect(dialog().textContent).toContain('Цена')
  })

  it('the pinned strip translates titles and hints with its locale', () => {
    mountIn(PinnedHarness, { items: [{ messageId: 'm1', view: offer() }], onSelect: () => {}, locale: 'en' })
    expect(q('widget-pinned-item')!.textContent).toContain('Price request')
    expect(q('widget-pinned-hint')!.textContent).toBe('Accept')
    switchTo('ru')
    expect(q('widget-pinned-item')!.textContent).toContain('Запрос цены')
    expect(q('widget-pinned-hint')!.textContent).toBe('Принять')
    expect(q('widget-pinned')!.getAttribute('aria-label')).toBe('Ждут вас')
  })
})
