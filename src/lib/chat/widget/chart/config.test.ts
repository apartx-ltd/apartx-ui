import { Chart, registerables } from 'chart.js'
import { describe, expect, it } from 'vitest'
import { chartHeight } from '../helpers'
import { chartConfig, type ChartTheme } from './config'
import type { ChartBlock } from '../types'

Chart.register(...registerables)

const theme: ChartTheme = { series: ['#112233', 'rgb(40, 50, 60)', 'rgb(70 80 90)'], text: '#444444', grid: '#dddddd', surface: '#fafafa' }
const labels = ['Jan', 'Feb']
const revenue = { label: 'Revenue', values: [120000, 90000] }
const costs = { label: 'Costs', values: [40000, 30000] }

const block = (over: Partial<ChartBlock>): ChartBlock => ({ type: 'chart', alt: 'Chart', kind: 'bar', labels, series: [revenue], ...over })

// Options of chart.js are a deep union per chart kind: the tests read them as plain data.
const build = (over: Partial<ChartBlock>, locale = 'en') => chartConfig(block(over), theme, locale) as any
const tooltip = (config: any, datasetIndex = 0, dataIndex = 0) => {
  const dataset = config.data.datasets[datasetIndex]
  return config.options.plugins.tooltip.callbacks.label({ dataset, raw: dataset.data[dataIndex] })
}

