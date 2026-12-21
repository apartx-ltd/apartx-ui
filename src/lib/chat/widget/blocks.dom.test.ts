// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import Harness from './blocks.harness.svelte'
import { widgetFixtures } from './fixtures'
import type { WidgetBlock, UnknownBlock } from './types'

let comp: any = null
let target: HTMLElement

function render(blocks: (WidgetBlock | UnknownBlock)[], props: Record<string, unknown> = {}) {
  target = document.createElement('div')
  document.body.appendChild(target)
  comp = mount(Harness, { target, props: { blocks, ...props } as any })
  flushSync()
}

const q = (id: string) => target.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
const qa = (id: string) => Array.from(target.querySelectorAll(`[data-testid="${id}"]`)) as HTMLElement[]
const fixtureBlocks = (name: string) => widgetFixtures[name].blocks as WidgetBlock[]

afterEach(() => {
  if (comp) unmount(comp)
  comp = null
  target?.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('widget blocks: display', () => {
  it('rows: amount is formatted by locale; the total row is marked data-total', () => {
    render(fixtureBlocks('rows'), { locale: 'en' })
    const root = q('widget-block-rows')!
    expect(root.textContent).toContain('$541.00')
    expect(root.textContent).toContain('First')
    const totals = root.querySelectorAll('[data-total]')
    expect(totals.length).toBe(1)
    expect(totals[0].textContent).toContain('Total')
    expect(root.querySelector('[role="separator"]')).not.toBeNull()
  })

  it('rows: a long label wraps; a value that does not fit beside it moves to its own line instead of splitting', () => {
    render(fixtureBlocks('long_content').filter((b) => b.type === 'rows'), { locale: 'en' })
    const row = q('widget-block-rows')!.querySelector('[data-total]') as HTMLElement
    const [label, value] = Array.from(row.children) as HTMLElement[]
    expect(row.classList).toContain('flex-wrap')
    expect(label.classList.contains('shrink-0')).toBe(false)
    expect(label.classList).toContain('flex-1')
    expect(label.classList).toContain('min-w-[40%]')
    expect(label.classList).toContain('break-words')
    expect(value.classList).toContain('ml-auto')
    expect(value.classList).toContain('max-w-full')
  })

  it('table: 8 rows, end-aligned column; more shows the count, click calls onOpen with actionId and does not bubble', () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ name: `Item ${i}`, qty: String(i) }))
    const onOpen = vi.fn()
    render([{
      type: 'table', alt: 'T', key: 'items',
      columns: [{ key: 'name', label: 'Name' }, { key: 'qty', label: 'Qty', align: 'end' }],
      rows, more: { count: 5, actionId: 'items_more' }
    }], { onOpen })
    const root = q('widget-block-table')!
    expect(root.getAttribute('data-key')).toBe('items')
    expect(root.querySelectorAll('tbody tr').length).toBe(8)
    expect(root.querySelector('tbody tr td:nth-child(2)')!.className).toContain('text-right')
    expect(root.querySelector('.overflow-x-auto')).not.toBeNull()
    const more = q('widget-table-more')!
    expect(more.textContent).toContain('Show 5 more')
    const bubbled = vi.fn()
    document.body.addEventListener('click', bubbled)
    more.click()
    expect(onOpen).toHaveBeenCalledWith('items_more')
    expect(bubbled).not.toHaveBeenCalled()
    document.body.removeEventListener('click', bubbled)
  })

  it('table: tableLimit raises the row cap (detail view) and the default stays 8', () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({ name: `Item ${i}` }))
    const table = { type: 'table' as const, alt: 'T', columns: [{ key: 'name', label: 'Name' }], rows }
    render([table])
    expect(q('widget-block-table')!.querySelectorAll('tbody tr').length).toBe(8)
    unmount(comp); target.remove()
    render([table], { tableLimit: Infinity })
    expect(q('widget-block-table')!.querySelectorAll('tbody tr').length).toBe(50)
  })

  it('table: no more button without more', () => {
    render(fixtureBlocks('table'))
    expect(q('widget-table-more')).toBeNull()
  })

  it('steps: five states give five distinct data-state; time is in block.tz', () => {
    render(fixtureBlocks('steps'))
    const items = target.querySelectorAll('[data-step]')
    expect(items.length).toBe(5)
    const states = Array.from(items).map((el) => el.getAttribute('data-state'))
    expect(new Set(states).size).toBe(5)
    // 2026-12-10T09:00Z is 14:00 in Asia/Almaty (UTC+5)
    expect(items[0].textContent).toContain('2:00')
    expect(items[0].textContent).toContain('PM')
    expect(target.querySelector('[role="progressbar"]')).not.toBeNull()
  })

  it('metrics: tiles and an svg with the aria-label from series', () => {
    const block = {
      type: 'metrics', alt: 'M',
      metrics: [1, 2, 3, 4].map((n) => ({ key: `k${n}`, label: `Metric ${n}`, value: String(n), delta: '+1' })),
      series: { values: [1, 3, 2], reference: [2, 2, 2], ariaLabel: 'Trend line' }
    } as WidgetBlock
    render([block])
    expect(qa('widget-metric').length).toBe(4)
    const svg = target.querySelector('svg[aria-label="Trend line"]')
    expect(svg).not.toBeNull()
    expect(svg!.querySelector('[stroke-dasharray]')).not.toBeNull()
  })

  it('files: name and size; download link only with url', () => {
    render(fixtureBlocks('files'))
    const root = q('widget-block-files')!
    expect(root.textContent).toContain('document-a.pdf')
    expect(root.textContent).toContain('239.3 KB')
    expect(root.textContent).toContain('3')
    const links = qa('widget-file-download') as HTMLAnchorElement[]
    expect(links.length).toBe(1)
    expect(links[0].getAttribute('href')).toBe('https://example.com/a.pdf')
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel')).toContain('noopener')
  })

  it('code: Copy writes the code to the clipboard and the label becomes Copied, then reverts', async () => {
    vi.useFakeTimers()
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(fixtureBlocks('code'))
    const btn = q('widget-code-copy')!
    expect(btn.textContent).toContain('Copy')
    btn.click()
    await vi.advanceTimersByTimeAsync(0)
    flushSync()
    expect(writeText).toHaveBeenCalledWith('482 193')
    expect(btn.textContent).toContain('Copied')
    await vi.advanceTimersByTimeAsync(2100)
    flushSync()
    expect(btn.textContent).toContain('Copy')
    expect(btn.textContent).not.toContain('Copied')
  })

  it('person without avatarUrl shows initials', () => {
    render(fixtureBlocks('person'))
    const root = q('widget-block-person')!
    expect(root.textContent).toContain('PA')
    expect(root.textContent).toContain('Person A')
    expect(root.textContent).toContain('Role A')
  })

  it('media: shows the caption and an open control', () => {
    render(fixtureBlocks('media'))
    expect(q('widget-block-media')!.textContent).toContain('Caption')
    expect(q('widget-media-open')).not.toBeNull()
  })

  it('text: tones render distinct markup', () => {
    render([
      { type: 'text', alt: 'a', text: 'Plain' },
      { type: 'text', alt: 'b', text: 'Concl', tone: 'conclusion' },
      { type: 'text', alt: 'c', text: 'Warn', tone: 'warning' }
    ])
    const blocks = qa('widget-block-text')
    expect(blocks.length).toBe(3)
    expect(blocks[2].getAttribute('data-tone')).not.toBeNull()
    expect(blocks[1].className).not.toBe(blocks[0].className)
  })

  it('an unknown block type renders its alt text', () => {
    render([{ type: 'hologram', alt: 'Alternative text of an unknown block', key: 'h' }])
    const alt = q('widget-block-alt')!
    expect(alt.textContent).toBe('Alternative text of an unknown block')
    expect(alt.getAttribute('data-key')).toBe('h')
  })
})

