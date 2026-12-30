// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './widget-feed.harness.svelte'
import WidgetView from './WidgetView.svelte'
import { widgetFixtures } from './fixtures'
import { resetWidgetModels } from './model.svelte'
import { registerChatDefaults } from '../register-defaults'
import { resolveComponents, setMessageRendererRegistry, setSlotContext } from '../registry.svelte'
import type { Message as ChatMessage } from '../types'
import type { WidgetHandlers, WidgetViewData } from './types'

let comp: any = null
let target: HTMLElement

const fx = (name: string) => structuredClone(widgetFixtures[name])
const bump = (view: WidgetViewData, patch: Partial<WidgetViewData> = {}): WidgetViewData => ({ ...view, version: view.version + 1, ...patch })
const msg = (widget: Record<string, unknown> | undefined): ChatMessage => ({
  _id: 'w1', chatId: 'c', userId: 'peer', type: 'widget', createdAt: new Date('2026-12-09T10:00:00Z'), meta: { widget }
}) as ChatMessage

function render(message: ChatMessage, opts: { menuOnClick?: boolean, onContextMenu?: (info: any) => void } = {}) {
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(Harness, { target, props: { message, ...opts } as any })
  flushSync()
  return comp
}
function remove() {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
}

const q = (id: string) => target.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
const row = () => q('chat-message')!
const action = (id: string) => target.querySelector(`[data-action-id="${id}"]`) as HTMLButtonElement | null
const noteInput = () => target.querySelector('[data-testid="widget-field"][data-field-key="note"] input') as HTMLInputElement
const typeInto = (el: HTMLInputElement, value: string) => {
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}
const settle = async () => {
  flushSync()
  for (let i = 0; i < 3; i++) await Promise.resolve()
  await new Promise((r) => setTimeout(r, 0))
  flushSync()
}

let handlers: WidgetHandlers

beforeEach(() => {
  registerChatDefaults()
  setMessageRendererRegistry({})
  handlers = { act: vi.fn(async () => ({ status: 'ok' as const, view: bump(fx('state_active'), { state: 'done' }) })) }
  setSlotContext(() => ({ widget: handlers, language: 'en' }))
})
afterEach(() => {
  remove()
  resetWidgetModels()
  setSlotContext(() => ({}))
  vi.restoreAllMocks()
})

