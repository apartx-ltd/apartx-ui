// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './widget-view.harness.svelte'
import { widgetFixtures } from './fixtures'
import { resetWidgetModels } from './model.svelte'
import { ConfirmDialog } from '../../ui/overlays/confirm.svelte'
import type { WidgetHandlers, WidgetReply, WidgetViewData } from './types'

let comp: any = null
let target: HTMLElement

function render(view: WidgetViewData, opts: { handlers?: WidgetHandlers, onOpen?: (id: string) => void, onRowClick?: () => void } = {}) {
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(Harness, { target, props: { view, ...opts } as any })
  flushSync()
  return comp
}

const fx = (name: string) => structuredClone(widgetFixtures[name])
const bump = (view: WidgetViewData, patch: Partial<WidgetViewData> = {}): WidgetViewData => ({ ...view, version: view.version + 1, ...patch })
const settle = async () => {
  flushSync()
  for (let i = 0; i < 3; i++) await Promise.resolve()
  await new Promise((r) => setTimeout(r, 0))
  flushSync()
}
const deferred = <T>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const q = (id: string) => target.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
const root = () => q('widget')!
/** The clickable element of an action: for a split button — its main part. */
const action = (id: string) => {
  const el = target.querySelector(`[data-action-id="${id}"]`) as HTMLElement | null
  if (!el || el.getAttribute('data-testid') === 'widget-action') return el as HTMLButtonElement | null
  return el.querySelector('[data-testid="widget-action"]') as HTMLButtonElement | null
}
const actions = () => Array.from(target.querySelectorAll('[data-action-id]')) as HTMLElement[]
const typeInto = (el: HTMLElement, value: string) => {
  ;(el as HTMLInputElement).value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  flushSync()
}
const noteInput = () => target.querySelector('[data-testid="widget-field"][data-field-key="note"] input') as HTMLInputElement

afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  resetWidgetModels()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('widget view', () => {
  it('active: a click on primary calls act; until the reply buttons are disabled and aria-busy; after ok the new view is drawn', async () => {
    const reply = deferred<WidgetReply>()
    const act = vi.fn().mockReturnValue(reply.promise)
    render(fx('state_active'), { handlers: { act } })
    expect(root().getAttribute('data-state')).toBe('active')
    expect(root().getAttribute('data-version')).toBe('1')
    expect(root().getAttribute('data-name')).toBe('state_active')
    expect(root().hasAttribute('aria-busy')).toBe(false)

    action('confirm')!.click()
    flushSync()
    expect(act).toHaveBeenCalledTimes(1)
    expect(act.mock.calls[0][0]).toMatchObject({ messageId: 'm1', actionId: 'confirm', version: 1, input: { form: { note: 'Sample' } } })
    expect(typeof act.mock.calls[0][0].key).toBe('string')
    expect(action('confirm')!.disabled).toBe(true)
    expect(action('decline')!.disabled).toBe(true)
    expect(action('confirm')!.querySelector('.animate-spin')).not.toBeNull()
    expect(action('decline')!.querySelector('.animate-spin')).toBeNull()
    expect(root().getAttribute('aria-busy')).toBe('true')

    reply.resolve({ status: 'ok', view: bump(fx('state_done')) })
    await settle()
    expect(root().getAttribute('data-state')).toBe('done')
    expect(root().getAttribute('data-version')).toBe('2')
    expect(root().hasAttribute('aria-busy')).toBe(false)
    expect(q('widget-result')!.textContent).toContain('Done')
  })

  it('danger: confirmation first; refusal — act not called; consent — called', async () => {
    const open = vi.spyOn(ConfirmDialog, 'open').mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const act = vi.fn().mockResolvedValue({ status: 'ok', view: bump(fx('danger_confirm')) })
    render(fx('danger_confirm'), { handlers: { act } })
    expect(action('remove')!.getAttribute('data-style')).toBe('danger')

    action('remove')!.click()
    await settle()
    expect(open).toHaveBeenCalledWith({ title: 'Remove item?', text: 'This cannot be undone.', confirmText: 'Remove', cancelText: 'Cancel' })
    expect(act).not.toHaveBeenCalled()

    action('remove')!.click()
    await settle()
    expect(open).toHaveBeenCalledTimes(2)
    expect(act).toHaveBeenCalledTimes(1)
    expect(act.mock.calls[0][0].actionId).toBe('remove')
  })

  it('an action with options: picking the second option and pressing sends the option', async () => {
    const act = vi.fn().mockResolvedValue({ status: 'ok', view: bump(fx('action_options')) })
    render(fx('action_options'), { handlers: { act } })
    expect(actions().map((a) => a.getAttribute('data-action-id'))).toEqual(['send', 'skip'])
    q('widget-action-toggle')!.click()
    await settle()
    ;(document.querySelector('[data-testid="widget-action-option-later"]') as HTMLElement).click()
    await settle()
    expect(action('send')!.textContent).toContain('Later')
    action('send')!.click()
    await settle()
    expect(act).toHaveBeenCalledTimes(1)
    expect(act.mock.calls[0][0]).toMatchObject({ actionId: 'send', option: 'later' })
  })

  it('invalid: the error is at the field, the typed text stays, buttons are enabled again', async () => {
    const view = fx('state_active')
    const act = vi.fn().mockResolvedValue({ status: 'invalid', view, errors: { 'form.note': 'Too short' } })
    render(view, { handlers: { act } })
    typeInto(noteInput(), 'Typed')
    action('confirm')!.click()
    await settle()
    expect(act.mock.calls[0][0].input).toEqual({ form: { note: 'Typed' } })
    expect(q('widget-field-error')!.textContent).toContain('Too short')
    expect(noteInput().value).toBe('Typed')
    expect(action('confirm')!.disabled).toBe(false)
    expect(action('decline')!.disabled).toBe(false)
  })

  it('stale: the view from the reply is drawn, act is called once', async () => {
    const view = fx('state_active')
    const act = vi.fn().mockResolvedValue({ status: 'stale', view: bump(view, { header: { title: 'Updated title' } }) })
    render(view, { handlers: { act } })
    action('confirm')!.click()
    await settle()
    expect(act).toHaveBeenCalledTimes(1)
    expect(q('widget-header')!.textContent).toContain('Updated title')
    expect(root().getAttribute('data-version')).toBe('2')
  })

  it('network down: a line with retry; retry sends the same key', async () => {
    const view = fx('state_active')
    const act = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ status: 'ok', view: bump(view, { state: 'done', actions: [] }) })
    render(view, { handlers: { act } })
    action('confirm')!.click()
    await settle()
    expect(q('widget-failed')!.textContent).toContain("Couldn't send. Try again")
    expect(action('confirm')!.disabled).toBe(false)
    q('widget-retry')!.click()
    await settle()
    expect(act).toHaveBeenCalledTimes(2)
    expect(act.mock.calls[1][0].key).toBe(act.mock.calls[0][0].key)
    expect(act.mock.calls[1][0].actionId).toBe('confirm')
    expect(q('widget-failed')).toBeNull()
    expect(root().getAttribute('data-state')).toBe('done')
  })

  it('done: input blocks are readonly; result has role="status"', () => {
    render(fx('state_done'), { handlers: { act: vi.fn() } })
    expect(noteInput().disabled).toBe(true)
    const result = q('widget-result')!
    expect(result.getAttribute('role')).toBe('status')
    expect(result.getAttribute('data-tone')).toBe('success')
    expect(result.textContent).toContain('Done')
    expect(result.querySelector('li')!.textContent).toContain('Step one')
  })

  it('expired and cancelled: no buttons at all', () => {
    render(fx('state_expired'), { handlers: { act: vi.fn() } })
    expect(actions()).toHaveLength(0)
    expect(target.querySelector('button[data-testid="widget-action"]')).toBeNull()
    unmount(comp); target.remove(); resetWidgetModels()
    render(fx('state_cancelled'), { handlers: { act: vi.fn() } })
    expect(actions()).toHaveLength(0)
    expect(q('widget-actions')).toBeNull()
  })

  it('expired with an opener and a submit: only the opener shows, and it opens the read-only detail', async () => {
    const detail = vi.fn().mockResolvedValue({
      view: { ...fx('text'), header: { title: 'All rows' }, blocks: [{ type: 'text', alt: 'Text', text: 'Row list' }] }
    })
    const act = vi.fn()
    render({
      ...fx('state_expired'),
      actions: [
        { id: 'confirm', label: 'Confirm', style: 'primary', kind: 'submit' },
        { id: 'rows', label: 'Show all (3)', style: 'ghost', kind: 'open' }
      ]
    }, { handlers: { act, detail } })
    expect(actions().map((a) => a.getAttribute('data-action-id'))).toEqual(['rows'])
    action('rows')!.click()
    await settle()
    expect(detail).toHaveBeenCalledWith({ messageId: 'm1', id: 'rows', page: 0 })
    const dialog = document.querySelector('[data-testid="widget-detail"]') as HTMLElement
    expect(dialog.textContent).toContain('Row list')
    expect(act).not.toHaveBeenCalled()
  })

  it('processing from the server: buttons disabled without a local press, no spinner', () => {
    const act = vi.fn()
    render({ ...fx('state_processing'), actions: fx('state_active').actions }, { handlers: { act } })
    expect(action('confirm')!.disabled).toBe(true)
    expect(action('decline')!.disabled).toBe(true)
    expect(target.querySelector('.animate-spin')).toBeNull()
    action('confirm')!.click()
    expect(act).not.toHaveBeenCalled()
  })

  it('link is an anchor with rel noopener; route calls handlers.route; open calls onOpen; without handlers route and open are not drawn', () => {
    const route = vi.fn()
    const onOpen = vi.fn()
    render(fx('navigation'), { handlers: { act: vi.fn(), route }, onOpen })
    const link = action('site') as unknown as HTMLAnchorElement
    expect(link.tagName).toBe('A')
    expect(link.getAttribute('href')).toBe('https://example.com/page')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.getAttribute('data-kind')).toBe('link')
    action('page')!.click()
    expect(route).toHaveBeenCalledWith('items/a', { _id: 'm1' })
    action('details')!.click()
    expect(onOpen).toHaveBeenCalledWith('details')

    unmount(comp); target.remove(); resetWidgetModels()
    render(fx('navigation'), { handlers: { act: vi.fn() } })
    expect(action('site')).not.toBeNull()
    expect(action('page')).toBeNull()
    expect(action('details')).toBeNull()
  })

  it('table "more" is shown only when the view can open', () => {
    render(fx('table_more'), { handlers: { act: vi.fn() } })
    expect(q('widget-table-more')).toBeNull()
    unmount(comp); target.remove(); resetWidgetModels()
    const onOpen = vi.fn()
    render(fx('table_more'), { handlers: { act: vi.fn() }, onOpen })
    q('widget-table-more')!.click()
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  const detailView = (title: string, text: string): WidgetViewData => ({
    ...fx('state_active'),
    header: { title },
    blocks: [{ type: 'text', alt: 'Text', text }],
    actions: [{ id: 'confirm', label: 'Confirm', style: 'primary', kind: 'submit' }]
  })
  const dq = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null

  describe('detail', () => {
    afterEach(() => { document.body.innerHTML = ''; delete (Element.prototype as any).animate })

    it('open: detail called with the action id and page 0; response blocks shown in a dialog, no actions', async () => {
      const reply = deferred<{ view: WidgetViewData }>()
      const detail = vi.fn().mockReturnValue(reply.promise)
      render(fx('navigation'), { handlers: { act: vi.fn(), detail } })
      action('details')!.click()
      await settle()
      expect(detail).toHaveBeenCalledWith({ messageId: 'm1', id: 'details', page: 0 })
      expect(dq('widget-detail')).not.toBeNull()
      expect(dq('widget-detail-loading')).not.toBeNull()
      reply.resolve({ view: detailView('Detail title', 'Detail text') })
      await settle()
      expect(dq('widget-detail-loading')).toBeNull()
      expect(dq('widget-detail')!.textContent).toContain('Detail title')
      expect(dq('widget-detail')!.textContent).toContain('Detail text')
      expect(dq('widget-detail')!.querySelector('[data-action-id]')).toBeNull()
      expect(dq('widget-detail-next')).toBeNull()
    })

    it('table "more" opens the same dialog with its actionId; onOpen is still notified', async () => {
      const detail = vi.fn().mockResolvedValue({ view: detailView('All items', 'Everything') })
      const onOpen = vi.fn()
      render(fx('table_more'), { handlers: { act: vi.fn(), detail }, onOpen })
      q('widget-table-more')!.click()
      await settle()
      expect(onOpen).toHaveBeenCalledWith('items_more')
      expect(detail).toHaveBeenCalledWith({ messageId: 'm1', id: 'items_more', page: 0 })
      expect(dq('widget-detail')!.textContent).toContain('Everything')
    })

    it('a table in the detail dialog shows all 50 rows; in the card it stays at 8', async () => {
      const rows = Array.from({ length: 50 }, (_, i) => ({ name: `Item ${i}` }))
      const table = { type: 'table' as const, alt: 'T', key: 'items', columns: [{ key: 'name', label: 'Name' }], rows }
      const detail = vi.fn().mockResolvedValue({ view: { ...detailView('All', 'x'), blocks: [table] } })
      render({ ...fx('table_more'), blocks: [{ ...table, more: { count: 42, actionId: 'items_more' } }] }, { handlers: { act: vi.fn(), detail } })
      expect(q('widget-block-table')!.querySelectorAll('tbody tr').length).toBe(8)
      q('widget-table-more')!.click()
      await settle()
      expect(dq('widget-detail')!.querySelectorAll('tbody tr').length).toBe(50)
    })

    it('nextPage: "Next" loads and appends; no button without nextPage', async () => {
      const detail = vi.fn()
        .mockResolvedValueOnce({ view: detailView('Pages', 'Page zero'), nextPage: 1 })
        .mockResolvedValueOnce({ view: detailView('Pages', 'Page one') })
      render(fx('navigation'), { handlers: { act: vi.fn(), detail } })
      action('details')!.click()
      await settle()
      expect(dq('widget-detail-next')).not.toBeNull()
      dq('widget-detail-next')!.click()
      await settle()
      expect(detail).toHaveBeenLastCalledWith({ messageId: 'm1', id: 'details', page: 1 })
      expect(dq('widget-detail')!.textContent).toContain('Page zero')
      expect(dq('widget-detail')!.textContent).toContain('Page one')
      expect(dq('widget-detail-next')).toBeNull()
    })

    it('error: a line with retry; retry repeats the same page and keeps loaded blocks', async () => {
      const detail = vi.fn()
        .mockResolvedValueOnce({ view: detailView('Pages', 'Page zero'), nextPage: 1 })
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValueOnce({ view: detailView('Pages', 'Page one') })
      render(fx('navigation'), { handlers: { act: vi.fn(), detail } })
      action('details')!.click()
      await settle()
      dq('widget-detail-next')!.click()
      await settle()
      expect(dq('widget-detail-error')!.textContent).toContain("Couldn't send. Try again")
      expect(dq('widget-detail')!.textContent).toContain('Page zero')
      dq('widget-detail-retry')!.click()
      await settle()
      expect(detail).toHaveBeenLastCalledWith({ messageId: 'm1', id: 'details', page: 1 })
      expect(dq('widget-detail-error')).toBeNull()
      expect(dq('widget-detail')!.textContent).toContain('Page one')
    })

    const twoOpens = (): WidgetViewData => ({
      ...fx('navigation'),
      actions: [
        { id: 'first', label: 'First', style: 'ghost', kind: 'open' },
        { id: 'second', label: 'Second', style: 'ghost', kind: 'open' }
      ]
    })
    const closeDetail = async () => {
      // jsdom has no Web Animations: finish the outro at once.
      ;(Element.prototype as any).animate = function () {
        const anim: any = { cancel() {}, finish() {}, pause() {}, play() {}, currentTime: 0, finished: Promise.resolve() }
        Object.defineProperty(anim, 'onfinish', { set(fn: () => void) { queueMicrotask(fn) } })
        return anim
      }
      vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
      ;(dq('widget-detail')!.querySelector('[aria-label="Close"]') as HTMLElement).click()
      await settle()
    }

    it('a late reply of a closed dialog is discarded when it is reopened for another id', async () => {
      const a = deferred<{ view: WidgetViewData }>()
      const b = deferred<{ view: WidgetViewData }>()
      const detail = vi.fn().mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
      render(twoOpens(), { handlers: { act: vi.fn(), detail } })
      action('first')!.click()
      await settle()
      await closeDetail()
      action('second')!.click()
      await settle()
      expect(detail).toHaveBeenLastCalledWith({ messageId: 'm1', id: 'second', page: 0 })
      a.resolve({ view: detailView('Title A', 'Text of A') })
      await settle()
      expect(document.body.textContent).not.toContain('Text of A')
      expect(dq('widget-detail-loading')).not.toBeNull()
      b.resolve({ view: detailView('Title B', 'Text of B') })
      await settle()
      expect(dq('widget-detail')!.textContent).toContain('Text of B')
      expect(dq('widget-detail')!.textContent).not.toContain('Text of A')
      expect(dq('widget-detail')!.textContent).toContain('Title B')
    })

    it('close and reopen restarts from page 0 with the blocks reset', async () => {
      const fresh = deferred<{ view: WidgetViewData, nextPage?: number }>()
      const detail = vi.fn()
        .mockResolvedValueOnce({ view: detailView('Pages', 'Page zero'), nextPage: 1 })
        .mockResolvedValueOnce({ view: detailView('Pages', 'Page one') })
        .mockReturnValueOnce(fresh.promise)
      render(fx('navigation'), { handlers: { act: vi.fn(), detail } })
      action('details')!.click()
      await settle()
      dq('widget-detail-next')!.click()
      await settle()
      expect(dq('widget-detail')!.textContent).toContain('Page one')
      await closeDetail()
      action('details')!.click()
      await settle()
      expect(detail).toHaveBeenLastCalledWith({ messageId: 'm1', id: 'details', page: 0 })
      expect(dq('widget-detail-loading')).not.toBeNull()
      expect(dq('widget-detail')!.textContent).not.toContain('Page')
      fresh.resolve({ view: detailView('Pages', 'Fresh zero'), nextPage: 1 })
      await settle()
      expect(dq('widget-detail')!.textContent).toContain('Fresh zero')
      expect(dq('widget-detail')!.textContent).not.toContain('Page one')
      expect(dq('widget-detail')!.textContent).not.toContain('Page zero')
      expect(dq('widget-detail-next')).not.toBeNull()
    })

    it('without handlers.detail there is no open action', () => {
      render(fx('navigation'), { handlers: { act: vi.fn() } })
      expect(action('details')).toBeNull()
    })
  })

  it('schema 3 with an unknown input block: submit hidden, update_app line; with an unknown display block: alt and buttons stay', () => {
    render(fx('future_schema'), { handlers: { act: vi.fn() } })
    expect(action('confirm')).toBeNull()
    expect(q('widget-update-app')!.textContent).toContain('Update the app to see this message')
    unmount(comp); target.remove(); resetWidgetModels()
    render(fx('future_schema_display'), { handlers: { act: vi.fn() } })
    expect(target.textContent).toContain('Alternative text of a display block')
    expect(action('confirm')).not.toBeNull()
    expect(q('widget-update-app')).toBeNull()
  })

  it('layout line: no card shell, blocks open on tap', () => {
    const view: WidgetViewData = { ...fx('line'), blocks: [{ type: 'text', alt: 'Text', text: 'Line details' }] }
    render(view, { handlers: { act: vi.fn() } })
    expect(root().getAttribute('data-layout')).toBe('line')
    expect(q('widget-line')).not.toBeNull()
    expect(q('widget-header')).toBeNull()
    expect(root().className).not.toContain('border')
    expect(target.textContent).toContain('Item A')
    expect(target.textContent).not.toContain('Line details')
    const toggle = q('widget-line-toggle')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    toggle.click()
    flushSync()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(target.textContent).toContain('Line details')
  })

  it('layout line: the open line survives a remount of the row (resize, list recycling)', () => {
    const view: WidgetViewData = { ...fx('line'), blocks: [{ type: 'text', alt: 'Text', text: 'Line details' }] }
    render(view, { handlers: { act: vi.fn() } })
    q('widget-line-toggle')!.click()
    flushSync()
    unmount(comp); target.remove()
    render(view, { handlers: { act: vi.fn() } })
    expect(q('widget-line-toggle')!.getAttribute('aria-expanded')).toBe('true')
    expect(target.textContent).toContain('Line details')
    q('widget-line-toggle')!.click()
    flushSync()
    unmount(comp); target.remove()
    render(view, { handlers: { act: vi.fn() } })
    expect(q('widget-line-toggle')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('provenance agent is marked; system is not', () => {
    render(fx('provenance_agent'))
    expect(q('widget-provenance')!.textContent).toContain('From the assistant')
    unmount(comp); target.remove(); resetWidgetModels()
    render(fx('provenance_system'))
    expect(q('widget-provenance')).toBeNull()
  })

  it('header: title, subtitle and a badge', () => {
    render(fx('state_active'))
    const header = q('widget-header')!
    expect(header.textContent).toContain('Sample card')
    expect(header.textContent).toContain('Two buttons')
    expect(q('widget-badge')!.textContent).toContain('active')
  })

  it('without handlers: the view is drawn, submit buttons are disabled, nothing throws', () => {
    render(fx('state_active'))
    expect(q('widget-header')!.textContent).toContain('Sample card')
    expect(noteInput().value).toBe('Sample')
    expect(action('confirm')!.disabled).toBe(true)
    expect(() => action('confirm')!.click()).not.toThrow()
  })

  it('a click on any button does not bubble to the parent', async () => {
    vi.spyOn(ConfirmDialog, 'open').mockResolvedValue(false)
    const onRowClick = vi.fn()
    const act = vi.fn().mockReturnValue(new Promise(() => {}))
    render(fx('navigation'), { handlers: { act, route: vi.fn() }, onOpen: vi.fn(), onRowClick })
    const link = action('site')!
    link.addEventListener('click', (e) => e.preventDefault())
    for (const id of ['site', 'page', 'details']) action(id)!.click()
    unmount(comp); target.remove(); resetWidgetModels()
    render(fx('action_options'), { handlers: { act }, onRowClick })
    q('widget-action-toggle')!.click()
    await settle()
    action('skip')!.click()
    unmount(comp); target.remove(); resetWidgetModels()
    render(fx('state_active'), { handlers: { act: vi.fn().mockRejectedValue(new Error('x')) }, onRowClick })
    action('confirm')!.click()
    await settle()
    q('widget-retry')!.click()
    await settle()
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('a newer view prop redraws; an older one does not', () => {
    const view = fx('state_active')
    const c = render(view)
    c.setView(bump(view, { header: { title: 'Second' } }))
    flushSync()
    expect(q('widget-header')!.textContent).toContain('Second')
    c.setView({ ...view, header: { title: 'Old' } })
    flushSync()
    expect(q('widget-header')!.textContent).toContain('Second')
    expect(root().getAttribute('data-version')).toBe('2')
  })

  it('after a model reset a mounted view takes the next view of the same version (the viewer changed)', () => {
    const view = fx('state_active')
    const c = render(view)
    c.setView({ ...view, header: { title: 'Viewer B' } })
    flushSync()
    expect(q('widget-header')!.textContent).not.toContain('Viewer B')
    resetWidgetModels()
    flushSync()
    c.setView({ ...view, header: { title: 'Viewer B' } })
    flushSync()
    expect(q('widget-header')!.textContent).toContain('Viewer B')
    expect(root().getAttribute('data-version')).toBe('1')
  })

  it('a changed messageId switches to that message\'s model', () => {
    const c = render(fx('state_active'))
    c.setMessageId('m2')
    c.setView(fx('provenance_agent'))
    flushSync()
    expect(root().getAttribute('data-name')).toBe('provenance_agent')
    expect(q('widget-provenance')).not.toBeNull()
  })

  it('timer: label and time left, ticks, goes out at the end without changing the state', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2030-01-01T00:00:00.000Z'))
    render(fx('timer'), { handlers: { act: vi.fn() } })
    const timer = () => q('widget-timer')
    expect(timer()!.textContent).toContain('Time left')
    expect(timer()!.textContent).toContain('2 hr 14 min')
    vi.advanceTimersByTime(60_000)
    flushSync()
    expect(timer()!.textContent).toContain('2 hr 13 min')
    vi.advanceTimersByTime((2 * 60 + 12) * 60_000 + 30_000)
    flushSync()
    expect(timer()!.textContent).toContain('30 sec')
    vi.advanceTimersByTime(1000)
    flushSync()
    expect(timer()!.textContent).toContain('29 sec')
    vi.advanceTimersByTime(30_000)
    flushSync()
    expect(timer()).toBeNull()
    expect(root().getAttribute('data-state')).toBe('active')
    expect(action('confirm')!.disabled).toBe(true)
  })

  it('actions: style maps to data-style, ghost goes last, labels wrap', () => {
    render(fx('long_content'), { handlers: { act: vi.fn() } })
    const long = action('long')!
    expect(long.getAttribute('data-style')).toBe('primary')
    expect(long.getAttribute('data-kind')).toBe('submit')
    expect(long.className).toContain('whitespace-normal')
    expect(long.className).not.toContain('truncate')
    unmount(comp); target.remove(); resetWidgetModels()
    const view = fx('state_active')
    view.actions = [{ id: 'later', label: 'Later', style: 'ghost', kind: 'submit' }, ...view.actions]
    render(view, { handlers: { act: vi.fn() } })
    expect(actions().map((a) => a.getAttribute('data-action-id'))).toEqual(['confirm', 'decline', 'later'])
  })
})

describe('widget view: submit waits for the required input', () => {
  const send = { id: 'send', label: 'Send', style: 'primary', kind: 'submit' } as const
  const decline = { id: 'decline', label: 'Decline', style: 'secondary', kind: 'submit' } as const

  it('a required choice: submit is disabled until an option is picked, then the press goes out', async () => {
    const act = vi.fn().mockReturnValue(new Promise(() => {}))
    render({ ...fx('choice_carousel'), actions: [send] }, { handlers: { act } })
    expect(action('send')!.disabled).toBe(true)
    action('send')!.click()
    await settle()
    expect(act).not.toHaveBeenCalled()

    ;(target.querySelector('[data-option-id="b"]') as HTMLElement).click()
    flushSync()
    expect(action('send')!.disabled).toBe(false)
    action('send')!.click()
    await settle()
    expect(act).toHaveBeenCalledTimes(1)
    expect(act.mock.calls[0][0]).toMatchObject({ actionId: 'send', input: { pick: ['b'] } })
  })

  it('an answer card without input: both buttons are enabled', () => {
    render({ ...fx('text'), actions: [send, decline] }, { handlers: { act: vi.fn() } })
    expect(action('send')!.disabled).toBe(false)
    expect(action('decline')!.disabled).toBe(false)
  })

  it('an optional choice and an upload without minFiles: submit is enabled on empty input', () => {
    const view = fx('text')
    view.blocks = [
      { type: 'choice', alt: 'Pick', key: 'pick', min: 0, options: [{ id: 'a', label: 'A' }] },
      { type: 'upload', alt: 'Photos', key: 'photos' }
    ]
    view.actions = [send]
    render(view, { handlers: { act: vi.fn() } })
    expect(action('send')!.disabled).toBe(false)
  })

  it('an empty required field disables every submit, never an opener; clearing it disables them again', () => {
    const view = fx('text')
    view.blocks = [{ type: 'fields', alt: 'Form', key: 'form', fields: [{ key: 'note', type: 'text', label: 'Note', required: true }] }]
    view.actions = [send, decline, { id: 'details', label: 'Details', style: 'ghost', kind: 'open' }]
    render(view, { handlers: { act: vi.fn() }, onOpen: vi.fn() })
    const disabled = () => ['send', 'decline', 'details'].map((id) => action(id)!.disabled)
    expect(disabled()).toEqual([true, true, false])
    typeInto(noteInput(), 'Typed')
    expect(disabled()).toEqual([false, false, false])
    typeInto(noteInput(), '')
    expect(disabled()).toEqual([true, true, false])
  })
})

describe('widget view: robustness and compatibility', () => {
  it('mounted without handlers, unmounted, remounted with act: a press reaches the new act', async () => {
    render(fx('state_active'))
    expect(action('confirm')!.disabled).toBe(true)
    unmount(comp); comp = null; target.remove()
    const act = vi.fn(async () => ({ status: 'ok' as const, view: bump(fx('state_active'), { state: 'done' }) }))
    render(fx('state_active'), { handlers: { act } })
    expect(action('confirm')!.disabled).toBe(false)
    action('confirm')!.click()
    await settle()
    expect(act).toHaveBeenCalledTimes(1)
  })

  it('link action: only http(s)/mailto/tel are rendered, with rel noopener noreferrer', () => {
    const view = fx('navigation')
    view.actions = [
      { id: 'ok', label: 'Ok', style: 'secondary', kind: 'link', url: 'https://example.com/x' },
      { id: 'js', label: 'Js', style: 'secondary', kind: 'link', url: 'javascript:alert(1)' },
      { id: 'js2', label: 'Js2', style: 'secondary', kind: 'link', url: ' JaVaScript:alert(1)' },
      { id: 'rel', label: 'Rel', style: 'secondary', kind: 'link', url: '/relative' }
    ]
    render(view)
    expect(actions().map((a) => a.getAttribute('data-action-id'))).toEqual(['ok'])
    const link = action('ok')!
    expect(link.getAttribute('href')).toBe('https://example.com/x')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('a disabled link action has no href (not keyboard-activatable)', () => {
    const view = fx('navigation')
    view.actions = [{ id: 'off', label: 'Off', style: 'secondary', kind: 'link', url: 'https://example.com/x', disabled: true }]
    render(view)
    const el = action('off')!
    expect(el.hasAttribute('href')).toBe(false)
    expect(el.getAttribute('aria-disabled')).toBe('true')
  })

  it('processing: the body also gets pointer-events-none (inert is newer than the compat target)', () => {
    render(fx('state_processing'), { handlers: { act: vi.fn() } })
    const body = q('widget-body')!
    expect(body.classList.contains('pointer-events-none')).toBe(true)
    expect(body.getAttribute('aria-disabled')).toBe('true')
  })

  it('line without header: the pill shows the first block alt, not an empty title', () => {
    const view = fx('line')
    view.header = undefined
    view.blocks = [{ type: 'text', alt: 'Block alt', text: 'Body' }]
    render(view)
    expect(q('widget-line-toggle')!.textContent).toContain('Block alt')
  })

  it('duplicate server ids in keyed lists do not throw', () => {
    const view = fx('text')
    view.blocks = [
      { type: 'text', alt: 'a', key: 'dup', text: 'One' },
      { type: 'text', alt: 'b', key: 'dup', text: 'Two' },
      { type: 'metrics', alt: 'm', metrics: [{ key: 'k', label: 'A', value: '1' }, { key: 'k', label: 'B', value: '2' }] },
      { type: 'files', alt: 'f', files: [{ fileId: 'f', name: 'a.pdf' }, { fileId: 'f', name: 'b.pdf' }] },
      { type: 'table', alt: 't', columns: [{ key: 'c', label: 'C1' }, { key: 'c', label: 'C2' }], rows: [{ c: 'x' }] },
      { type: 'choice', alt: 'c', key: 'pick', options: [{ id: 'o', label: 'O1' }, { id: 'o', label: 'O2' }] },
      { type: 'fields', alt: 'fl', key: 'form', fields: [{ key: 'n', type: 'text', label: 'N1' }, { key: 'n', type: 'text', label: 'N2' }] }
    ]
    render(view)
    expect(target.textContent).toContain('Two')
    expect(target.textContent).toContain('b.pdf')
    expect(target.textContent).toContain('O2')
    expect(target.textContent).toContain('N2')
    expect(target.querySelectorAll('[data-testid="widget-metric"]').length).toBe(2)
  })

  it('an unknown field type renders read-only (label and value), never as an input', () => {
    const view = fx('text')
    view.blocks = [{ type: 'fields', alt: 'Form', key: 'form', fields: [
      { key: 'a', type: 'text', label: 'A' },
      { key: 'level', type: 'slider' as any, label: 'Level', value: '5' }
    ] }]
    view.actions = [{ id: 'confirm', label: 'Confirm', style: 'primary', kind: 'submit' }]
    render(view, { handlers: { act: vi.fn() } })
    const row = target.querySelector('[data-testid="widget-field"][data-field-key="level"]') as HTMLElement
    expect(row.getAttribute('data-control')).toBe('readonly')
    expect(row.textContent).toContain('Level')
    expect(row.textContent).toContain('5')
    expect(row.querySelector('input, textarea, [role="switch"], [role="radio"], button')).toBeNull()
    expect(action('confirm')).not.toBeNull()
    expect(q('widget-update-app')).toBeNull()
  })

  it('schema 3 with an unknown field type: submit hidden, "update the app" shown', () => {
    const view = fx('text')
    view.schema = 3
    view.blocks = [{ type: 'fields', alt: 'Form', key: 'form', fields: [{ key: 'level', type: 'slider' as any, label: 'Level' }] }]
    view.actions = [{ id: 'confirm', label: 'Confirm', style: 'primary', kind: 'submit' }]
    render(view, { handlers: { act: vi.fn() } })
    expect(action('confirm')).toBeNull()
    expect(q('widget-update-app')).not.toBeNull()
  })

  it('timer: an unparseable `until` is no timer — nothing shown, submit stays enabled', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const view = fx('timer')
    view.timer = { until: 'not a date', label: 'Time left' }
    render(view, { handlers: { act: vi.fn() } })
    expect(q('widget-timer')).toBeNull()
    expect(action('confirm')!.disabled).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('timer: no pending timers after unmount', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2030-01-01T00:00:00.000Z'))
    render(fx('timer'), { handlers: { act: vi.fn() } })
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount(comp); comp = null
    expect(vi.getTimerCount()).toBe(0)
  })
})