describe('widget blocks: safety and strings', () => {
  it('files: page count reads "Pages: N"; a javascript: url gets no download link; a safe one has rel noopener noreferrer', () => {
    render([{ type: 'files', alt: 'Files', files: [
      { fileId: 'a', name: 'a.pdf', sizeBytes: 1000, pages: 3, url: 'https://example.com/a.pdf' },
      { fileId: 'b', name: 'b.pdf', url: ' JaVaScript:alert(1)' },
      { fileId: 'c', name: 'c.pdf', url: 'javascript:alert(1)' }
    ] }])
    const root = q('widget-block-files')!
    expect(root.textContent).toContain('Pages: 3')
    const links = qa('widget-file-download')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('https://example.com/a.pdf')
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('text warning: drawn with a warning icon', () => {
    render([{ type: 'text', alt: 'w', text: 'Careful', tone: 'warning' }])
    expect(q('widget-block-text')!.querySelector('svg')).not.toBeNull()
  })

  it('rows and table: a null value renders empty instead of throwing', () => {
    render([
      { type: 'rows', alt: 'r', rows: [{ label: 'Empty', value: null as any }] },
      { type: 'table', alt: 't', columns: [{ key: 'a', label: 'A' }], rows: [{ a: null as any }] }
    ])
    expect(q('widget-block-rows')!.textContent).toContain('Empty')
    expect(q('widget-block-table')).not.toBeNull()
  })

  it('code: unmounted while copying — no "Copied" timer is left behind', async () => {
    let release!: () => void
    vi.stubGlobal('navigator', { clipboard: { writeText: () => new Promise<void>((r) => { release = r }) } })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    render([{ type: 'code', alt: 'c', code: '123' }])
    q('widget-code-copy')!.click()
    unmount(comp); comp = null
    release()
    for (let i = 0; i < 5; i++) await Promise.resolve()
    expect(vi.getTimerCount()).toBe(0)
  })
})