describe('chartConfig: bar and line', () => {
  it('bar: a dataset per series, labels from the block, the value axis starts at zero', () => {
    const config = build({ series: [revenue, costs] })
    expect(config.type).toBe('bar')
    expect(config.data.labels).toEqual(labels)
    expect(config.data.datasets).toHaveLength(2)
    expect(config.data.datasets[0]).toMatchObject({ label: 'Revenue', data: [120000, 90000], backgroundColor: '#112233' })
    expect(config.data.datasets[1].backgroundColor).toBe('rgb(40, 50, 60)')
    expect(config.options.scales.y.beginAtZero).toBe(true)
    expect(config.options.indexAxis).toBe('x')
  })

  it('stacked: both axes of bar and line', () => {
    for (const kind of ['bar', 'line'] as const) {
      const { scales } = build({ kind, stacked: true, series: [revenue, costs] }).options
      expect([scales.x.stacked, scales.y.stacked]).toEqual([true, true])
    }
    expect(build({}).options.scales.y.stacked).toBe(false)
  })

  it('horizontal: the value axis is x, with zero and the unit on it', () => {
    const { options } = build({ horizontal: true, unit: 'KZT' })
    expect(options.indexAxis).toBe('y')
    expect(options.interaction.axis).toBe('y')
    expect(options.scales.x.beginAtZero).toBe(true)
    expect(options.scales.x.ticks.callback(1000)).toBe('1,000 KZT')
    expect(options.scales.y.beginAtZero).toBeUndefined()
    expect(options.scales.y.ticks.callback).toBeUndefined()
  })

  // The real chart.js layout on a canvas that draws nothing; a character is counted as 6 px wide.
  it('horizontal: every name is drawn, whatever their number and the number of series', () => {
    const canvas: any = { width: 300, height: 0, style: {} }
    const context = new Proxy({ canvas } as any, {
      get: (own, key) => own[key] ?? (key === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : () => undefined),
    })
    canvas.getContext = () => context
    for (const count of [2, 8, 9, 12, 31]) {
      for (const sets of [1, 2, 3]) {
        const names = Array.from({ length: count }, (_, i) => `A long item name ${i + 1}`)
        const over = { horizontal: true, labels: names, series: Array.from({ length: sets }, (_, s) => ({ label: `S${s}`, values: names.map((_, i) => i + 1) })) }
        canvas.height = chartHeight(block(over))
        const config = build(over)
        const chart = new Chart(canvas, { ...config, options: { ...config.options, responsive: false } })
        expect(chart.scales.y.ticks.map((tick) => tick.label)).toEqual(names)
        const bar = chart.getDatasetMeta(0).data[0] as any
        expect(bar.height).toBeGreaterThanOrEqual(5)
        chart.destroy()
      }
    }
  })

  it('mixed: series.kind sets the dataset type and the line is drawn above the bars', () => {
    const { datasets } = build({ series: [revenue, { ...costs, kind: 'line' }] }).data
    expect(datasets[0].type).toBe('bar')
    expect(datasets[1].type).toBe('line')
    // chart.js draws a lower `order` later, that is on top.
    expect(datasets[1].order).toBeLessThan(datasets[0].order)
    expect(datasets[1].borderColor).toBe('rgb(40, 50, 60)')
  })

  it('line: no fill by default, area fills with a translucent series color', () => {
    const plain = build({ kind: 'line' })
    expect(plain.type).toBe('line')
    expect(plain.data.datasets[0].fill).toBe(false)
    expect(plain.options.scales.y.beginAtZero).toBe(false)

    const { datasets } = build({ kind: 'line', area: true, series: [revenue, costs, { label: 'Net', values: [1, 2] }] }).data
    expect(datasets.map((d: any) => d.fill)).toEqual([true, true, true])
    expect(datasets.map((d: any) => d.backgroundColor)).toEqual(['#11223333', 'rgba(40, 50, 60, 0.2)', 'rgb(70 80 90 / 0.2)'])
  })

  it('sharp turns are round: a mitred corner sticks out past its point and reads as a higher value', () => {
    const corners = (over: Partial<ChartBlock>) => build(over).data.datasets.map((d: any) => d.borderJoinStyle)
    expect(corners({ kind: 'line', series: [revenue, costs] })).toEqual(['round', 'round'])
    expect(corners({ series: [revenue, { ...costs, kind: 'line' }] })).toEqual([undefined, 'round'])
    expect(corners({ kind: 'radar', labels: ['a', 'b', 'c'], series: [{ label: 'A', values: [1, 9, 1] }] })).toEqual(['round'])
  })

  it('stacked area: each band fills down to the line below it, not to zero', () => {
    const three = [revenue, costs, { label: 'Net', values: [1, 2] }]
    const fills = (over: Partial<ChartBlock>) => build({ kind: 'line', area: true, stacked: true, ...over }).data.datasets.map((d: any) => d.fill)
    expect(fills({ series: three })).toEqual([true, '-1', '-1'])
    // Lines stack only with lines: the bars between them are skipped.
    expect(fills({ series: [revenue, { ...costs, kind: 'bar' }, three[2]] })).toEqual([true, undefined, '-2'])
  })

  it('area: the value axis starts at zero; a line over bars is never filled', () => {
    expect(build({ kind: 'line', area: true }).options.scales.y.beginAtZero).toBe(true)
    const { datasets } = build({ area: true, series: [revenue, { ...costs, kind: 'line' }] }).data
    expect(datasets[1].fill).toBe(false)
    expect(datasets[1].backgroundColor).toBe('rgb(40, 50, 60)')
  })

  it('ticks: large values are compact, the whole axis in one format; the tooltip keeps the full number', () => {
    const ticks = [{ value: 0 }, { value: 50000 }, { value: 100000 }, { value: 125500 }]
    const text = (locale: string, values = ticks) => {
      const { callback } = build({ unit: 'KZT' }, locale).options.scales.y.ticks
      return values.map(({ value }, i) => callback(value, i, values))
    }
    expect(text('en')).toEqual(['0 KZT', '50K KZT', '100K KZT', '125.5K KZT'])
    expect(text('ru')[1].replace(/\s/g, ' ')).toBe('50 тыс. KZT')
    expect(text('en', [{ value: 0 }, { value: 2500 }])).toEqual(['0 KZT', '2,500 KZT'])
    // A narrow range: no tick is rounded, so no two are alike.
    const range = (from: number, step: number) => Array.from({ length: 5 }, (_, i) => ({ value: from + i * step }))
    expect(text('en', range(1_240_000, 5000))).toEqual(['1.24M KZT', '1.245M KZT', '1.25M KZT', '1.255M KZT', '1.26M KZT'])
    expect(text('en', range(1_240_000, 10))[1]).toBe('1,240,010 KZT')
  })
})

