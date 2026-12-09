// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './blocks-input.harness.svelte'
import { widgetFixtures } from './fixtures'
import { widgetModel, resetWidgetModels } from './model.svelte'
import type { WidgetBlock, WidgetHandlers, WidgetViewData } from './types'

let comp: any = null
let target: HTMLElement

function render(blocks: WidgetBlock[], opts: { handlers?: WidgetHandlers, onRowClick?: () => void, bare?: boolean } = {}) {
  const view = { ...(widgetFixtures.choice_chips as WidgetViewData), blocks }
  const model = widgetModel('m1', view, () => opts.handlers)
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(Harness, { target, props: { blocks, model: opts.bare ? undefined : model, onRowClick: opts.onRowClick } as any })
  flushSync()
  return model
}

const q = (id: string) => target.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
const options = () => Array.from(target.querySelectorAll('[data-testid="widget-choice-option"]')) as HTMLElement[]
const opt = (id: string) => options().find((o) => o.getAttribute('data-option-id') === id)!
const choice = (name: string) => structuredClone(widgetFixtures[name].blocks.find((b) => b.type === 'choice')) as any

afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  resetWidgetModels()
})

describe('widget blocks: choice', () => {
  it('single choice: click sets the model value to [id]; clicking another option replaces it', () => {
    const model = render([choice('choice_chips')])
    expect(q('widget-block-choice')!.querySelector('[role="radiogroup"]')).not.toBeNull()
    expect(opt('a').getAttribute('aria-checked')).toBe('true')
    opt('b').click()
    flushSync()
    expect(model.input.pick).toEqual(['b'])
    expect(opt('b').getAttribute('aria-checked')).toBe('true')
    expect(opt('a').getAttribute('aria-checked')).toBe('false')
    opt('a').click()
    flushSync()
    expect(model.input.pick).toEqual(['a'])
  })

  it('single choice: arrow keys move the selection among enabled options', () => {
    const model = render([choice('choice_chips')])
    opt('a').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(model.input.pick).toEqual(['b'])
    opt('b').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    flushSync()
    expect(model.input.pick).toEqual(['a']) // c is disabled and skipped
  })

  it('single choice: clicking the selected option keeps it, unless min is 0', () => {
    const keep = render([choice('choice_chips')])
    opt('a').click()
    flushSync()
    expect(keep.input.pick).toEqual(['a'])
    unmount(comp); target.remove(); resetWidgetModels()
    const b = { ...choice('choice_chips'), min: 0 }
    const model = render([b])
    opt('a').click()
    flushSync()
    expect(model.input.pick).toEqual([])
  })

  it('multi with max 2: the third option is disabled while two are selected; deselecting is never blocked', () => {
    const b = choice('choice_list')
    b.options[2].disabled = false
    b.max = 2
    b.selected = ['a', 'b']
    const model = render([b])
    expect(q('widget-block-choice')!.querySelector('[role="group"]')).not.toBeNull()
    expect((opt('c') as HTMLButtonElement).disabled).toBe(true)
    expect(opt('a').getAttribute('aria-pressed')).toBe('true')
    opt('c').click()
    flushSync()
    expect(model.input.pick).toEqual(['a', 'b'])
    opt('a').click()
    flushSync()
    expect(model.input.pick).toEqual(['b'])
    expect((opt('c') as HTMLButtonElement).disabled).toBe(false)
  })

  it('readonly: click does not change the value, selected options stay marked', () => {
    const b = { ...choice('choice_chips'), readonly: true }
    const model = render([b])
    expect(opt('a').getAttribute('aria-checked')).toBe('true')
    expect((opt('b') as HTMLButtonElement).disabled).toBe(true)
    opt('b').click()
    flushSync()
    expect(model.input.pick).toEqual(['a'])
    expect(opt('a').getAttribute('aria-checked')).toBe('true')
  })

  it('without a model it renders read-only from block.selected', () => {
    render([choice('choice_chips')], { bare: true })
    expect(opt('a').getAttribute('aria-checked')).toBe('true')
    expect((opt('b') as HTMLButtonElement).disabled).toBe(true)
  })

  it('list: the price is formatted; nested blocks show only under the selected option', () => {
    const b = choice('choice_list')
    render([b])
    expect(opt('a').textContent).toContain('$120.00')
    expect(opt('a').textContent).toContain('First option')
    expect(q('widget-choice-nested')).toBeNull()
    expect(target.textContent).not.toContain('Extra details')
    opt('a').click()
    flushSync()
    expect(target.querySelectorAll('[data-testid="widget-choice-nested"]').length).toBe(1)
    expect(q('widget-choice-nested')!.textContent).toContain('Extra details')
    opt('a').click()
    flushSync()
    expect(target.textContent).not.toContain('Extra details')
  })

  it('carousel: scrolls inside itself and shows option images', () => {
    render([choice('choice_carousel')])
    const scroller = q('widget-choice-carousel')!
    expect(scroller.className).toContain('overflow-x-auto')
    expect(scroller.className).toContain('snap-x')
    expect(target.querySelectorAll('img').length).toBeGreaterThan(0)
    opt('b').click()
    flushSync()
    expect(opt('b').getAttribute('aria-checked')).toBe('true')
  })

  it('the block error is shown with role="alert"; setValue clears it', async () => {
    const handlers: WidgetHandlers = {
      act: vi.fn().mockResolvedValue({ status: 'invalid', view: widgetFixtures.choice_chips, errors: { pick: 'Pick one' } })
    }
    const model = render([choice('choice_chips')], { handlers })
    await model.press({ id: 'go', label: 'Go', style: 'primary', kind: 'submit' })
    flushSync()
    const err = q('widget-block-error')!
    expect(err.getAttribute('role')).toBe('alert')
    expect(err.textContent).toContain('Pick one')
    opt('b').click()
    flushSync()
    expect(q('widget-block-error')).toBeNull()
  })

  it('a click on an option does not bubble to the feed row', () => {
    const onRowClick = vi.fn()
    render([choice('choice_chips')], { onRowClick })
    opt('b').click()
    expect(onRowClick).not.toHaveBeenCalled()
  })
})
