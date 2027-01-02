import { describe, expect, it } from 'vitest'
import { formatBytes, formatDate, formatMoney, formatValue } from './format'
import { widgetFixtures } from './fixtures'
import { showMore, widgetStrings } from './strings'

describe('widget format', () => {
  it('formatMoney: 54100 USD в en → "$541.00"; 1250000 KZT в ru содержит "12 500" и "₸"; JPY без дробной части', () => {
    expect(formatMoney({ value: 54100, currency: 'USD' }, 'en')).toBe('$541.00')
    const kzt = formatMoney({ value: 1250000, currency: 'KZT' }, 'ru').replace(/[\u00a0\u202f]/g, ' ')
    expect(kzt).toContain('12 500')
    expect(kzt).toContain('₸')
    expect(formatMoney({ value: 500, currency: 'JPY' }, 'en')).toBe('¥500')
  })

  it('formatDate: "2026-12-10" в любом поясе устройства даёт 10-е число и не печатает время', () => {
    const out = formatDate('2026-12-10', { locale: 'en', tz: 'Pacific/Kiritimati' })
    expect(out).toContain('10')
    expect(out).not.toMatch(/\d:\d\d/)
  })

  it('formatDate: метка с временем и tz "Asia/Almaty" печатает время этого пояса', () => {
    const out = formatDate('2026-12-10T10:00:00Z', { locale: 'en', tz: 'Asia/Almaty' })
    expect(out).toMatch(/3:00\s?PM/)
  })

  it('formatValue: строка возвращается как есть; money и date идут через свои форматтеры', () => {
    expect(formatValue('Hello', 'en')).toBe('Hello')
    expect(formatValue({ money: { value: 100, currency: 'USD' } }, 'en')).toBe('$1.00')
    expect(formatValue({ date: '2026-12-10' }, 'en')).toBe(formatDate('2026-12-10', { locale: 'en' }))
  })

  it('formatMoney с неизвестной валютой не бросает: число и код валюты', () => {
    const out = formatMoney({ value: 12345, currency: 'XX' }, 'en')
    expect(out).toContain('123.45')
    expect(out).toContain('XX')
  })

  it('formatBytes: килобайты и мегабайты', () => {
    expect(formatBytes(512, 'en')).toContain('512')
    expect(formatBytes(2048, 'en')).toContain('2')
    expect(formatBytes(5 * 1024 * 1024, 'en')).toMatch(/5/)
  })

  it('widgetStrings: английские значения по умолчанию, showMore подставляет число', () => {
    const strings = widgetStrings()
    expect(strings.update_app).toBe('Update the app to see this message')
    expect(strings.from_agent).toBe('From the assistant')
    expect(showMore(strings, 3)).toBe('Show 3 more')
  })

  it('каждый пример fixtures имеет schema, state, version и alt у каждого блока, включая вложенные', () => {
    const walk = (blocks: any[]) => {
      for (const block of blocks) {
        expect(typeof block.alt, `alt у ${block.type}`).toBe('string')
        if (block.blocks) walk(block.blocks)
        for (const option of block.options ?? []) if (option.blocks) walk(option.blocks)
      }
    }
    const names = Object.keys(widgetFixtures)
    for (const key of ['text', 'rows', 'table', 'steps', 'metrics', 'files', 'code', 'person', 'media', 'choice_chips',
      'choice_list', 'choice_carousel', 'fields', 'fields_more', 'upload', 'section', 'state_active', 'state_processing', 'state_done',
      'state_failed', 'state_expired', 'state_cancelled', 'line', 'provenance_system', 'provenance_agent',
      'provenance_user', 'field_errors', 'unknown_block', 'future_schema', 'danger_confirm', 'action_options',
      'table_more', 'long_content', 'chart_bar', 'chart_line_area', 'chart_stacked', 'chart_pie', 'chart_radar',
      'chart_scatter']) expect(names).toContain(key)
    for (const view of Object.values(widgetFixtures)) {
      expect(typeof view.schema).toBe('number')
      expect(typeof view.state).toBe('string')
      expect(typeof view.version).toBe('number')
      walk(view.blocks)
    }
    expect(widgetFixtures.future_schema.schema).toBe(3)
    expect(widgetFixtures.state_expired.actions).toEqual([])
    expect(widgetFixtures.state_cancelled.actions).toEqual([])
  })

  it('в примерах есть график каждого вида', () => {
    const kinds = Object.values(widgetFixtures).flatMap((view) => view.blocks.flatMap((b: any) => b.type === 'chart' ? [b.kind] : []))
    expect([...new Set(kinds)].sort()).toEqual(['bar', 'bubble', 'doughnut', 'line', 'pie', 'polarArea', 'radar', 'scatter'])
  })

  it('примеры укладываются в лимит сервера: в блоке fields не больше 5 полей', () => {
    const walk = (name: string, blocks: any[]) => {
      for (const block of blocks) {
        if (block.type === 'fields') expect(block.fields.length, `${name}.${block.key}`).toBeLessThanOrEqual(5)
        if (block.blocks) walk(name, block.blocks)
      }
    }
    for (const [name, view] of Object.entries(widgetFixtures)) walk(name, view.blocks)
  })
})
