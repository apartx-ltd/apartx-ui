// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './widget-pinned.harness.svelte'
import { widgetFixtures } from './fixtures'
import type { WidgetViewData } from './types'

let comp: any = null
let target: HTMLElement

function render(items: { messageId: string, view: WidgetViewData }[], onSelect: (id: string) => void = () => {}) {
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(Harness, { target, props: { items, onSelect } as any })
  flushSync()
}

const settle = async () => {
  flushSync()
  await new Promise((r) => setTimeout(r, 0))
  flushSync()
}
const titled = (title: string): WidgetViewData => ({ ...structuredClone(widgetFixtures.state_active), header: { title } })
const all = (id: string) => Array.from(document.querySelectorAll(`[data-testid="${id}"]`)) as HTMLElement[]

afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  document.body.innerHTML = ''
})

describe('widget pinned', () => {
  it('пустой список ничего не рисует', () => {
    render([])
    expect(all('widget-pinned')).toHaveLength(0)
    expect(target.innerHTML.replace(/<!--.*?-->/g, '').trim()).toBe('')
  })

  it('один элемент: заголовок вида; клик зовёт onSelect с messageId', () => {
    const onSelect = vi.fn()
    render([{ messageId: 'm1', view: titled('Item A') }], onSelect)
    const region = all('widget-pinned')[0]
    expect(region.getAttribute('role')).toBe('region')
    expect(region.getAttribute('aria-label')).toBe('Waiting for you')
    const row = all('widget-pinned-item')[0]
    expect(row.getAttribute('data-message-id')).toBe('m1')
    expect(row.textContent).toContain('Item A')
    expect(row.textContent).toContain('Confirm')
    expect(all('widget-pinned-more')).toHaveLength(0)
    row.click()
    expect(onSelect).toHaveBeenCalledWith('m1')
  })

  it('три элемента: первый и «+2»; раскрытие показывает все; выбор зовёт onSelect', async () => {
    const onSelect = vi.fn()
    render([
      { messageId: 'm1', view: titled('Item A') },
      { messageId: 'm2', view: titled('Item B') },
      { messageId: 'm3', view: titled('Item C') }
    ], onSelect)
    expect(all('widget-pinned-item')[0].getAttribute('data-message-id')).toBe('m1')
    const more = all('widget-pinned-more')[0]
    expect(more.textContent).toContain('+2')
    more.click()
    await settle()
    const options = all('widget-pinned-option')
    expect(options.map((o) => o.getAttribute('data-message-id'))).toEqual(['m1', 'm2', 'm3'])
    options[1].click()
    await settle()
    expect(onSelect).toHaveBeenCalledWith('m2')
    expect(all('widget-pinned-option')).toHaveLength(0)
  })

  it('вид без header: показан alt первого блока', () => {
    const view: WidgetViewData = { ...structuredClone(widgetFixtures.state_active), header: undefined, blocks: [{ type: 'text', alt: 'Block alt', text: 'x' }] }
    render([{ messageId: 'm1', view }])
    expect(all('widget-pinned-item')[0].textContent).toContain('Block alt')
  })
})

describe('widget pinned: hint and counter', () => {
  const withActions = (actions: WidgetViewData['actions']): WidgetViewData => ({ ...titled('Item A'), actions })
  const hintText = () => all('widget-pinned-hint')[0]?.textContent?.trim()

  it('hint: primary submit is preferred over the first submit', () => {
    render([{ messageId: 'm1', view: withActions([
      { id: 's', label: 'Secondary', style: 'secondary', kind: 'submit' },
      { id: 'p', label: 'Primary', style: 'primary', kind: 'submit' }
    ]) }])
    expect(hintText()).toBe('Primary')
  })

  it('hint: a disabled submit is skipped; open/link actions are not hints', () => {
    render([{ messageId: 'm1', view: withActions([
      { id: 'p', label: 'Primary', style: 'primary', kind: 'submit', disabled: true },
      { id: 'o', label: 'Open', style: 'primary', kind: 'open' },
      { id: 's', label: 'Secondary', style: 'secondary', kind: 'submit' }
    ]) }])
    expect(hintText()).toBe('Secondary')
  })

  it('hint: no submit → no hint', () => {
    render([{ messageId: 'm1', view: withActions([{ id: 'o', label: 'Open', style: 'primary', kind: 'open' }]) }])
    expect(all('widget-pinned-hint')).toHaveLength(0)
  })

  it('the +N counter has screen-reader text "N more"', () => {
    render([
      { messageId: 'm1', view: titled('Item A') },
      { messageId: 'm2', view: titled('Item B') },
      { messageId: 'm3', view: titled('Item C') }
    ])
    const more = all('widget-pinned-more')[0]
    expect(more.querySelector('.sr-only')!.textContent).toBe('2 more')
    expect(more.querySelector('[aria-hidden="true"]')!.textContent).toBe('+2')
  })
})
