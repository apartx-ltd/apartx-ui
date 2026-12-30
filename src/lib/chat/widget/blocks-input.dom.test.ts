// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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
  comp = mount(Harness, { target, props: { blocks, model: opts.bare ? undefined : model, onRowClick: opts.onRowClick, handlers: opts.handlers } as any })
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

describe('widget blocks: choice carousel strip', () => {
  const TILE = 176
  const STEP = TILE + 12
  const FADE = 24
  const saved: [object, string, PropertyDescriptor | undefined][] = []
  const originalObserver = globalThis.ResizeObserver
  let width = 296
  let onResize: (() => void)[] = []
  let disconnect: ReturnType<typeof vi.fn<() => void>>
  let scrollTo: ReturnType<typeof vi.fn>
  let scrollIntoView: ReturnType<typeof vi.fn>

  const stub = (proto: object, name: string, descriptor: PropertyDescriptor) => {
    saved.push([proto, name, Object.getOwnPropertyDescriptor(proto, name)])
    Object.defineProperty(proto, name, { configurable: true, ...descriptor })
  }
  const isStrip = (el: Element) => el.getAttribute('data-testid') === 'widget-choice-carousel'
  const tileIndex = (el: Element) => el.hasAttribute('data-option-id') ? Array.from(el.parentElement!.children).indexOf(el) : 0
  const strip = () => q('widget-choice-carousel')!
  const contentWidth = (el: Element) => Math.max(width, el.children.length * STEP - 12)

  // jsdom has no layout: a strip `width` wide with 176px tiles and 12px gaps, set up before the mount.
  beforeEach(() => {
    width = 296
    onResize = []
    disconnect = vi.fn()
    scrollTo = vi.fn()
    scrollIntoView = vi.fn()
    stub(HTMLElement.prototype, 'clientWidth', { get(this: HTMLElement) { return isStrip(this) ? width : 0 } })
    stub(HTMLElement.prototype, 'scrollWidth', { get(this: HTMLElement) { return isStrip(this) ? (width === 0 ? 0 : contentWidth(this)) : 0 } })
    stub(HTMLElement.prototype, 'offsetLeft', { get(this: HTMLElement) { return tileIndex(this) * STEP } })
    stub(HTMLElement.prototype, 'offsetWidth', { get(this: HTMLElement) { return this.hasAttribute('data-option-id') ? TILE : 0 } })
    stub(Element.prototype, 'scrollTo', { value: scrollTo, writable: true })
    stub(Element.prototype, 'scrollIntoView', { value: scrollIntoView, writable: true })
    stub(window, 'matchMedia', { value: () => ({ matches: false }), writable: true })
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) { onResize.push(() => cb([], this as unknown as ResizeObserver)) }
      observe() {}
      unobserve() {}
      disconnect = disconnect
    } as unknown as typeof ResizeObserver
  })
  afterEach(() => {
    for (const [proto, name, descriptor] of saved.splice(0).reverse()) {
      if (descriptor) Object.defineProperty(proto, name, descriptor)
      else delete (proto as any)[name]
    }
    globalThis.ResizeObserver = originalObserver
  })

  const scrollStrip = (left: number) => {
    strip().scrollLeft = left
    strip().dispatchEvent(new Event('scroll'))
    flushSync()
  }
  const edges = () => [strip().getAttribute('data-more-start'), strip().getAttribute('data-more-end')]
  const arrows = () => [!!q('widget-choice-prev'), !!q('widget-choice-next')]
  const many = (patch: Record<string, unknown> = {}) => ({ ...choice('choice_carousel_many'), ...patch }) as any

  it('at the start only the far edge has more tiles; at the end only the near one; in between both', () => {
    render([many()])
    expect(edges()).toEqual([null, 'true'])
    expect(arrows()).toEqual([false, true])
    scrollStrip(188)
    expect(edges()).toEqual(['true', 'true'])
    expect(arrows()).toEqual([true, true])
    scrollStrip(5 * STEP - 12 - 296)
    expect(edges()).toEqual(['true', null])
    expect(arrows()).toEqual([true, false])
  })

  it('a strip that fits shows neither edges nor arrows, and no fade', () => {
    width = 686
    render([choice('choice_carousel')])
    expect(edges()).toEqual([null, null])
    expect(arrows()).toEqual([false, false])
    expect(strip().className).not.toContain('mask-image')
  })

  it('a resize updates the edges', () => {
    width = 1200
    render([many()])
    expect(edges()).toEqual([null, null])
    width = 296
    onResize.forEach((run) => run())
    flushSync()
    expect(edges()).toEqual([null, 'true'])
  })

  it('an arrow moves the strip by one tile, never with scrollIntoView', () => {
    render([many()])
    scrollStrip(STEP - FADE)
    q('widget-choice-next')!.click()
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 2 * STEP - FADE, behavior: 'smooth' })
    q('widget-choice-prev')!.click()
    expect(scrollTo).toHaveBeenLastCalledWith({ left: STEP - FADE, behavior: 'smooth' })
    expect(scrollTo.mock.instances.every((el) => el === (strip() as unknown))).toBe(true)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('paging back from the end stops at every tile', () => {
    vi.useFakeTimers()
    try {
      width = 312
      const block = many()
      render([{ ...block, options: block.options.slice(0, 3) }])
      scrollStrip(3 * STEP - 12 - 312)
      expect(edges()).toEqual(['true', null])
      q('widget-choice-prev')!.click()
      expect(scrollTo).toHaveBeenLastCalledWith({ left: STEP - FADE, behavior: 'smooth' })
      scrollStrip(STEP - FADE)
      vi.advanceTimersByTime(200)
      q('widget-choice-prev')!.click()
      expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('a second press while the strip still scrolls goes one stop further; none is left past the last one', () => {
    render([many()])
    const next = q('widget-choice-next')!
    next.click()
    scrollStrip(20)
    next.click()
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 2 * STEP - FADE, behavior: 'smooth' })
    next.click()
    next.click()
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 5 * STEP - 12 - 296, behavior: 'smooth' })
    expect(scrollTo).toHaveBeenCalledTimes(4)
    next.click()
    expect(scrollTo).toHaveBeenCalledTimes(4)
  })

  it('arrows are outside the tab order and the a11y tree; a press neither picks nor reaches the row', () => {
    const onRowClick = vi.fn()
    const model = render([many()], { onRowClick })
    scrollStrip(188)
    for (const id of ['widget-choice-prev', 'widget-choice-next']) {
      const arrow = q(id)!
      expect(arrow.getAttribute('tabindex')).toBe('-1')
      expect(arrow.getAttribute('aria-hidden')).toBe('true')
      arrow.click()
    }
    flushSync()
    expect(onRowClick).not.toHaveBeenCalled()
    expect(model.input.pick ?? []).toEqual([])
  })

  it('opens at the selected tile, at once, with or without a model', () => {
    for (const bare of [true, false]) {
      scrollTo.mockClear()
      render([many({ readonly: true, selected: ['e'] })], { bare })
      expect(scrollTo).toHaveBeenCalledTimes(1)
      expect(scrollTo.mock.instances[0]).toBe(strip())
      const { left, behavior } = scrollTo.mock.calls[0][0]
      expect(left).toBeLessThanOrEqual(4 * STEP)
      expect(left + 296).toBeGreaterThanOrEqual(4 * STEP + TILE)
      expect(behavior).not.toBe('smooth')
      unmount(comp)
      comp = null
      target.remove()
      resetWidgetModels()
    }
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('stops at a tile start, so the snapping does not pull the selected tile out again', () => {
    render([many({ selected: ['c'] })])
    // The nearest full view of tile C lies between the snap points of B and C; it rests clear of the fade.
    expect(scrollTo).toHaveBeenCalledWith({ left: 2 * STEP - FADE, behavior: 'auto' })
  })

  it('a multi choice opens at its first selected tile', () => {
    render([many({ multi: true, max: 5, selected: ['e', 'c'] })])
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo.mock.calls[0][0].left).toBe(2 * STEP - FADE)
  })

  it('a card first laid out hidden is positioned when it gets its width', () => {
    width = 0
    render([many({ selected: ['e'] })])
    scrollTo.mockClear()
    width = 296
    onResize.forEach((run) => run())
    expect(scrollTo).toHaveBeenCalledTimes(1)
    // A later resize leaves the strip where the reader put it.
    width = 280
    onResize.forEach((run) => run())
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('a narrowing strip keeps the selected tile in view, unless the reader has scrolled away from it', () => {
    width = 700
    render([many({ selected: ['c'] })])
    expect(scrollTo).not.toHaveBeenCalled()
    width = 296
    onResize.forEach((run) => run())
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo).toHaveBeenCalledWith({ left: 2 * STEP - FADE, behavior: 'auto' })

    scrollStrip(0)
    width = 280
    onResize.forEach((run) => run())
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('picking a tile past the edge with the keyboard scrolls the strip to it, not the page', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    const model = render([many({ selected: ['a'] })])
    expect(scrollTo).not.toHaveBeenCalled()
    opt('a').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    flushSync()
    expect(model.input.pick).toEqual(['b'])
    expect(scrollTo).toHaveBeenCalledWith({ left: STEP - FADE, behavior: 'smooth' })
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(scrollIntoView).not.toHaveBeenCalled()
    focus.mockRestore()
  })

  it('one observer per strip: input reuses it, unmount disconnects it', () => {
    const model = render([many()])
    opt('b').click()
    flushSync()
    opt('a').click()
    flushSync()
    expect(model.input.pick).toEqual(['a'])
    expect(onResize.length).toBe(1)
    expect(disconnect).not.toHaveBeenCalled()
    unmount(comp)
    comp = null
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('a second fast click on an arrow that has just reached the edge does not fall through to the tile', () => {
    vi.useFakeTimers()
    try {
      const onRowClick = vi.fn()
      const model = render([many()], { onRowClick })
      scrollStrip(3 * STEP - FADE)
      const next = q('widget-choice-next')!
      next.click()
      scrollStrip(5 * STEP - 12 - 296)
      expect(edges()).toEqual(['true', null])
      // Still there to take the click, but unseen; it does not page any more.
      expect(q('widget-choice-next')).toBe(next)
      expect(next.className).toContain('opacity-0')
      vi.advanceTimersByTime(400)
      next.click()
      vi.advanceTimersByTime(400)
      flushSync()
      expect(q('widget-choice-next')).toBe(next)
      expect(scrollTo).toHaveBeenCalledTimes(1)
      expect(model.input.pick ?? []).toEqual([])
      expect(onRowClick).not.toHaveBeenCalled()
      vi.advanceTimersByTime(200)
      flushSync()
      expect(q('widget-choice-next')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('an edge reached by hand leaves no unseen arrow, even after an earlier press', () => {
    vi.useFakeTimers()
    try {
      render([many()])
      const end = 5 * STEP - 12 - 296
      // The press is over once its scroll is.
      scrollStrip(2 * STEP - FADE)
      q('widget-choice-next')!.click()
      scrollStrip(3 * STEP - FADE)
      vi.advanceTimersByTime(200)
      scrollStrip(end)
      expect(q('widget-choice-next')).toBeNull()

      // Or once the reader takes the strip over.
      scrollStrip(2 * STEP - FADE)
      q('widget-choice-next')!.click()
      scrollStrip(2 * STEP)
      strip().dispatchEvent(new WheelEvent('wheel', { deltaX: 40 }))
      scrollStrip(end)
      expect(q('widget-choice-next')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a key press while the strip is still scrolling judges the tile by where the strip will stop', () => {
    render([many({ selected: ['e'] })])
    scrollStrip(5 * STEP - 12 - 296)
    const right = (id: string) => {
      opt(id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
      flushSync()
    }
    right('e')
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' })
    // Half-way back: tile B is whole right now, yet it is cut where the strip is heading.
    scrollStrip(STEP - FADE)
    right('a')
    expect(scrollTo).toHaveBeenLastCalledWith({ left: STEP - FADE, behavior: 'smooth' })
  })

  it('once the reader takes a scrolling strip over, a tile is judged by where the strip is', () => {
    for (const gesture of [new WheelEvent('wheel', { deltaX: 40 }), new Event('touchmove')]) {
      render([many({ selected: ['e'] })])
      scrollStrip(5 * STEP - 12 - 296)
      const right = (id: string) => {
        opt(id).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
        flushSync()
      }
      right('e')
      const calls = scrollTo.mock.calls.length
      strip().dispatchEvent(gesture)
      scrollStrip(STEP - FADE)
      right('a')
      // Tile B is whole here and the strip is not going anywhere.
      expect(scrollTo).toHaveBeenCalledTimes(calls)
      unmount(comp)
      comp = null
      target.remove()
      resetWidgetModels()
    }
  })

  it('a click or a wheel down the chat does not stop a running scroll, so the tile is still judged by its stop', () => {
    render([many({ selected: ['e'] })])
    scrollStrip(5 * STEP - 12 - 296)
    opt('e').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    flushSync()
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' })
    scrollStrip(STEP - FADE)
    strip().dispatchEvent(new WheelEvent('wheel', { deltaY: 40 }))
    opt('b').dispatchEvent(new Event('pointerdown', { bubbles: true }))
    opt('b').click()
    flushSync()
    expect(scrollTo).toHaveBeenLastCalledWith({ left: STEP - FADE, behavior: 'smooth' })
  })

  it('a multi choice follows the tile just picked; unpicking one leaves the strip alone', () => {
    render([many({ multi: true, max: 5, selected: ['a'] })])
    opt('b').click()
    flushSync()
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo.mock.calls[0][0].left).toBe(STEP - FADE)
    opt('a').click()
    flushSync()
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it('reduced motion: the strip jumps', () => {
    window.matchMedia = (() => ({ matches: true })) as any
    render([many()])
    q('widget-choice-next')!.click()
    expect(scrollTo).toHaveBeenLastCalledWith({ left: STEP - FADE, behavior: 'auto' })
    opt('e').click()
    flushSync()
    expect(scrollTo.mock.calls.at(-1)![0].behavior).toBe('auto')
  })
})

const fieldsBlock = (fields: any[], extra: Record<string, unknown> = {}) =>
  ({ type: 'fields', alt: 'Form', key: 'form', fields, ...extra }) as any
const field = (key: string) => target.querySelector(`[data-testid="widget-field"][data-field-key="${key}"]`) as HTMLElement
const control = (key: string) => field(key).querySelector('input, textarea, [role="switch"], [role="radiogroup"], [data-select-trigger]') as HTMLElement
const typeInto = (el: HTMLElement, value: string) => {
  ;(el as HTMLInputElement).value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}

describe('widget blocks: fields', () => {
  it('typing into text changes the model: { form: { name } }, the other fields of the block are kept', () => {
    const model = render([fieldsBlock([
      { key: 'name', type: 'text', label: 'Name' },
      { key: 'note', type: 'text', label: 'Note', value: 'Sample' }
    ])])
    typeInto(control('name'), 'Ann')
    expect(model.input.form).toEqual({ name: 'Ann', note: 'Sample' })
    expect((control('note') as HTMLInputElement).value).toBe('Sample')
    typeInto(control('note'), 'Other')
    expect(model.input.form).toEqual({ name: 'Ann', note: 'Other' })
  })

  it('textarea is a native textarea and writes to the model', () => {
    const model = render([fieldsBlock([{ key: 'note', type: 'textarea', label: 'Note', maxLength: 50 }])])
    expect(control('note').tagName).toBe('TEXTAREA')
    expect(control('note').getAttribute('maxlength')).toBe('50')
    typeInto(control('note'), 'Hello')
    expect(model.input.form).toEqual({ note: 'Hello' })
  })

  it('number puts a number into the model, not a string; an empty field drops the key', () => {
    const model = render([fieldsBlock([{ key: 'qty', type: 'number', label: 'Qty', value: 1 }, { key: 'name', type: 'text', label: 'Name' }])])
    expect((control('qty') as HTMLInputElement).type).toBe('number')
    typeInto(control('qty'), '4')
    expect(model.input.form).toEqual({ qty: 4 })
    expect(typeof (model.input.form as any).qty).toBe('number')
    typeInto(control('name'), 'Ann')
    typeInto(control('qty'), '')
    expect(model.input.form).toEqual({ name: 'Ann' })
    expect('qty' in (model.input.form as object)).toBe(false)
    expect((control('qty') as HTMLInputElement).value).toBe('')
  })

  it('email, phone and code get the right input type and mode', () => {
    render([fieldsBlock([
      { key: 'email', type: 'email', label: 'Email' },
      { key: 'phone', type: 'phone', label: 'Phone' },
      { key: 'code', type: 'code', label: 'Code', pattern: '^\\d{6}$' }
    ])])
    expect((control('email') as HTMLInputElement).type).toBe('email')
    expect((control('phone') as HTMLInputElement).type).toBe('tel')
    const code = control('code') as HTMLInputElement
    expect(code.getAttribute('inputmode')).toBe('numeric')
    expect(code.getAttribute('autocomplete')).toBe('one-time-code')
    expect(code.getAttribute('pattern')).toBe('^\\d{6}$')
    expect(field('code').innerHTML).toContain('font-mono')
  })

  it('toggle writes a boolean; select is a RadioGroup for 3 options and a Select for 4–5', () => {
    const model = render([fieldsBlock([
      { key: 'flag', type: 'toggle', label: 'Flag', price: { value: 500, currency: 'USD' } },
      { key: 'few', type: 'select', label: 'Few', options: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }, { id: 'z', label: 'Z' }] },
      { key: 'many', type: 'select', label: 'Many', options: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id.toUpperCase() })) }
    ])])
    expect(field('flag').textContent).toContain('$5.00')
    control('flag').click()
    flushSync()
    expect(model.input.form).toEqual({ flag: true })
    control('flag').click()
    flushSync()
    expect(model.input.form).toEqual({ flag: false })
    expect(field('few').getAttribute('data-control')).toBe('radio')
    expect(field('many').getAttribute('data-control')).toBe('select')
    const y = field('few').querySelectorAll('[role="radio"]')[1] as HTMLElement
    y.click()
    flushSync()
    expect(model.input.form).toEqual({ flag: false, few: 'y' })
    expect(field('many').querySelector('[data-select-trigger]')).not.toBeNull()
  })

  it('dateRange puts { from, to } in YYYY-MM-DD into the model, only when both ends are chosen', async () => {
    const model = render([fieldsBlock([{ key: 'period', type: 'dateRange', label: 'Period' }])])
    expect(field('period').getAttribute('data-control')).toBe('daterange')
    ;(field('period').querySelector('button[aria-label="Open calendar"]') as HTMLElement).click()
    flushSync()
    await new Promise((r) => setTimeout(r, 0))
    flushSync()
    const days = Array.from(document.body.querySelectorAll('[data-bits-day]:not([data-outside-month])')) as HTMLElement[]
    expect(days.length).toBeGreaterThan(5)
    days[2].click()
    flushSync()
    expect(model.input.form ?? {}).toEqual({})
    const again = Array.from(document.body.querySelectorAll('[data-bits-day]:not([data-outside-month])')) as HTMLElement[]
    again[4].click()
    flushSync()
    const v = (model.input.form as any).period
    expect(v.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(v.to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(v.from < v.to).toBe(true)
  })

  it('dateRange: the picker shows one month; Select and dateRange are named groups tied to their label and error', async () => {
    const handlers: WidgetHandlers = {
      act: vi.fn().mockResolvedValue({ status: 'invalid', view: widgetFixtures.choice_chips, errors: { 'form.period': 'Pick dates', 'form.many': 'Pick one' } })
    }
    const model = render([fieldsBlock([
      { key: 'period', type: 'dateRange', label: 'Period' },
      { key: 'many', type: 'select', label: 'Many', options: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id })) }
    ])], { handlers })
    for (const key of ['period', 'many']) {
      const f = field(key)
      expect(f.getAttribute('role')).toBe('group')
      const label = document.getElementById(f.getAttribute('aria-labelledby')!)!
      expect(label.textContent).toContain(key === 'period' ? 'Period' : 'Many')
      expect(label.hasAttribute('for')).toBe(false)
      expect(f.getAttribute('aria-describedby')).toBeNull()
    }
    await model.press({ id: 'go', label: 'Go', style: 'primary', kind: 'submit' })
    flushSync()
    for (const key of ['period', 'many']) {
      const f = field(key)
      expect(document.getElementById(f.getAttribute('aria-describedby')!)).toBe(f.querySelector('[data-testid="widget-field-error"]'))
    }
    ;(field('period').querySelector('button[aria-label="Open calendar"]') as HTMLElement).click()
    flushSync()
    await new Promise((r) => setTimeout(r, 0))
    flushSync()
    expect(document.body.querySelectorAll('[data-range-calendar-grid], table[role="grid"]').length).toBe(1)
  })

  it('a half-picked range does not outlive a newer view version', async () => {
    const model = render([fieldsBlock([{ key: 'period', type: 'dateRange', label: 'Period' }])])
    ;(field('period').querySelector('button[aria-label="Open calendar"]') as HTMLElement).click()
    flushSync()
    await new Promise((r) => setTimeout(r, 0))
    flushSync()
    const day = (document.body.querySelectorAll('[data-bits-day]:not([data-outside-month])')[2]) as HTMLElement
    day.click()
    flushSync()
    const startDay = () => field('period').querySelector('[data-segment="day"]')!.textContent
    expect(startDay()).toBe('03')
    model.sync({ ...model.view, version: model.view.version + 1 })
    flushSync()
    await new Promise((r) => setTimeout(r, 0))
    flushSync()
    expect(startDay()).not.toBe('03')
  })

  it('a text input points aria-describedby at the visible field error', async () => {
    const handlers: WidgetHandlers = {
      act: vi.fn().mockResolvedValue({ status: 'invalid', view: widgetFixtures.choice_chips, errors: { 'form.email': 'Invalid email' } })
    }
    const model = render([fieldsBlock([{ key: 'email', type: 'email', label: 'Email' }])], { handlers })
    await model.press({ id: 'go', label: 'Go', style: 'primary', kind: 'submit' })
    flushSync()
    const err = field('email').querySelector('[data-testid="widget-field-error"]')!
    expect(control('email').getAttribute('aria-describedby')).toBe(err.id)
    expect(err.id).not.toBe('')
  })

  describe('number step buttons', () => {
    const btn = (key: string, label: string) =>
      Array.from(field(key).querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label) as HTMLButtonElement | undefined
    const click = (b: HTMLElement) => { b.click(); flushSync() }
    const qty = (extra: Record<string, unknown> = {}) => ({ key: 'qty', type: 'number', label: 'Qty', ...extra })

    it('a number field with step draws the buttons with aria-labels; without step it does not', () => {
      render([fieldsBlock([qty({ step: 1 }), { ...qty({ value: 2 }), key: 'plain' }])])
      expect(btn('qty', 'Decrease')).toBeTruthy()
      expect(btn('qty', 'Increase')).toBeTruthy()
      expect(field('plain').querySelectorAll('button').length).toBe(0)
    })

    it('the number input carries min and step natively', () => {
      render([fieldsBlock([qty({ step: 5, min: 3 })])])
      const input = field('qty').querySelector('input') as HTMLInputElement
      expect(input.getAttribute('min')).toBe('3')
      expect(input.getAttribute('step')).toBe('5')
    })

    it('"+" adds step, "-" subtracts; the model gets a number', () => {
      const model = render([fieldsBlock([qty({ step: 5, value: 10 })])])
      click(btn('qty', 'Increase')!)
      expect(model.input.form).toEqual({ qty: 15 })
      expect(typeof (model.input.form as any).qty).toBe('number')
      click(btn('qty', 'Decrease')!)
      click(btn('qty', 'Decrease')!)
      expect(model.input.form).toEqual({ qty: 5 })
      expect((control('qty') as HTMLInputElement).value).toBe('5')
    })

    it('empty field: "+" sets step, or min + step; "-" does nothing', () => {
      const model = render([fieldsBlock([qty({ step: 2 }), { ...qty({ step: 2, min: 10 }), key: 'm' }])])
      click(btn('qty', 'Decrease')!)
      expect(model.input.form).toEqual({})
      click(btn('qty', 'Increase')!)
      expect(model.input.form).toEqual({ qty: 2 })
      click(btn('m', 'Increase')!)
      expect(model.input.form).toEqual({ qty: 2, m: 12 })
    })

    it('"-" never goes below min; without min, below 0', () => {
      const model = render([fieldsBlock([qty({ step: 5, min: 3, value: 6 }), { ...qty({ step: 5, value: 2 }), key: 'z' }])])
      click(btn('qty', 'Decrease')!)
      expect(model.input.form).toEqual({ qty: 3, z: 2 })
      click(btn('z', 'Decrease')!)
      expect(model.input.form).toEqual({ qty: 3, z: 0 })
    })

    it('fractional steps do not accumulate float error (0.1)', () => {
      const model = render([fieldsBlock([qty({ step: 0.1, value: 0.1 })])])
      click(btn('qty', 'Increase')!)
      expect((model.input.form as any).qty).toBe(0.2)
      click(btn('qty', 'Increase')!)
      expect((model.input.form as any).qty).toBe(0.3)
      click(btn('qty', 'Decrease')!)
      expect((model.input.form as any).qty).toBe(0.2)
      click(btn('qty', 'Decrease')!)
      click(btn('qty', 'Decrease')!)
      expect((model.input.form as any).qty).toBe(0)
    })

    it('step 0.25 lands on exact values; min with decimals', () => {
      const model = render([fieldsBlock([qty({ step: 0.25, min: 0.05 })])])
      click(btn('qty', 'Increase')!)
      expect((model.input.form as any).qty).toBe(0.3)
      click(btn('qty', 'Increase')!)
      expect((model.input.form as any).qty).toBe(0.55)
      click(btn('qty', 'Decrease')!)
      click(btn('qty', 'Decrease')!)
      expect((model.input.form as any).qty).toBe(0.05)
    })

    it('min without step draws no buttons', () => {
      render([fieldsBlock([qty({ min: 1, value: 2 })])])
      expect(field('qty').querySelectorAll('button').length).toBe(0)
    })

    it('a frozen (readonly) block has no buttons', () => {
      render([fieldsBlock([qty({ step: 1, value: 3 })], { readonly: true })])
      expect(field('qty').querySelectorAll('button').length).toBe(0)
    })

    it('manual typing works as before', () => {
      const model = render([fieldsBlock([qty({ step: 1, value: 1 })])])
      typeInto(control('qty'), '7')
      expect(model.input.form).toEqual({ qty: 7 })
      click(btn('qty', 'Increase')!)
      expect(model.input.form).toEqual({ qty: 8 })
    })
  })

  it('number: transient bad input (validity.badInput) does not write to the model', () => {
    const model = render([fieldsBlock([{ key: 'qty', type: 'number', label: 'Qty', value: 2 }])])
    const input = control('qty') as HTMLInputElement
    Object.defineProperty(input, 'validity', { value: { badInput: true }, configurable: true })
    typeInto(input, '')
    expect(model.input.form).toEqual({ qty: 2 })
    Object.defineProperty(input, 'validity', { value: { badInput: false }, configurable: true })
    typeInto(input, '5')
    expect(model.input.form).toEqual({ qty: 5 })
  })

  it('the error "form.email" is shown at the email field and focus moves there; a new input clears it', async () => {
    const handlers: WidgetHandlers = {
      act: vi.fn().mockResolvedValue({ status: 'invalid', view: widgetFixtures.choice_chips, errors: { 'form.email': 'Invalid email' } })
    }
    const model = render([fieldsBlock([
      { key: 'name', type: 'text', label: 'Name' },
      { key: 'email', type: 'email', label: 'Email' }
    ])], { handlers })
    expect(document.activeElement).not.toBe(control('email'))
    await model.press({ id: 'go', label: 'Go', style: 'primary', kind: 'submit' })
    flushSync()
    const err = field('email').querySelector('[data-testid="widget-field-error"]')!
    expect(err.textContent).toContain('Invalid email')
    expect(field('name').querySelector('[data-testid="widget-field-error"]')).toBeNull()
    expect(document.activeElement).toBe(control('email'))
    typeInto(control('email'), 'a@b.c')
    expect(field('email').querySelector('[data-testid="widget-field-error"]')).toBeNull()
  })

  it('an error carried by the view is shown without stealing focus on mount', () => {
    render([fieldsBlock([{ key: 'name', type: 'text', label: 'Name', error: 'Required' }])])
    expect(field('name').querySelector('[data-testid="widget-field-error"]')!.textContent).toContain('Required')
    expect(document.activeElement).not.toBe(control('name'))
  })

  it('readonly: fields are disabled and show the view value; a code field shows dots, not the value', () => {
    render([fieldsBlock([
      { key: 'name', type: 'text', label: 'Name', value: 'Ann' },
      { key: 'code', type: 'code', label: 'Code', value: '123456789' },
      { key: 'flag', type: 'toggle', label: 'Flag', value: true }
    ], { readonly: true })])
    expect((control('name') as HTMLInputElement).disabled).toBe(true)
    expect((control('name') as HTMLInputElement).value).toBe('Ann')
    expect((control('code') as HTMLInputElement).value).toBe('•'.repeat(9))
    expect(target.innerHTML).not.toContain('123456789')
    expect(control('flag').getAttribute('aria-checked')).toBe('true')
  })

  it('without a model it renders read-only from the view', () => {
    render([fieldsBlock([{ key: 'name', type: 'text', label: 'Name', value: 'Ann' }])], { bare: true })
    expect((control('name') as HTMLInputElement).disabled).toBe(true)
    expect((control('name') as HTMLInputElement).value).toBe('Ann')
  })

  it('required is marked with aria-required, maxLength is an attribute; label, help and price are shown', () => {
    render([fieldsBlock([{ key: 'name', type: 'text', label: 'Name', required: true, maxLength: 20, help: 'Your name', placeholder: 'Full name', price: { value: 1000, currency: 'USD' } }])])
    const input = control('name') as HTMLInputElement
    expect(input.getAttribute('aria-required')).toBe('true')
    expect(input.getAttribute('maxlength')).toBe('20')
    expect(input.placeholder).toBe('Full name')
    expect(field('name').textContent).toContain('Name')
    expect(field('name').textContent).toContain('Your name')
    expect(field('name').textContent).toContain('$10.00')
    expect(field('name').getAttribute('data-field-type')).toBe('text')
  })

  it('a click inside a field does not bubble to the feed row', () => {
    const onRowClick = vi.fn()
    render([fieldsBlock([{ key: 'flag', type: 'toggle', label: 'Flag' }, { key: 'name', type: 'text', label: 'Name' }])], { onRowClick })
    control('flag').click()
    control('name').click()
    expect(onRowClick).not.toHaveBeenCalled()
  })
})

const uploadBlock = (extra: Record<string, unknown> = {}) =>
  ({ type: 'upload', alt: 'Upload', key: 'docs', ...extra }) as any
const deferred = <T,>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
const pickFiles = (files: File[]) => {
  const input = q('widget-upload-input') as HTMLInputElement
  Object.defineProperty(input, 'files', { value: files, configurable: true })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  flushSync()
}
const rows = () => Array.from(target.querySelectorAll('[data-testid="widget-upload-file"]')) as HTMLElement[]
const mkFile = (name: string, size = 10, type = 'image/png') => {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}
const settle = async () => { await Promise.resolve(); await Promise.resolve(); flushSync() }

describe('widget blocks: upload, section', () => {
  it('picking a file calls upload; progress 0.5 is shown; after success the id is in the block value', async () => {
    const d = deferred<any>()
    const upload = vi.fn().mockReturnValue(d.promise)
    const model = render([uploadBlock()], { handlers: { act: vi.fn(), upload } })
    const file = mkFile('a.png')
    pickFiles([file])
    expect(upload).toHaveBeenCalledTimes(1)
    expect(upload.mock.calls[0][0]).toBe(file)
    expect(upload.mock.calls[0][1]).toMatchObject({ messageId: 'm1', blockKey: 'docs' })
    expect(rows()[0].getAttribute('data-status')).toBe('uploading')
    upload.mock.calls[0][1].onProgress(0.5)
    flushSync()
    expect(rows()[0].querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('50')
    d.resolve({ fileId: 'f9', name: 'a.png', status: 'uploaded' })
    await settle()
    expect(model.input.docs).toEqual(['f9'])
    expect(rows()[0].getAttribute('data-status')).toBe('uploaded')
    expect(rows()[0].getAttribute('data-file-id')).toBe('f9')
  })

  it('a file larger than maxMb is not sent and is shown with an error', () => {
    const upload = vi.fn()
    render([uploadBlock({ maxMb: 1 })], { handlers: { act: vi.fn(), upload } })
    pickFiles([mkFile('big.png', 2 * 1024 * 1024)])
    expect(upload).not.toHaveBeenCalled()
    expect(rows()[0].getAttribute('data-status')).toBe('failed')
    expect(rows()[0].textContent).toContain('Upload failed')
  })

  it('a file over maxFiles is not sent', () => {
    const upload = vi.fn().mockReturnValue(new Promise(() => {}))
    render([uploadBlock({ maxFiles: 1 })], { handlers: { act: vi.fn(), upload } })
    pickFiles([mkFile('a.png'), mkFile('b.png')])
    expect(upload).toHaveBeenCalledTimes(1)
    expect(rows().map((r) => r.getAttribute('data-status'))).toEqual(['uploading', 'failed'])
  })

  it('a file of a type outside accept is not sent', () => {
    const upload = vi.fn().mockReturnValue(new Promise(() => {}))
    render([uploadBlock({ accept: ['image/*', '.pdf'] })], { handlers: { act: vi.fn(), upload } })
    expect(q('widget-upload-input')!.getAttribute('accept')).toBe('image/*,.pdf')
    pickFiles([mkFile('a.txt', 5, 'text/plain'), mkFile('b.PDF', 5, ''), mkFile('c.png')])
    expect(upload).toHaveBeenCalledTimes(2)
    expect(rows().map((r) => r.getAttribute('data-status'))).toEqual(['failed', 'uploading', 'uploading'])
  })

  it('a failed upload shows "Upload failed" and retry; the block value is unchanged; retry succeeds', async () => {
    const first = deferred<any>()
    const upload = vi.fn().mockReturnValueOnce(first.promise)
    const model = render([uploadBlock()], { handlers: { act: vi.fn(), upload } })
    pickFiles([mkFile('a.png')])
    first.reject(new Error('net'))
    await settle()
    expect(rows()[0].getAttribute('data-status')).toBe('failed')
    expect(rows()[0].textContent).toContain('Upload failed')
    expect(model.input.docs).toEqual([])
    upload.mockResolvedValueOnce({ fileId: 'f1', name: 'a.png', status: 'uploaded' })
    q('widget-upload-retry')!.click()
    await settle()
    expect(upload).toHaveBeenCalledTimes(2)
    expect(model.input.docs).toEqual(['f1'])
    expect(rows()[0].getAttribute('data-status')).toBe('uploaded')
  })

  it('Remove drops the id from the value', async () => {
    const upload = vi.fn().mockResolvedValue({ fileId: 'f2', name: 'b.png', status: 'uploaded' })
    const model = render([uploadBlock({ files: [{ fileId: 'f1', name: 'a.png', status: 'uploaded' }] })], { handlers: { act: vi.fn(), upload } })
    expect(model.input.docs).toEqual(['f1'])
    pickFiles([mkFile('b.png')])
    await settle()
    expect(model.input.docs).toEqual(['f1', 'f2'])
    const remove = (id: string) => (rows().find((r) => r.getAttribute('data-file-id') === id)!.querySelector('[data-testid="widget-upload-remove"]') as HTMLElement).click()
    remove('f1')
    flushSync()
    expect(model.input.docs).toEqual(['f2'])
    expect(rows().length).toBe(1)
    remove('f2')
    flushSync()
    expect(model.input.docs).toEqual([])
    expect(rows().length).toBe(0)
  })

  it('while a file uploads model.busy is true; after it, false', async () => {
    const d = deferred<any>()
    const upload = vi.fn().mockReturnValue(d.promise)
    const model = render([uploadBlock()], { handlers: { act: vi.fn(), upload } })
    expect(model.busy).toBe(false)
    pickFiles([mkFile('a.png')])
    expect(model.busy).toBe(true)
    d.resolve({ fileId: 'f1', name: 'a.png', status: 'uploaded' })
    await settle()
    expect(model.busy).toBe(false)
  })

  it('unmount mid-upload: busy stays, the result lands in the model, the remounted row shows it uploaded', async () => {
    const d = deferred<any>()
    const upload = vi.fn().mockReturnValue(d.promise)
    const handlers = { act: vi.fn(), upload }
    const blocks = [uploadBlock()]
    const model = render(blocks, { handlers })
    pickFiles([mkFile('a.png')])
    unmount(comp)
    expect(model.busy).toBe(true)
    d.resolve({ fileId: 'f2', name: 'a.png', status: 'uploaded' })
    await Promise.resolve(); await Promise.resolve()
    expect(model.busy).toBe(false)
    expect(model.input.docs).toEqual(['f2'])
    comp = mount(Harness, { target, props: { blocks, model, handlers } as any })
    flushSync()
    expect(rows().length).toBe(1)
    expect(rows()[0].getAttribute('data-status')).toBe('uploaded')
    expect(rows()[0].getAttribute('data-file-id')).toBe('f2')
  })

  it('upload inside a section survives collapse and expand; Remove drops the id', async () => {
    const upload = vi.fn().mockResolvedValue({ fileId: 'f5', name: 'a.png', status: 'uploaded' })
    const model = render([{ type: 'section', alt: 'S', title: 'T', blocks: [uploadBlock()] } as any], { handlers: { act: vi.fn(), upload } })
    pickFiles([mkFile('a.png')])
    await settle()
    expect(model.input.docs).toEqual(['f5'])
    q('widget-section-toggle')!.click()
    flushSync()
    expect(q('widget-section-body')).toBeNull()
    q('widget-section-toggle')!.click()
    flushSync()
    expect(rows().length).toBe(1)
    expect(rows()[0].getAttribute('data-file-id')).toBe('f5')
    q('widget-upload-remove')!.click()
    flushSync()
    expect(model.input.docs).toEqual([])
    expect(rows().length).toBe(0)
  })

  it('sync to a view where the block is readonly clears the upload state and busy', () => {
    const upload = vi.fn().mockReturnValue(new Promise(() => {}))
    const model = render([uploadBlock()], { handlers: { act: vi.fn(), upload } })
    pickFiles([mkFile('a.png')])
    expect(model.busy).toBe(true)
    const view = { ...(widgetFixtures.choice_chips as WidgetViewData), version: 99, blocks: [uploadBlock({ readonly: true })] }
    model.sync(view as WidgetViewData)
    flushSync()
    expect(model.busy).toBe(false)
  })

  it('retry respects maxFiles', async () => {
    const upload = vi.fn().mockRejectedValueOnce(new Error('x')).mockReturnValue(new Promise(() => {}))
    render([uploadBlock({ maxFiles: 1 })], { handlers: { act: vi.fn(), upload } })
    pickFiles([mkFile('a.png')])
    await settle()
    expect(rows()[0].getAttribute('data-status')).toBe('failed')
    pickFiles([mkFile('b.png')])
    expect(upload).toHaveBeenCalledTimes(2)
    q('widget-upload-retry')!.click()
    flushSync()
    expect(upload).toHaveBeenCalledTimes(2)
  })

  it('readonly: no add and no remove buttons, the view files are shown; the same without an upload handler', () => {
    const b = uploadBlock({ readonly: true, hints: ['Hint one'], files: [{ fileId: 'f1', name: 'a.png', status: 'uploaded' }] })
    render([b], { handlers: { act: vi.fn(), upload: vi.fn() } })
    expect(q('widget-upload-add')).toBeNull()
    expect(q('widget-upload-remove')).toBeNull()
    expect(rows().length).toBe(1)
    expect(rows()[0].textContent).toContain('a.png')
    expect(q('widget-upload-hint')!.textContent).toContain('Hint one')
    unmount(comp); target.remove(); resetWidgetModels()
    render([uploadBlock({ files: [{ fileId: 'f1', name: 'a.png', status: 'uploaded' }] })], { handlers: { act: vi.fn() } })
    expect(q('widget-upload-add')).toBeNull()
    expect(q('widget-upload-remove')).toBeNull()
    expect(rows().length).toBe(1)
  })

  it('the add button opens the hidden input; multiple only when maxFiles > 1; clicks do not bubble to the row', () => {
    const onRowClick = vi.fn()
    render([uploadBlock({ maxFiles: 3 })], { handlers: { act: vi.fn(), upload: vi.fn() }, onRowClick })
    const input = q('widget-upload-input') as HTMLInputElement
    const click = vi.spyOn(input, 'click')
    q('widget-upload-add')!.click()
    expect(click).toHaveBeenCalled()
    expect(input.multiple).toBe(true)
    expect(onRowClick).not.toHaveBeenCalled()
  })

  const sectionBlock = (extra: Record<string, unknown> = {}) => ({
    type: 'section', alt: 'Section', title: 'More details', blocks: [
      { type: 'text', alt: 'Text', text: 'Hidden text' },
      { type: 'fields', alt: 'Form', key: 'extra', fields: [{ key: 'note', type: 'text', label: 'Note' }] }
    ], ...extra
  }) as any

  it('section: collapsed hides the body; a click expands it; aria-expanded changes; nested inputs work; state lives in the model', () => {
    const model = render([sectionBlock({ collapsed: true })])
    const toggle = q('widget-section-toggle')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(q('widget-section-body')).toBeNull()
    expect(target.textContent).not.toContain('Hidden text')
    toggle.click()
    flushSync()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(model.expanded['0']).toBe(true)
    expect(q('widget-section-body')!.textContent).toContain('Hidden text')
    typeInto(control('note'), 'Hi')
    expect(model.input.extra).toEqual({ note: 'Hi' })
    toggle.click()
    flushSync()
    expect(q('widget-section-body')).toBeNull()
    expect(model.expanded['0']).toBe(false)
  })

  it('section survives remounting: the open state is taken from the model', () => {
    const model = render([sectionBlock({ collapsed: true })])
    q('widget-section-toggle')!.click()
    flushSync()
    unmount(comp)
    comp = mount(Harness, { target, props: { blocks: [sectionBlock({ collapsed: true })], model } as any })
    flushSync()
    expect(q('widget-section-toggle')!.getAttribute('aria-expanded')).toBe('true')
  })

  const requiredSection = (value?: string) => sectionBlock({
    collapsed: true,
    blocks: [{ type: 'fields', alt: 'Form', key: 'extra', fields: [{ key: 'note', type: 'text', label: 'Note', required: true, value }] }]
  })

  it('a collapsed section with missing required input opens by itself, once', () => {
    const model = render([requiredSection()])
    const toggle = q('widget-section-toggle')!
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    // Filling the field does not close it under the reader's hands.
    typeInto(control('note'), 'Hi')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    typeInto(control('note'), '')
    toggle.click()
    flushSync()
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    unmount(comp)
    comp = mount(Harness, { target, props: { blocks: [requiredSection()], model } as any })
    flushSync()
    expect(q('widget-section-toggle')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('a collapsed section with its required input filled stays collapsed', () => {
    render([requiredSection('Hi')])
    expect(q('widget-section-toggle')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('section without a model toggles locally; a click does not bubble', () => {
    const onRowClick = vi.fn()
    render([sectionBlock({ collapsed: true })], { bare: true, onRowClick })
    q('widget-section-toggle')!.click()
    flushSync()
    expect(q('widget-section-body')).not.toBeNull()
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('a section inside a section is drawn by its alt', () => {
    render([sectionBlock({ blocks: [{ type: 'section', alt: 'Inner alt', title: 'Inner', blocks: [] }] })])
    expect(q('widget-block-alt')!.textContent).toContain('Inner alt')
    expect(target.querySelectorAll('[data-testid="widget-section-toggle"]').length).toBe(1)
  })
})
