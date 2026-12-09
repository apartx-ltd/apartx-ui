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