describe('chartConfig: round, radar and points', () => {
  it('pie, doughnut, polarArea: a color per slice cycling through the theme, no axes', () => {
    for (const kind of ['pie', 'doughnut', 'polarArea'] as const) {
      const config = build({ kind, labels: ['a', 'b', 'c', 'd'], series: [{ label: 'Share', values: [1, 2, 3, 4] }] })
      expect(config.type).toBe(kind)
      expect(config.data.datasets[0].backgroundColor).toEqual([...theme.series, theme.series[0]])
      // A gap of the surface color: neighbours stay apart even for a color-blind reader.
      expect(config.data.datasets[0].borderColor).toBe(theme.surface)
      // Beside the chart: twelve names above or below it would leave no room for the slices.
      expect(config.options.plugins.legend.position).toBe('right')
      expect(config.options.scales?.x).toBeUndefined()
      expect(config.options.scales?.y).toBeUndefined()
    }
    // Without this chart.js draws its default radial axis, in colors that ignore the theme.
    expect(build({ kind: 'polarArea' }).options.scales.r.display).toBe(false)
  })

  it('radar: a radial axis in theme colors', () => {
    const config = build({ kind: 'radar', labels: ['a', 'b', 'c'], series: [{ label: 'A', values: [1, 2, 3] }], unit: '%' })
    expect(config.type).toBe('radar')
    expect(config.options.scales.r).toMatchObject({
      beginAtZero: true, grid: { color: theme.grid }, angleLines: { color: theme.grid },
      pointLabels: { color: theme.text }, ticks: { color: theme.text },
    })
    expect(config.options.scales.r.ticks.callback(5)).toBe('5 %')
  })

  it('scatter and bubble: data is the points of the series', () => {
    const points = [{ x: 1, y: 2 }, { x: 3, y: 4 }]
    const sized = [{ x: 1, y: 2, r: 5 }]
    const scatter = build({ kind: 'scatter', labels: undefined, series: [{ label: 'P', points }] })
    const bubble = build({ kind: 'bubble', labels: undefined, series: [{ label: 'P', points: sized }] })
    expect(scatter.type).toBe('scatter')
    expect(scatter.options.locale).toBe('en')
    expect(scatter.data.datasets[0].data).toEqual(points)
    expect(bubble.type).toBe('bubble')
    expect(bubble.data.datasets[0].data).toEqual(sized)
  })

  it('data is copied: chart.js patches the arrays it is given', () => {
    const points = [{ x: 1, y: 2 }]
    expect(build({}).data.datasets[0].data).not.toBe(revenue.values)
    expect(build({}).data.labels).not.toBe(labels)
    const { data } = build({ kind: 'scatter', series: [{ label: 'P', points }] }).data.datasets[0]
    expect(data).not.toBe(points)
    expect(data[0]).not.toBe(points[0])
  })
})

