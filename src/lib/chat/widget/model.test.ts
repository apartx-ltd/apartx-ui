import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { widgetModel, dropWidgetModel, resetWidgetModels } from './model.svelte'
import type { WidgetAction, WidgetHandlers, WidgetReply, WidgetViewData } from './types'

const submit: WidgetAction = { id: 'confirm', label: 'Confirm', style: 'primary', kind: 'submit' }
const other: WidgetAction = { id: 'decline', label: 'Decline', style: 'secondary', kind: 'submit' }

const view = (patch: Partial<WidgetViewData> = {}): WidgetViewData => ({
  schema: 1,
  name: 'sample',
  layout: 'card',
  provenance: 'system',
  state: 'active',
  version: 1,
  blocks: [
    { type: 'text', alt: 'Text', text: 'Hello' },
    { type: 'choice', alt: 'Pick', key: 'pick', options: [{ id: 'a', label: 'Item A' }, { id: 'b', label: 'Item B' }], selected: ['a'] },
    { type: 'fields', alt: 'Form', key: 'form', fields: [{ key: 'email', type: 'email', label: 'Email', value: 'x@y.z' }, { key: 'note', type: 'text', label: 'Note' }] },
    { type: 'fields', alt: 'Locked', key: 'locked', readonly: true, fields: [{ key: 'id', type: 'text', label: 'Id', value: '42' }] },
    {
      type: 'section', alt: 'More', title: 'More', blocks: [
        { type: 'upload', alt: 'Files', key: 'docs', files: [
          { fileId: 'f1', name: 'a.pdf', status: 'uploaded' },
          { fileId: 'f2', name: 'b.pdf', status: 'uploading' },
          { fileId: 'f3', name: 'c.pdf' }
        ] }
      ]
    }
  ],
  actions: [submit, other],
  ...patch
})

const reply = (status: WidgetReply['status'], v: WidgetViewData, errors?: Record<string, string>): WidgetReply =>
  ({ status, view: v, ...(errors ? { errors } : {}) })

const deferred = <T>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }

beforeEach(() => { vi.useFakeTimers(); resetWidgetModels() })
afterEach(() => { resetWidgetModels(); vi.useRealTimers() })

