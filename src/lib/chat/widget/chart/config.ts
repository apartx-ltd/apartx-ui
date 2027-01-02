import type { ChartData, ChartDataset, ChartOptions, ChartType, TooltipItem } from 'chart.js'
import { ROUND_CHARTS, chartHasLegend } from '../helpers'
import type { ChartBlock } from '../types'

// chart.js is imported as types only: a client that does not draw charts must not bundle it.

/** `series` colors the series and the slices in this order: `#rrggbb` or `rgb(…)` only, see `translucent`. */
export type ChartTheme = { series: string[], text: string, grid: string, surface: string }

const CARTESIAN = ['bar', 'line']
const POINTS = ['scatter', 'bubble']

/** A 20% version of a `#rrggbb`, `rgb(r, g, b)` or `rgb(r g b)` color; any other notation is returned as is. */
function translucent(color: string): string {
  if (/^#[\da-f]{6}$/i.test(color)) return `${color}33`
  const channels = /^rgb\(([^/]+)\)$/.exec(color)?.[1]
  if (!channels) return color
  return channels.includes(',') ? `rgba(${channels}, 0.2)` : `rgb(${channels} / 0.2)`
}

function drawable(block: ChartBlock): boolean {
  const { kind, labels, series } = block
  if (!Array.isArray(series) || series.length === 0) return false
  if (POINTS.includes(kind)) return series.every((s) => Array.isArray(s.points) && s.points.length > 0)
  if (![...CARTESIAN, ...ROUND_CHARTS, 'radar'].includes(kind)) return false
  if (!Array.isArray(labels) || labels.length === 0) return false
  return series.every((s) => Array.isArray(s.values) && s.values.length === labels.length)
}

/** `area` belongs to a line chart; a line drawn over bars stays a line. */
const isArea = (block: ChartBlock) => block.kind === 'line' && block.area === true

/** chart.js `fill` of line series `i`: down to the axis, and in a stack down to the line below (a relative index). */
function lineFill(block: ChartBlock, i: number): boolean | string {
  if (!isArea(block)) return false
  const below = block.series.slice(0, i).map((s) => s.kind ?? block.kind).lastIndexOf('line')
  return block.stacked === true && below >= 0 ? `-${i - below}` : true
}

function datasets(block: ChartBlock, theme: ChartTheme): ChartDataset[] {
  const { kind } = block
  const color = (i: number) => theme.series[i % theme.series.length]
  const mixed = CARTESIAN.includes(kind) && block.series.some((s) => s.kind && s.kind !== kind)

  return block.series.map((series, i) => {
    const { label } = series
    // Arrays are copied: chart.js patches the ones it is given, and the block may be a reactive proxy.
    if (POINTS.includes(kind)) {
      const data = (series.points ?? []).map((point) => ({ ...point }))
      return { label, data, borderColor: color(i), backgroundColor: kind === 'bubble' ? translucent(color(i)) : color(i) }
    }
    const data = [...(series.values ?? [])]
    if (ROUND_CHARTS.includes(kind)) {
      return { label, data, backgroundColor: data.map((_, slice) => color(slice)), borderColor: theme.surface, borderWidth: 2 }
    }
    if (kind === 'radar') return { label, data, borderColor: color(i), backgroundColor: translucent(color(i)), fill: true }

    const type = mixed ? (series.kind ?? kind) : kind
    // A lower `order` is drawn on top: the line goes over the bars.
    const layer = mixed ? { type, order: type === 'line' ? 0 : 1 } : {}
    if (type === 'bar') return { ...layer, label, data, backgroundColor: color(i) } as ChartDataset
    const fill = lineFill(block, i)
    return { ...layer, label, data, borderColor: color(i), backgroundColor: fill ? translucent(color(i)) : color(i), fill } as ChartDataset
  })
}

const isHorizontal = (block: ChartBlock) => block.kind === 'bar' && block.horizontal === true

/** Labels as drawn: slanted under the bars or beside a pie a long one takes the chart's own room. The tooltip has it whole. */
function shownLabels(block: ChartBlock): string[] {
  if (POINTS.includes(block.kind)) return []
  const labels = [...(block.labels ?? [])]
  if (isHorizontal(block)) return labels
  const limit = ROUND_CHARTS.includes(block.kind) ? 16 : 12
  return labels.map((text) => (text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text))
}

/** Axis labels of values. From 10,000 up the whole axis is compact ("120K KZT"): full numbers would take half a phone card. */
function valueTicks(locale: string, unit: string | undefined) {
  const full = new Intl.NumberFormat(locale)
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 })
  return (value: string | number, _index?: number, ticks: { value: number }[] = []) => {
    const number = ticks.some((tick) => Math.abs(tick.value) >= 10_000) ? compact : full
    return unit ? `${number.format(Number(value))} ${unit}` : number.format(Number(value))
  }
}