describe('chartConfig: legend, tooltip, theme', () => {
  it('legend: hidden for one series, shown for two and for round charts', () => {
    const shown = (over: Partial<ChartBlock>) => build(over).options.plugins.legend.display
    expect(shown({})).toBe(false)
    expect(shown({ kind: 'line' })).toBe(false)
    expect(shown({ series: [revenue, costs] })).toBe(true)
    expect(shown({ kind: 'line', series: [revenue, costs] })).toBe(true)
    for (const kind of ['pie', 'doughnut', 'polarArea'] as const) expect(shown({ kind })).toBe(true)
  })

  it('tooltip: series name, number by locale, unit', () => {
    expect(tooltip(build({ unit: 'KZT' }))).toBe('Revenue: 120,000 KZT')
    expect(tooltip(build({}))).toBe('Revenue: 120,000')
    expect(tooltip(build({ unit: 'KZT' }, 'de'))).toBe('Revenue: 120.000 KZT')
    expect(tooltip(build({ kind: 'pie', unit: 'KZT' }))).toBe('Revenue: 120,000 KZT')
  })

  it('a long label is shortened on the chart and whole in the tooltip', () => {
    const long = 'Apartment on Abay 12'
    const over = { labels: [long, 'Feb'] }
    const shown = (config: any) => config.data.labels[0]
    expect(shown(build(over))).toBe('Apartment o…')
    expect(shown(build({ ...over, kind: 'pie' }))).toBe('Apartment on Ab…')
    // Horizontal bars have a column for the names.
    expect(shown(build({ ...over, horizontal: true }))).toBe(long)
    const { title } = build(over).options.plugins.tooltip.callbacks
    expect([title([{ dataIndex: 0 }]), title([{ dataIndex: 1 }]), title([])]).toEqual([long, 'Feb', ''])
    expect(build({ kind: 'scatter', series: [{ label: 'P', points: [{ x: 1, y: 2 }] }] }).options.plugins.tooltip.callbacks.title([{ dataIndex: 0 }])).toBe('')
  })

  it('labels that differ only at the end stay different when shortened', () => {
    const shown = (names: string[], over: Partial<ChartBlock> = {}) =>
      build({ labels: names, series: [{ label: 'A', values: names.map(() => 1) }], ...over }).data.labels
    const flats = ['Абая 12, кв. 45', 'Абая 12, кв. 46', 'Абая 12, кв. 47']
    expect(shown(flats)).toEqual(['Абая…кв. 45', 'Абая…кв. 46', 'Абая…кв. 47'])
    const homes = ['Apartment on Abay 12', 'Apartment on Abay 14']
    expect(shown(homes)).toEqual(['Apart…bay 12', 'Apart…bay 14'])
    expect(shown(homes, { kind: 'pie' })).toEqual(['Apartme…Abay 12', 'Apartme…Abay 14'])
    // Different only in the middle: neither cut keeps it, so they stay whole.
    const middle = ['Abay street 1 apt 45', 'Abay street 2 apt 45']
    expect(shown(middle)).toEqual(middle)
  })

  it('slanted names up to a dozen, a longer row is straight', () => {
    const ticks = (count: number) => {
      const names = Array.from({ length: count }, (_, i) => `${i + 1} September 2026`)
      return build({ labels: names, series: [{ label: 'A', values: names.map(() => 1) }] }).options.scales.x.ticks
    }
    expect(ticks(12).maxRotation).toBeUndefined()
    expect(ticks(13).maxRotation).toBe(0)
  })

  it('tooltip of a point: both coordinates, the unit belongs to y', () => {
    const series = (r?: number) => [{ label: 'P', points: [{ x: 1000, y: 2000, r }] }]
    expect(tooltip(build({ kind: 'scatter', unit: 'KZT', series: series() }))).toBe('P: (1,000, 2,000 KZT)')
    expect(tooltip(build({ kind: 'bubble', unit: 'KZT', series: series(5) }))).toBe('P: (1,000, 2,000 KZT, 5)')
  })

  it('text and grid colors come from the theme', () => {
    const { scales, plugins } = build({}).options
    for (const axis of [scales.x, scales.y]) {
      expect(axis.ticks.color).toBe(theme.text)
      expect(axis.grid.color).toBe(theme.grid)
      expect(axis.border.color).toBe(theme.grid)
    }
    expect(plugins.legend.labels.color).toBe(theme.text)
  })
})

describe('chartConfig: a block that cannot be drawn', () => {
  it.each<[string, Partial<ChartBlock>]>([
    ['values shorter than labels', { series: [{ label: 'A', values: [1] }] }],
    ['values longer than labels', { series: [{ label: 'A', values: [1, 2, 3] }] }],
    ['the second series does not fit', { series: [revenue, { label: 'B', values: [1] }] }],
    ['no series', { series: [] }],
    ['no labels', { labels: undefined }],
    ['empty labels', { labels: [], series: [{ label: 'A', values: [] }] }],
    ['a null series', { series: [revenue, null] as unknown as ChartBlock['series'] }],
    ['a null label', { labels: ['Jan', null] as unknown as string[] }],
    ['a null value', { series: [{ label: 'A', values: [1, null] as unknown as number[] }] }],
    ['a null point', { kind: 'scatter', series: [{ label: 'A', points: [null] as unknown as { x: number, y: number }[] }] }],
    ['a series without a name', { series: [{ values: [1, 2] }] as unknown as ChartBlock['series'] }],
    ['no values', { series: [{ label: 'A' }] }],
    ['no points', { kind: 'scatter', series: [{ label: 'A' }] }],
    ['empty points', { kind: 'bubble', series: [{ label: 'A', points: [] }] }],
    ['a kind this kit does not know', { kind: 'sankey' as ChartBlock['kind'] }],
    ['series missing', { series: undefined as unknown as ChartBlock['series'] }],
  ])('%s → null', (_name, over) => {
    expect(build(over)).toBeNull()
  })
})