describe('widget in feed', () => {
  it('layout function: a line view is centred without a bubble; a card sits in the bubble', () => {
    render(msg({ view: fx('line') }))
    expect(row().getAttribute('data-layout')).toBe('center')
    expect(row().querySelector('.bg-surface-container.max-w-\\[80\\%\\]')).toBeNull()
    expect(q('widget')!.getAttribute('data-layout')).toBe('line')
    remove()
    resetWidgetModels() // same message id: the cached model would keep the line view

    render(msg({ view: fx('state_active') }))
    expect(row().hasAttribute('data-layout')).toBe(false)
    expect(row().querySelector('.bg-surface-container')).toBeTruthy()
    expect(q('widget')!.getAttribute('data-layout')).toBe('card')
  })

  it('a widget message in Message draws the card; handlers come from the slot context `widget`', async () => {
    render(msg({ view: fx('state_active') }))
    expect(q('widget')!.getAttribute('data-version')).toBe('1')
    action('confirm')!.click()
    await settle()
    expect(handlers.act).toHaveBeenCalledTimes(1)
    expect((handlers.act as any).mock.calls[0][0]).toMatchObject({ messageId: 'w1', actionId: 'confirm', version: 1 })
  })

  it('a message without view shows meta.widget.text; without it — update_app', () => {
    render(msg({ text: 'Mirror text' }))
    expect(q('widget')).toBeNull()
    expect(q('widget-fallback')!.textContent).toBe('Mirror text')
    remove()

    render(msg(undefined))
    expect(q('widget-fallback')!.textContent).toBe('Update the app to see this message')
  })

  it('unmounting and remounting the row keeps the typed text', () => {
    const message = msg({ view: fx('state_active') })
    render(message)
    typeInto(noteInput(), 'Typed by hand')
    remove()

    render(message)
    expect(noteInput().value).toBe('Typed by hand')
  })

  it('a new message with a higher version (live update) redraws the card; typed text in active stays', () => {
    const view = fx('state_active')
    render(msg({ view }))
    typeInto(noteInput(), 'Typed by hand')

    comp.setMessage(msg({ view: bump(view, { header: { title: 'Updated title' } }) }))
    flushSync()
    expect(q('widget')!.getAttribute('data-version')).toBe('2')
    expect(q('widget-header')!.textContent).toContain('Updated title')
    expect(noteInput().value).toBe('Typed by hand')
  })

  it('a click on a widget button does not reach the row click handler; contextmenu on the card still opens the menu', () => {
    const onContextMenu = vi.fn()
    render(msg({ view: fx('state_active') }), { menuOnClick: true, onContextMenu })
    action('confirm')!.click()
    flushSync()
    expect(onContextMenu).not.toHaveBeenCalled()

    q('widget')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    flushSync()
    expect(onContextMenu).toHaveBeenCalledTimes(1)
  })

  it('active → processing keeps the card body (same blocks), it only becomes inert', () => {
    const view = fx('state_active')
    render(msg({ view }))
    const before = q('widget-body')!
    const count = before.querySelectorAll('[data-testid="widget-blocks"] > *').length
    expect(count).toBeGreaterThan(0)
    const inert = (el: HTMLElement) => el.hasAttribute('inert') || (el as any).inert === true
    expect(inert(before)).toBe(false)

    comp.setMessage(msg({ view: bump(view, { state: 'processing' }) }))
    flushSync()
    const after = q('widget-body')!
    expect(after).toBe(before)
    expect(after.querySelectorAll('[data-testid="widget-blocks"] > *').length).toBe(count)
    expect(inert(after)).toBe(true)
    expect(after.getAttribute('aria-disabled')).toBe('true')
  })

  it('estimateHeight: line 32; a card with 3 rows and two buttons — 56 + 84 + 56', () => {
    const estimate = resolveComponents('widget').estimateHeight!
    expect(estimate(msg({ view: fx('line') }))).toBe(32)
    const card = { ...fx('rows'), actions: fx('state_active').actions }
    expect(estimate(msg({ view: card }))).toBe(56 + 84 + 56)
    expect(estimate(msg({ text: 'Mirror text' }))).toBeUndefined()
  })

  it('estimateHeight: a carousel is counted by its tiles, taller when any has a picture; chips and list as before', () => {
    const estimate = resolveComponents('widget').estimateHeight!
    const block = (variant: string | undefined, options: unknown[]) =>
      estimate(msg({ view: { layout: 'card', blocks: [{ type: 'choice', key: 'k', variant, options }] } }))
    const plain = { id: 'a', label: 'A' }
    const pictured = { id: 'b', label: 'B', imageUrl: 'b.png' }
    expect(block('carousel', [plain, plain])).toBe(56 + 84)
    expect(block('carousel', [plain, pictured])).toBe(56 + 84 + 130)
    expect(block('chips', [plain, pictured])).toBe(56 + 48)
    expect(block(undefined, [plain, pictured])).toBe(56 + 48)
    expect(block('list', [plain, pictured])).toBe(56 + 88)
    expect(estimate(msg({ view: { layout: 'card', blocks: [{ type: 'choice', variant: 'carousel' }] } }))).toBe(56 + 84)
  })

  it('in the bubble the card root is frameless: no border, background or outer padding of its own', () => {
    render(msg({ view: fx('state_active') }))
    const card = q('widget')!
    expect(card.getAttribute('data-frameless')).toBe('true')
    expect(card.classList.contains('border')).toBe(false)
    expect(card.classList.contains('bg-surface')).toBe(false)
    expect(card.classList.contains('p-4')).toBe(false)
    expect(target.querySelector('[class*="data-[layout=card]"]')).toBeNull()
  })

  it('a standalone WidgetView keeps the card frame', () => {
    target = document.createElement('div')
    document.body.appendChild(target)
    comp = mount(WidgetView, { target, props: { messageId: 'w2', view: fx('state_active') } })
    flushSync()
    const card = q('widget')!
    expect(card.hasAttribute('data-frameless')).toBe(false)
    expect(card.classList.contains('border')).toBe(true)
    expect(card.classList.contains('bg-surface')).toBe(true)
    expect(card.classList.contains('p-4')).toBe(true)
  })
})

describe('widget in feed: malformed views', () => {
  it('a view without blocks shows the fallback and does not throw', () => {
    render(msg({ view: { ...fx('state_active'), blocks: undefined }, text: 'Mirror text' }))
    expect(q('widget')).toBeNull()
    expect(q('widget-fallback')!.textContent).toBe('Mirror text')
  })

  it('a block that throws while rendering: the boundary shows the fallback', () => {
    render(msg({ view: { ...fx('state_active'), blocks: [null] } }))
    expect(q('widget-fallback')!.textContent).toBe('Update the app to see this message')
  })

  it('estimateHeight on garbage returns undefined; missing arrays are tolerated', () => {
    const estimate = resolveComponents('widget').estimateHeight!
    expect(estimate(msg({ view: { layout: 'card', blocks: [null] } }))).toBeUndefined()
    expect(estimate(msg({ view: 'garbage' }))).toBeUndefined()
    expect(estimate(msg({ view: { layout: 'card' } }))).toBe(56)
    expect(estimate(msg({ view: { layout: 'card', blocks: [{ type: 'rows' }, { type: 'section' }] } }))).toBe(56 + 0 + 40)
  })
})
