// @vitest-environment jsdom
// Views dumped from the server (apartx-server definitions): each one must mount in WidgetView with every block
// drawn by its own component, with no "update the app" line and only action kinds the kit knows.
// The dump is product data, so it lives outside the library, in test-data/chat/server-views.json. To regenerate it,
// run the server test `widget-views-dump.test.ts` with WIDGET_DUMP=<path> (MOCHA_GREP="views dump") and copy the
// written file over test-data/chat/server-views.json.
import { describe, it, expect, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './widget-view.harness.svelte'
import { resetWidgetModels } from './model.svelte'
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
})
