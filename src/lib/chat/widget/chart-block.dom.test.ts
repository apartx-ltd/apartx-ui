// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'

vi.mock('../../chart/Chart.svelte', () => import('./chart-block.stub.svelte'))

import Harness from './chart-block.harness.svelte'
import { ChartBlock as ChartRenderer } from './chart'
import { estimateWidgetHeight } from './estimate'
import { dropWidgetModel, widgetModel } from './model.svelte'
import type { ChartBlock, WidgetBlock, WidgetViewData } from './types'

const bar: ChartBlock = {
  type: 'chart', alt: 'Jan: 10 KZT', kind: 'bar', labels: ['Jan', 'Feb'], unit: 'KZT', series: [{ label: 'Revenue', values: [10, 20] }]
}
const two = [{ label: 'A', values: [1, 2] }, { label: 'B', values: [3, 4] }]
const view = (blocks: WidgetBlock[], patch: Partial<WidgetViewData> = {}): WidgetViewData =>
  ({ schema: 2, name: 'c', layout: 'card', provenance: 'agent', state: 'active', version: 1, blocks, actions: [], ...patch })

let comp: any = null
let target: HTMLElement
const style = document.createElement('style')

beforeEach(() => {
  style.textContent = '.text-primary{color:#112233} .dark .text-primary{color:#aabbcc}'
  document.head.append(style)
  // jsdom has neither; the width stays 0, so the legend counts as one row (legend.test.ts checks the wrapping).
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  style.remove()
  document.documentElement.className = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function render(blocks: WidgetBlock[], props: Record<string, unknown> = { chart: ChartRenderer }) {
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(Harness, { target, props: { blocks, ...props } as any })
  flushSync()
}
const q = (id: string) => target.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('chart block', () => {
  it('не подключён: показан alt', () => {
    render([bar], {})
    expect(q('widget-block-chart')).toBeNull()
    expect(q('widget-block-alt')!.textContent).toBe('Jan: 10 KZT')
  })

  it('не подключён: строки alt остаются строками, оценка считает каждую', () => {
    const alt = ['Jan: 10 KZT', 'Feb: 20 KZT', 'Mar: 30 KZT'].join('\n')
    render([{ ...bar, alt }], {})
    expect(q('widget-block-alt')!.textContent).toBe(alt)
    expect(q('widget-block-alt')!.classList.contains('whitespace-pre-line')).toBe(true)
    expect(estimateWidgetHeight(view([{ ...bar, alt }]))).toBe(56 + 60)
  })

  it('подключён: график своего вида, у холста подпись alt', () => {
    render([bar], { chart: ChartRenderer, locale: 'de' })
    expect(q('widget-block-chart')!.dataset.kind).toBe('bar')
    const canvas = q('chart-stub')!
    expect(canvas.dataset.type).toBe('bar')
    expect(canvas.dataset.tick).toBe('1.500 KZT')
    expect(canvas.getAttribute('role')).toBe('img')
    expect(canvas.getAttribute('aria-label')).toBe('Jan: 10 KZT')
    expect(q('widget-block-alt')).toBeNull()
  })

  it('подключён, но блок не рисуется (значений меньше, чем подписей): показан alt', () => {
    render([{ ...bar, series: [{ label: 'Revenue', values: [10] }] }])
    expect(q('widget-block-chart')).toBeNull()
    expect(q('widget-block-alt')!.textContent).toBe('Jan: 10 KZT')
  })

  it('внутри section график тоже рисуется', () => {
    render([{ type: 'section', alt: 'S', title: 'S', blocks: [bar] }])
    expect(q('widget-block-section')!.querySelector('[data-testid="widget-block-chart"]')).not.toBeNull()
  })

  it('смена темы перечитывает цвета', async () => {
    render([bar])
    expect(q('chart-stub')!.dataset.colors).toBe('["rgb(17, 34, 51)"]')
    document.documentElement.classList.add('dark')
    await vi.waitFor(() => {
      flushSync()
      expect(q('chart-stub')!.dataset.colors).toBe('["rgb(170, 187, 204)"]')
    })
  })

  it('оценка высоты совпадает с высотой блока: вид и легенда', () => {
    const cases: [ChartBlock, number][] = [
      [bar, 180],
      [{ ...bar, series: two }, 208],
      // Six long names slant on a phone: 20 px more.
      [{ ...bar, labels: Array.from({ length: 6 }, (_, i) => `Apartment ${i}`), series: [{ label: 'A', values: [1, 2, 3, 4, 5, 6] }] }, 200],
      // Twelve rows of horizontal bars, 20 px each.
      [{ ...bar, horizontal: true, labels: Array.from({ length: 12 }, (_, i) => `Item ${i}`), series: [{ label: 'A', values: Array.from({ length: 12 }, () => 1) }] }, 270],
      [{ ...bar, kind: 'pie' }, 248],
      [{ ...bar, kind: 'radar' }, 220],
      [{ ...bar, kind: 'radar', series: two }, 248],
      [{ ...bar, kind: 'scatter', series: [{ label: 'P', points: [{ x: 1, y: 2 }] }] }, 180],
    ]
    for (const [block, height] of cases) {
      render([block])
      expect(q('widget-block-chart')!.style.height).toBe(`${height}px`)
      expect(estimateWidgetHeight(view([block]), { charts: true })).toBe(56 + height)
      unmount(comp)
      comp = null
      target.remove()
    }
  })

  it('оценка без подключённого графика — по тексту alt, и внутри section', () => {
    expect(estimateWidgetHeight(view([bar]))).toBe(56 + 40)
    const long = { ...bar, alt: 'x'.repeat(450) }
    expect(estimateWidgetHeight(view([long]))).toBe(56 + 200)
    const section: WidgetBlock = { type: 'section', alt: 'S', title: 'S', blocks: [bar] }
    expect(estimateWidgetHeight(view([section]))).toBe(56 + 40 + 40)
    expect(estimateWidgetHeight(view([section]), { charts: true })).toBe(56 + 40 + 180)
  })

  it('битый блок (пустые элементы в рядах и подписях): alt, без исключения', () => {
    for (const patch of [{ series: [null] }, { labels: [null, 'Feb'] }, { series: [{ label: 'A' }] }, { series: null }]) {
      render([{ ...bar, ...patch } as unknown as ChartBlock])
      expect(q('widget-block-alt')!.textContent).toBe('Jan: 10 KZT')
      unmount(comp)
      comp = null
      target.remove()
    }
  })

  it('блок chart известен киту: вид не устаревший, даже если схема новее и блок не подключён', () => {
    const model = (v: WidgetViewData) => {
      dropWidgetModel('chart')
      return widgetModel('chart', v, () => undefined)
    }
    expect(model(view([bar])).outdated).toBe(false)
    // A chart carries no `key`, but a stray one must not turn it into an unknown input block either.
    const keyed = { ...bar, key: 'chart' } as ChartBlock
    expect(model(view([keyed], { schema: 99 })).outdated).toBe(false)
    dropWidgetModel('chart')
  })
})