describe('widget model', () => {
  it('press шлёт actionId, version, key и значения редактируемых блоков; readonly-блок в ввод не попадает', async () => {
    const act = vi.fn(async () => reply('ok', view({ version: 2 })))
    const m = widgetModel('m1', view(), () => ({ act }))
    m.setValue('pick', ['b'])
    await m.press(submit)
    expect(act).toHaveBeenCalledTimes(1)
    const args = act.mock.calls[0][0] as any
    expect(args.messageId).toBe('m1')
    expect(args.actionId).toBe('confirm')
    expect(args.version).toBe(1)
    expect(typeof args.key).toBe('string')
    expect(args.key.length).toBeGreaterThan(0)
    expect(args.input).toEqual({ pick: ['b'], form: { email: 'x@y.z' }, docs: ['f1', 'f3'] })
    expect('locked' in args.input).toBe(false)
  })

  it('второй press до ответа не шлёт второй запрос', async () => {
    const d = deferred<WidgetReply>()
    const act = vi.fn(() => d.promise)
    const m = widgetModel('m1', view(), () => ({ act }))
    const first = m.press(submit)
    expect(m.pending).toBe('confirm')
    await m.press(other)
    expect(act).toHaveBeenCalledTimes(1)
    d.resolve(reply('ok', view({ version: 2 })))
    await first
    expect(m.pending).toBe(null)
  })

  it('ok: вид заменён, черновик очищен', async () => {
    const next = view({ version: 2, blocks: [{ type: 'choice', alt: 'Pick', key: 'pick', options: [{ id: 'a', label: 'Item A' }], selected: ['a'] }] })
    const act = vi.fn(async () => reply('ok', next))
    const m = widgetModel('m1', view(), () => ({ act }))
    m.setValue('pick', ['b'])
    expect(m.input.pick).toEqual(['b'])
    await m.press(submit)
    expect(m.view).toBe(next)
    expect(m.input).toEqual({ pick: ['a'] })
  })

  it('stale: вид заменён, набранное в сохранившихся редактируемых блоках осталось, act вызван один раз', async () => {
    const next = view({
      version: 3,
      blocks: [
        { type: 'choice', alt: 'Pick', key: 'pick', options: [{ id: 'a', label: 'Item A' }], selected: ['a'] },
        { type: 'fields', alt: 'Form', key: 'form', readonly: true, fields: [{ key: 'email', type: 'email', label: 'Email', value: 'x@y.z' }] }
      ]
    })
    const act = vi.fn(async () => reply('stale', next))
    const m = widgetModel('m1', view(), () => ({ act }))
    m.setValue('pick', ['b'])
    m.setValue('form', { email: 'new@y.z' })
    m.setValue('docs', ['f1'])
    await m.press(submit)
    expect(act).toHaveBeenCalledTimes(1)
    expect(m.view.version).toBe(3)
    expect(m.input.pick).toEqual(['b'])
    expect(m.input.form).toEqual({ email: 'x@y.z' })
    expect('docs' in m.input).toBe(false)
  })

  it('invalid: errors по ключам "form.email", черновик сохранён, state остаётся active', async () => {
    const act = vi.fn(async () => reply('invalid', view({ version: 2 }), { 'form.email': 'Bad email' }))
    const m = widgetModel('m1', view(), () => ({ act }))
    m.setValue('form', { email: 'bad' })
    await m.press(submit)
    expect(m.errors).toEqual({ 'form.email': 'Bad email' })
    expect(m.input.form).toEqual({ email: 'bad' })
    expect(m.view.state).toBe('active')
    expect(m.view.version).toBe(2)
    m.setValue('form', { email: 'good@y.z' })
    expect(m.errors).toEqual({})
  })

  it('сеть упала: failed, retry шлёт тот же key и тот же ввод; следующий press — новый key', async () => {
    const act = vi.fn<WidgetHandlers['act']>()
    act.mockRejectedValueOnce(new Error('offline'))
    act.mockRejectedValueOnce(new Error('offline'))
    act.mockRejectedValueOnce(new Error('offline'))
    const m = widgetModel('m1', view(), () => ({ act }))
    m.setValue('pick', ['b'])
    await m.press(submit, 'opt')
    expect(m.failed).toBe(true)
    expect(m.pending).toBe(null)
    m.setValue('pick', ['a', 'b'])
    await m.retry()
    const [first, second] = act.mock.calls.map((c) => c[0])
    expect(second.key).toBe(first.key)
    expect(second.input).toEqual(first.input)
    expect(second.option).toBe('opt')
    expect(second.input.pick).toEqual(['b'])
    await m.press(submit)
    const third = act.mock.calls[2][0]
    expect(third.key).not.toBe(first.key)
    expect(third.input.pick).toEqual(['a', 'b'])
  })

  it('sync с меньшей или равной версией ничего не меняет', () => {
    const start = view({ version: 2 })
    const m = widgetModel('m1', start, () => undefined)
    m.setValue('pick', ['b'])
    m.sync(view({ version: 2, state: 'done' }))
    m.sync(view({ version: 1, state: 'done' }))
    expect(m.view).toBe(start)
    expect(m.input.pick).toEqual(['b'])
  })

  it('sync в done: черновик заморожен — показывается значение вида, а не набранное', () => {
    const m = widgetModel('m1', view(), () => undefined)
    m.setValue('form', { email: 'typed@y.z' })
    const done = view({ version: 2, state: 'done' })
    done.blocks = done.blocks.map((b) => (b.type === 'fields' ? { ...b, readonly: true } : b))
    m.sync(done)
    expect(m.view.state).toBe('done')
    expect(m.input.form).toEqual({ email: 'x@y.z' })
  })

  it('та же модель возвращается для того же messageId после «размонтирования»; набранное на месте', () => {
    const a = widgetModel('m1', view(), () => undefined)
    a.setValue('pick', ['b'])
    const b = widgetModel('m1', view(), () => undefined)
    expect(b).toBe(a)
    expect(b.input.pick).toEqual(['b'])
    const next = view({ version: 2 })
    const c = widgetModel('m1', next, () => undefined)
    expect(c.view).toBe(next)
    expect(c.input.pick).toEqual(['b'])
    dropWidgetModel('m1')
    expect(widgetModel('m1', view(), () => undefined)).not.toBe(a)
  })

  it('setValue планирует change через 400 мс; три изменения подряд — один запрос', async () => {
    const change = vi.fn(async () => reply('ok', view({ version: 2 })))
    const m = widgetModel('m1', view(), () => ({ act: vi.fn(), change }))
    m.setValue('pick', ['a'])
    vi.advanceTimersByTime(200)
    m.setValue('pick', ['b'])
    vi.advanceTimersByTime(200)
    m.setValue('pick', ['a', 'b'])
    vi.advanceTimersByTime(399)
    expect(change).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(change).toHaveBeenCalledTimes(1)
    const args = change.mock.calls[0][0] as any
    expect(args).toEqual({ messageId: 'm1', version: 1, input: { pick: ['a', 'b'], form: { email: 'x@y.z' }, docs: ['f1', 'f3'] } })
    await flush()
    expect(m.view.version).toBe(2)
  })

  it('ответ change, обогнанный более новым запросом, отбрасывается', async () => {
    const d1 = deferred<WidgetReply>()
    const d2 = deferred<WidgetReply>()
    const change = vi.fn().mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise)
    const m = widgetModel('m1', view(), () => ({ act: vi.fn(), change }))
    m.setValue('pick', ['b'])
    vi.advanceTimersByTime(400)
    m.setValue('pick', ['a'])
    vi.advanceTimersByTime(400)
    expect(change).toHaveBeenCalledTimes(2)
    d2.resolve(reply('ok', view({ version: 3 })))
    await flush()
    expect(m.view.version).toBe(3)
    d1.resolve(reply('ok', view({ version: 5, state: 'done' })))
    await flush()
    expect(m.view.version).toBe(3)
  })

  it('ok на change не стирает набранное после отправки запроса', async () => {
    const d = deferred<WidgetReply>()
    const change = vi.fn().mockReturnValueOnce(d.promise).mockReturnValue(new Promise(() => {}))
    const m = widgetModel('m1', view(), () => ({ act: vi.fn(), change }))
    m.setValue('pick', ['b'])
    vi.advanceTimersByTime(400)
    m.setValue('form', { email: 'later@y.z' })
    d.resolve(reply('ok', view({ version: 2 })))
    await flush()
    expect(m.input.pick).toEqual(['a'])
    expect(m.input.form).toEqual({ email: 'later@y.z' })
  })

  it('press отменяет отложенный change: invalid-ошибки не стираются оставшимся таймером', async () => {
    const act = vi.fn(async () => reply('invalid', view({ version: 2 }), { 'form.email': 'Bad email' }))
    const change = vi.fn(async () => reply('ok', view({ version: 3 })))
    const m = widgetModel('m1', view(), () => ({ act, change }))
    m.setValue('form', { email: 'bad' })
    vi.advanceTimersByTime(100)
    await m.press(submit)
    vi.advanceTimersByTime(1000)
    await flush()
    expect(change).not.toHaveBeenCalled()
    expect(m.errors).toEqual({ 'form.email': 'Bad email' })
  })

  it('ответ change, пришедший после начатого и завершённого press, отбрасывается', async () => {
    const d = deferred<WidgetReply>()
    const change = vi.fn().mockReturnValueOnce(d.promise)
    const act = vi.fn(async () => reply('invalid', view({ version: 2 }), { 'form.email': 'Bad email' }))
    const m = widgetModel('m1', view(), () => ({ act, change }))
    m.setValue('form', { email: 'bad' })
    vi.advanceTimersByTime(400)
    expect(change).toHaveBeenCalledTimes(1)
    await m.press(submit)
    d.resolve(reply('ok', view({ version: 5, state: 'done' })))
    await flush()
    expect(m.view.version).toBe(2)
    expect(m.errors).toEqual({ 'form.email': 'Bad email' })
  })

  it('retry во время идущего press ничего не шлёт', async () => {
    const d = deferred<WidgetReply>()
    const act = vi.fn<WidgetHandlers['act']>()
    act.mockRejectedValueOnce(new Error('offline'))
    act.mockReturnValueOnce(d.promise)
    const m = widgetModel('m1', view(), () => ({ act }))
    await m.press(submit)
    expect(m.failed).toBe(true)
    const retrying = m.retry()
    expect(m.pending).toBe('confirm')
    await m.retry()
    expect(act).toHaveBeenCalledTimes(2)
    d.resolve(reply('ok', view({ version: 2 })))
    await retrying
    expect(m.failed).toBe(false)
  })

  it('без обработчика change setValue запросов не шлёт', () => {
    const act = vi.fn()
    const m = widgetModel('m1', view(), () => ({ act }))
    m.setValue('pick', ['b'])
    vi.advanceTimersByTime(1000)
    expect(act).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('outdated: schema 2 + неизвестный блок с key → true; неизвестный блок без key → false', () => {
    const withKey = widgetModel('m1', view({ schema: 2, blocks: [{ type: 'rating', alt: 'Rate', key: 'stars' }] }), () => undefined)
    expect(withKey.outdated).toBe(true)
    const nested = widgetModel('m2', view({
      schema: 2,
      blocks: [{ type: 'section', alt: 'S', title: 'S', blocks: [{ type: 'rating', alt: 'Rate', key: 'stars' } as any] }]
    }), () => undefined)
    expect(nested.outdated).toBe(true)
    const withoutKey = widgetModel('m3', view({ schema: 2, blocks: [{ type: 'rating', alt: 'Rate' }] }), () => undefined)
    expect(withoutKey.outdated).toBe(false)
    const sameSchema = widgetModel('m4', view({ schema: 1, blocks: [{ type: 'rating', alt: 'Rate', key: 'stars' }] }), () => undefined)
    expect(sameSchema.outdated).toBe(false)
  })

  it('busy: press ничего не шлёт, пока setBusy(key, true); expanded переживает повторное получение модели', async () => {
    const act = vi.fn(async () => reply('ok', view({ version: 2 })))
    const m = widgetModel('m1', view(), () => ({ act }))
    m.setBusy('docs', true)
    expect(m.busy).toBe(true)
    await m.press(submit)
    expect(act).not.toHaveBeenCalled()
    m.setBusy('docs', false)
    expect(m.busy).toBe(false)
    m.setExpanded(4, true)
    const again = widgetModel('m1', view(), () => ({ act }))
    expect(again.expanded).toEqual({ '4': true })
    await again.press(submit)
    expect(act).toHaveBeenCalledTimes(1)
    expect(again.expanded).toEqual({ '4': true })
  })

  it('строка-виджет: раскрытие (`line`) живёт в модели — переживает повторное получение и новую версию, сбрасывается reset', () => {
    const m = widgetModel('m1', view({ layout: 'line' }), () => undefined)
    expect(m.expanded.line).toBeUndefined()
    m.setExpanded('line', true)
    m.setExpanded(4, true)
    const again = widgetModel('m1', view({ layout: 'line', version: 2 }), () => undefined)
    expect(again).toBe(m)
    expect(again.expanded).toEqual({ line: true, '4': true })
    again.setExpanded('line', false)
    expect(again.expanded.line).toBe(false)
    again.setExpanded('line', true)
    resetWidgetModels()
    expect(widgetModel('m1', view({ layout: 'line' }), () => undefined).expanded).toEqual({})
  })

  it('201-я модель вытесняет самую давнюю', () => {
    const first = widgetModel('m0', view(), () => undefined)
    const second = widgetModel('m1', view(), () => undefined)
    for (let i = 2; i < 200; i++) widgetModel(`m${i}`, view(), () => undefined)
    // m0 тронута — самой давней становится m1
    expect(widgetModel('m0', view(), () => undefined)).toBe(first)
    widgetModel('m200', view(), () => undefined)
    expect(widgetModel('m0', view(), () => undefined)).toBe(first)
    expect(widgetModel('m1', view(), () => undefined)).not.toBe(second)
  })

  it('local: тот же объект для того же ключа; sync держит его, пока блок есть и не readonly, иначе сбрасывает и busy', () => {
    const m = widgetModel('m1', view(), () => undefined)
    const a = m.local('docs', () => ({ rows: [] as string[] }))
    expect(m.local('docs', () => ({ rows: ['other'] }))).toBe(a)
    expect(a.rows).toEqual([])
    m.setBusy('docs', true)
    widgetModel('m1', view({ version: 2 }), () => undefined)
    expect(m.local('docs', () => ({ rows: ['x'] }))).toBe(a)
    expect(m.busy).toBe(true)
    const readonlyView = view({ version: 3 })
    ;(readonlyView.blocks[4] as any).blocks[0].readonly = true
    widgetModel('m1', readonlyView, () => undefined)
    expect(m.busy).toBe(false)
    const fresh = m.local('docs', () => ({ rows: ['x'] }))
    expect(fresh).not.toBe(a)
    expect(fresh.rows).toEqual(['x'])
    const b = m.local('gone', () => ({ n: 1 }))
    widgetModel('m1', view({ version: 4 }), () => undefined)
    expect(m.local('gone', () => ({ n: 2 })).n).toBe(2)
    expect(b.n).toBe(1)
  })

  it('press: ключ идемпотентности строится из getRandomValues (crypto без UUID-метода), уникален и не короче 8 символов', async () => {
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: <T extends ArrayBufferView>(a: T) => real.getRandomValues(a as any) as T })
    try {
      const act = vi.fn(async (args: { version: number }) => reply('ok', view({ version: args.version + 1 })))
      const m = widgetModel('m1', view(), () => ({ act }))
      await m.press(submit)
      await m.press(submit)
      await m.press(submit)
      const keys = act.mock.calls.map((c) => (c[0] as any).key as string)
      expect(keys).toHaveLength(3)
      expect(new Set(keys).size).toBe(3)
      for (const key of keys) expect(key.length).toBeGreaterThanOrEqual(8)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('повторное получение модели с другими обработчиками: зовутся новые, а не первые', async () => {
    const m = widgetModel('m1', view(), () => undefined)
    await m.press(submit)
    const act = vi.fn(async () => reply('ok', view({ version: 2 })))
    expect(widgetModel('m1', view(), () => ({ act }))).toBe(m)
    await m.press(submit)
    expect(act).toHaveBeenCalledTimes(1)
    const act2 = vi.fn(async () => reply('ok', view({ version: 3 })))
    widgetModel('m1', view({ version: 2 }), () => ({ act: act2 }))
    await m.press(submit)
    expect(act2).toHaveBeenCalledTimes(1)
    expect(act).toHaveBeenCalledTimes(1)
  })

  it('outdated: schema 2 + блок fields с неизвестным типом поля → true; при schema 1 → false', () => {
    const fields = (schema: number) => view({
      schema,
      blocks: [{ type: 'fields', alt: 'Form', key: 'form', fields: [{ key: 'level', type: 'slider' as any, label: 'Level' }] }]
    })
    expect(widgetModel('m1', fields(2), () => undefined).outdated).toBe(true)
    expect(widgetModel('m2', fields(1), () => undefined).outdated).toBe(false)
    const known = view({ schema: 2, blocks: [{ type: 'fields', alt: 'Form', key: 'form', fields: [{ key: 'a', type: 'text', label: 'A' }] }] })
    expect(widgetModel('m3', known, () => undefined).outdated).toBe(false)
  })

  it('неизвестный тип поля не попадает в ввод: ни значение вида, ни запись черновика', async () => {
    const act = vi.fn(async () => reply('ok', view({ version: 2 })))
    const v = view({ blocks: [{ type: 'fields', alt: 'Form', key: 'form', fields: [
      { key: 'a', type: 'text', label: 'A', value: 'x' },
      { key: 'level', type: 'slider' as any, label: 'Level', value: '5' }
    ] }] })
    const m = widgetModel('m1', v, () => ({ act }))
    expect(m.input).toEqual({ form: { a: 'x' } })
    m.setValue('form', { a: 'y', level: '7' })
    await m.press(submit)
    expect((act.mock.calls[0] as any)[0].input).toEqual({ form: { a: 'y' } })
  })

  it('поздний успех после неудачного нажатия снимает строку повтора', async () => {
    const act = vi.fn<WidgetHandlers['act']>()
    act.mockRejectedValueOnce(new Error('offline'))
    const m = widgetModel('m1', view(), () => ({ act }))
    await m.press(submit)
    expect(m.failed).toBe(true)
    m.sync(view({ version: 1, blocks: [] }))
    expect(m.failed).toBe(true)
    m.sync(view({ version: 2, state: 'done', blocks: [], actions: [] }))
    expect(m.view.state).toBe('done')
    expect(m.failed).toBe(false)
    await m.retry()
    expect(act).toHaveBeenCalledTimes(1)
  })

  it('после сброса моделей вид той же версии принимается заново', () => {
    const first = view({ blocks: [{ type: 'text', alt: 'Text', text: 'For viewer A' }] })
    const m = widgetModel('m1', first, () => undefined)
    const second = view({ blocks: [{ type: 'text', alt: 'Text', text: 'For viewer B' }] })
    expect(widgetModel('m1', second, () => undefined).view).toBe(first)
    resetWidgetModels()
    const fresh = widgetModel('m1', second, () => undefined)
    expect(fresh).not.toBe(m)
    expect(fresh.view).toBe(second)
  })

  it('вид без blocks и actions: модель нормализует их в пустые массивы и не падает', () => {
    const broken = { ...view(), blocks: undefined, actions: undefined } as unknown as WidgetViewData
    const m = widgetModel('m1', broken, () => undefined)
    expect(m.view.blocks).toEqual([])
    expect(m.view.actions).toEqual([])
    expect(m.input).toEqual({})
    expect(m.outdated).toBe(false)
    m.sync({ ...view({ version: 2 }), blocks: null } as unknown as WidgetViewData)
    expect(m.view.version).toBe(2)
    expect(m.view.blocks).toEqual([])
  })
})
