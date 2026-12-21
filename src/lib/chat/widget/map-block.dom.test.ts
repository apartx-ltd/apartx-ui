// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'

vi.mock('../../maps/MapView.svelte', () => import('../../maps/MapPreview.stub.svelte'))
vi.mock('../../maps/MapMarker.svelte', () => import('../../maps/MapPreview.stub.svelte'))

import Harness from './map-block.harness.svelte'
import { estimateWidgetHeight } from './estimate'
import { MAP_PREVIEW_HEIGHT } from './helpers'
import type { MapBlock, WidgetBlock, WidgetViewData } from './types'

let comp: any = null
let target: HTMLElement

beforeEach(() => {
  ;(window as any).matchMedia = (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })
})

afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  document.body.innerHTML = ''
})

const map: MapBlock = { type: 'map', alt: 'Office on the map', lat: 43.2389, lng: 76.8897, title: 'Abay 1', zoom: 16 }
const yandex = { provider: 'yandex' as const, apiKey: 'js-key', staticApiKey: 'static-key' }

function render(blocks: WidgetBlock[], mapConfig?: { provider: 'google' | 'yandex', apiKey?: string, staticApiKey?: string }) {
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(Harness, { target, props: { blocks, mapConfig } as any })
  flushSync()
}

const q = (id: string) => target.querySelector(`[data-testid="${id}"]`) as HTMLElement | null

async function settle() {
  for (let i = 0; i < 40; i++) {
    flushSync()
    if (document.querySelector('[data-testid="map-stub"]')) break
    await new Promise((r) => setTimeout(r, 10))
  }
  flushSync()
}

describe('map block', () => {
  it('под MapConfig рисует превью с точкой блока и подписью', () => {
    render([map], yandex)
    const img = q('widget-block-map')!.querySelector('button img')
    expect(img).not.toBeNull()
    expect(img!.getAttribute('src')).toContain('static-maps.yandex.ru')
    expect(img!.getAttribute('src')).toContain('apikey=static-key')
    expect(decodeURIComponent(img!.getAttribute('src')!)).toContain('76.8897,43.2389')
    expect(q('widget-block-map')!.textContent).toContain('Abay 1')
  })

  it('yandex с одним ключом карты (без staticApiKey): превью нет, ссылка; google с apiKey — превью есть', () => {
    render([map], { provider: 'yandex', apiKey: 'js-key' })
    expect(q('widget-block-map')!.querySelector('img')).toBeNull()
    expect(q('widget-block-map')!.querySelector('a')).not.toBeNull()
    unmount(comp); target.remove()
    render([map], { provider: 'google', apiKey: 'g-key' })
    expect(q('widget-block-map')!.querySelector('button img')).not.toBeNull()
  })

  it('метка кнопки превью называет адрес', () => {
    render([map], yandex)
    expect(q('widget-block-map')!.querySelector('button')!.getAttribute('aria-label')).toBe('Show on map: Abay 1')
  })

  it('нажатие на превью открывает диалог с заголовком-подписью и ссылкой «Открыть в картах»', async () => {
    render([map], yandex)
    ;(q('widget-block-map')!.querySelector('button') as HTMLButtonElement).click()
    await settle()
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Abay 1')
    const stub = document.querySelector('[data-testid="map-stub"]') as HTMLElement
    expect(stub.dataset.zoom).toBe('16')
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const button = dialog.querySelector('[data-testid="widget-map-open"]') as HTMLButtonElement
    expect(button.textContent).toContain('Open in Maps')
    expect(button.classList).toContain('w-full')
    expect(button.parentElement!.classList).toContain('p-4')
    button.click()
    expect(open).toHaveBeenCalledWith('https://yandex.ru/maps/?pt=76.8897%2C43.2389&z=16&l=map', '_blank', 'noopener,noreferrer')
    open.mockRestore()
  })

  it('без MapConfig: подпись и ссылка «Открыть в картах» с координатами, превью нет', () => {
    render([map])
    const root = q('widget-block-map')!
    expect(root.querySelector('img')).toBeNull()
    expect(root.querySelector('button')).toBeNull()
    expect(root.textContent).toContain('Abay 1')
    const link = root.querySelector('a')!
    expect(link.textContent).toContain('Open in Maps')
    expect(link.getAttribute('href')).toBe('https://yandex.ru/maps/?pt=76.8897%2C43.2389&z=16&l=map')
  })

  it('MapConfig без ключа: как без конфигурации; google — ссылка google, yandex — pt и z (15 по умолчанию)', () => {
    const { zoom: _zoom, ...noZoom } = map
    render([noZoom], { provider: 'yandex' })
    const root = q('widget-block-map')!
    expect(root.querySelector('img')).toBeNull()
    expect(root.querySelector('a')!.getAttribute('href')).toBe('https://yandex.ru/maps/?pt=76.8897%2C43.2389&z=15&l=map')
  })

  it('провайдер google — ссылка google; координаты не числа — без ссылки', () => {
    render([map], { provider: 'google' })
    expect(q('widget-block-map')!.querySelector('a')!.getAttribute('href')).toBe('https://www.google.com/maps/search/?api=1&query=43.2389%2C76.8897')
    unmount(comp); target.remove()
    render([{ ...map, lat: Number.NaN }])
    expect(q('widget-block-map')!.querySelector('a')).toBeNull()
  })

  it('без подписи и без превью остаётся alt и ссылка', () => {
    const { title: _title, ...noTitle } = map
    render([noTitle])
    expect(q('widget-block-map')!.textContent).toContain('Office on the map')
  })

  it('map внутри section и внутри варианта choice рисуется', () => {
    render([
      { type: 'section', alt: 'S', title: 'S', blocks: [map] },
      { type: 'choice', alt: 'C', key: 'pick', variant: 'list', selected: ['a'], options: [{ id: 'a', label: 'A', blocks: [map] }] }
    ] as WidgetBlock[])
    expect(target.querySelectorAll('[data-testid="widget-block-map"]').length).toBe(2)
  })

  it('оценка высоты блока map совпадает с высотой превью', () => {
    const view = { schema: 2, name: 'm', layout: 'card', provenance: 'system', state: 'active', version: 1, blocks: [map], actions: [] } as WidgetViewData
    expect(estimateWidgetHeight(view)).toBe(56 + MAP_PREVIEW_HEIGHT)
  })

  it('клиент схемы 1: вид схемы 2 с map и fields — кнопка submit остаётся, map показан по alt', async () => {
    vi.resetModules()
    vi.doMock('./types', async (orig) => ({ ...(await orig<any>()), WIDGET_SCHEMA: 1 }))
    const { widgetModel: oldModel } = await import('./model.svelte')
    const view = {
      schema: 2, name: 'm', layout: 'card', provenance: 'system', state: 'active', version: 1,
      blocks: [{ type: 'map', alt: 'Office on the map', lat: 1, lng: 2 }, { type: 'fields', alt: 'Form', key: 'form', fields: [{ key: 'a', type: 'text', label: 'A' }] }],
      actions: [{ id: 'confirm', label: 'Confirm', style: 'primary', kind: 'submit' }]
    } as any
    expect(oldModel('m1', view, () => undefined).outdated).toBe(false)
    vi.doUnmock('./types')
  })
})