function scales(block: ChartBlock, theme: ChartTheme, locale: string): ChartOptions['scales'] {
  const { kind } = block
  // chart.js gives polarArea a radial axis by default.
  if (kind === 'polarArea') return { r: { display: false } }
  if (ROUND_CHARTS.includes(kind)) return undefined

  const grid = { color: theme.grid }
  const ticks = { color: theme.text, font: { size: 11 } }
  const valueAxisTicks = { ...ticks, callback: valueTicks(locale, block.unit), maxTicksLimit: 6 }
  if (kind === 'radar') {
    return {
      r: {
        beginAtZero: true,
        grid,
        angleLines: grid,
        pointLabels: { color: theme.text },
        ticks: { ...valueAxisTicks, backdropColor: 'transparent' },
      },
    }
  }

  const axis = { grid, border: grid, ticks }
  if (POINTS.includes(kind)) return { x: axis, y: { ...axis, ticks: valueAxisTicks } }

  const stacked = block.stacked === true
  const category = { ...axis, stacked }
  const beginAtZero = isArea(block) || block.series.some((s) => (s.kind ?? kind) === 'bar')
  const value = { ...category, beginAtZero, ticks: valueAxisTicks }
  // Under the bars the value labels share one line: slanted they would take the height of the bars.
  if (isHorizontal(block)) return { x: { ...value, ticks: { ...valueAxisTicks, maxRotation: 0, maxTicksLimit: 5 } }, y: category }
  return { x: category, y: value }
}

/** The chart.js configuration of a `chart` block; null when the block cannot be drawn — the caller shows its `alt`. */
export function chartConfig(
  block: ChartBlock,
  theme: ChartTheme,
  locale: string,
): { type: ChartType, data: ChartData, options: ChartOptions } | null {
  if (!drawable(block)) return null

  const { kind, unit } = block
  const number = new Intl.NumberFormat(locale)
  const withUnit = (value: number) => (unit ? `${number.format(value)} ${unit}` : number.format(value))

  const title = (items: TooltipItem<ChartType>[]) =>
    (items.length > 0 && !POINTS.includes(kind) && block.labels?.[items[0].dataIndex]) || ''
  const label = ({ dataset, raw }: TooltipItem<ChartType>) => {
    if (!POINTS.includes(kind)) return `${dataset.label}: ${withUnit(raw as number)}`
    const { x, y, r } = raw as { x: number, y: number, r?: number }
    const size = r === undefined ? '' : `, ${number.format(r)}`
    return `${dataset.label}: (${number.format(x)}, ${withUnit(y)}${size})`
  }

  const options: ChartOptions = {
    // For the numbers chart.js formats itself: the X axis of scatter and bubble.
    locale,
    // The feed remounts a card on every scroll back to it: an intro would replay each time.
    animation: false,
    plugins: {
      legend: {
        display: chartHasLegend(block),
        // Twelve slice names fit only in a column beside the chart; a few series fit in a line under it.
        position: ROUND_CHARTS.includes(kind) ? 'right' : 'bottom',
        labels: { color: theme.text, font: { size: 11 }, boxWidth: 10, boxHeight: 10, padding: 8 },
      },
      tooltip: { callbacks: { title, label } },
    },
    scales: scales(block, theme, locale),
  }
  if (CARTESIAN.includes(kind)) {
    const axis = isHorizontal(block) ? 'y' : 'x'
    options.indexAxis = axis
    // A tap anywhere over a label opens its tooltip: thirty bars on a phone are too narrow to hit.
    options.interaction = { mode: 'index', axis, intersect: false }
  }

  return {
    type: kind,
    data: { labels: shownLabels(block), datasets: datasets(block, theme) },
    options,
  }
}
