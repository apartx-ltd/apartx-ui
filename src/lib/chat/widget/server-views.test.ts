// @vitest-environment jsdom
// Views dumped from the server (apartx-server definitions): each one must mount in WidgetView with every block
// drawn by its own component, with no "update the app" line and only action kinds the kit knows.
// The dump is product data, so it lives outside the library, in test-data/chat/server-views.json. To regenerate it,
// run the server test `widget-views-dump.test.ts` with WIDGET_DUMP=<path> (MOCHA_GREP="views dump") and copy the
// written file over test-data/chat/server-views.json.
import { describe, it, expect, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './widget-view.harness.svelte'
import { missingInput } from './helpers'
import { resetWidgetModels, widgetModel } from './model.svelte'
import type { WidgetField, WidgetViewData } from './types'
import dump from '../../../../test-data/chat/server-views.json'

const items = dump.items as unknown as { name: string, example: string, role: string, view: WidgetViewData }[]
const KNOWN_KINDS = ['submit', 'open', 'link', 'route']

let comp: any = null
let target: HTMLElement

afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  resetWidgetModels()
})

describe('server views', () => {
  it('the dump is not empty', () => {
    expect(items.length).toBeGreaterThan(0)
  })

  items.forEach((item, i) => {
    it(`${item.name} / ${item.example} / ${item.role} mounts without fallback`, () => {
      target = document.createElement('div')
      document.body.appendChild(target)
      comp = mount(Harness, { target, props: { messageId: `server-${i}`, view: structuredClone(item.view) } as any })
      flushSync()
      expect(target.querySelector('[data-testid="widget"]')).not.toBeNull()
      expect(target.querySelector('[data-block-fallback]')).toBeNull()
      expect(target.querySelector('[data-testid="widget-update-app"]')).toBeNull()
      for (const action of item.view.actions ?? []) expect(KNOWN_KINDS).toContain(action.kind)
    })
  })
})

describe('server views: required input', () => {
  const INPUT_TYPES = ['choice', 'fields', 'upload']
  const inputsOf = (view: WidgetViewData) =>
    (view.blocks as any[]).flatMap((b) => (b.type === 'section' ? b.blocks : [b])).filter((b) => INPUT_TYPES.includes(b.type) && !b.readonly)

  /** The least the server accepts for a required field of this type. */
  const least = (field: WidgetField): unknown => {
    if (field.type === 'number') return field.min ?? 0
    if (field.type === 'toggle') return false
    if (field.type === 'select') return field.options![0].id
    if (field.type === 'dateRange') return { from: '2027-01-02', to: '2027-01-02' }
    return 'a'
  }
  const leastOf = (block: any): unknown => {
    if (block.type === 'choice') return block.options.filter((o: any) => !o.disabled).slice(0, block.min ?? 1).map((o: any) => o.id)
    if (block.type === 'upload') return Array.from({ length: block.minFiles ?? 0 }, (_, i) => `f${i}`)
    return Object.fromEntries(block.fields.filter((f: WidgetField) => f.required).map((f: WidgetField) => [f.key, least(f)]))
  }

  const pressable = items.filter((item) => item.view.actions.some((a) => a.kind === 'submit'))

  it('the dump has pressable views with input and without it', () => {
    expect(pressable.some((item) => inputsOf(item.view).length > 0)).toBe(true)
    expect(pressable.some((item) => inputsOf(item.view).length === 0)).toBe(true)
  })

  pressable.forEach((item, i) => {
    it(`${item.name} / ${item.example} / ${item.role}: nothing is missing once the required input has its least value`, () => {
      const model = widgetModel(`least-${i}`, structuredClone(item.view), () => undefined)
      for (const block of inputsOf(item.view)) model.setValue(block.key, leastOf(block))
      expect(missingInput(model.view, model.input)).toEqual([])
    })
  })

  it('an unanswered question and a request without a price are missing their input', () => {
    const missingOf = (name: string, example: string) => {
      const item = pressable.find((it) => it.name === name && it.example === example)!
      const model = widgetModel(`${name}-empty`, structuredClone(item.view), () => undefined)
      return missingInput(model.view, model.input)
    }
    expect(missingOf('ai_question', 'pending')).toEqual(['answer'])
    expect(missingOf('cleaning_request', 'open')).toEqual(['offer.price'])
  })
})
