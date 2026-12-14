// @vitest-environment jsdom
// Views dumped from the server (apartx-server definitions): each one must mount in WidgetView with every block
// drawn by its own component, with no "update the app" line and only action kinds the kit knows.
// The dump is product data, so it lives outside the library, in test-data/chat/server-views.json. To regenerate it,
// run the server test `widget-views-dump.test.ts` with WIDGET_DUMP=<path> (MOCHA_GREP="views dump") and copy the
// written file over test-data/chat/server-views.json.
import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './widget-view.harness.svelte'
import { resetWidgetModels } from './model.svelte'
import { setChatI18n } from '../i18n'
import type { WidgetViewData } from './types'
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

  // The same views under a translating `t`: each still mounts, and a keyed header title is drawn translated.
  describe('translated on the client', () => {
    beforeAll(() => setChatI18n((key, opts) => (key.startsWith('chat.widget.') ? opts?.defaultValue : `«${opts?.defaultValue}»`)))
    afterAll(() => setChatI18n((key, opts) => (opts && typeof opts.defaultValue === 'string' ? opts.defaultValue : key)))

    items.forEach((item, i) => {
      it(`${item.name} / ${item.example} / ${item.role} mounts translated`, () => {
        target = document.createElement('div')
        document.body.appendChild(target)
        comp = mount(Harness, { target, props: { messageId: `server-t-${i}`, view: structuredClone(item.view) } as any })
        flushSync()
        expect(target.querySelector('[data-testid="widget"]')).not.toBeNull()
        expect(target.querySelector('[data-block-fallback]')).toBeNull()
        const keyedTitle = item.view.i18n?.some((r) => r.path.length === 2 && r.path[0] === 'header' && r.path[1] === 'title')
        if (!keyedTitle || item.view.layout !== 'card') return
        expect(target.querySelector('[data-testid="widget-header"] h3')!.textContent).toBe(`«${item.view.header!.title}»`)
      })
    })
  })
})
