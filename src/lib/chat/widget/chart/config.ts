import type { ChartData, ChartDataset, ChartOptions, ChartType, TooltipItem } from 'chart.js'
import type { ChartBlock } from '../types'

// chart.js is imported as types only: a client that does not draw charts must not bundle it.

export type ChartTheme = { series: string[], text: string, grid: string }

const CARTESIAN = ['bar', 'line']
const ROUND = ['pie', 'doughnut', 'polarArea']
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
  if (![...CARTESIAN, ...ROUND, 'radar'].includes(kind)) return false
  if (!Array.isArray(labels) || labels.length === 0) return false
  return series.every((s) => Array.isArray(s.values) && s.values.length === labels.length)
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
    if (ROUND.includes(kind)) {
      return { label, data, backgroundColor: data.map((_, slice) => color(slice)), borderColor: theme.grid, borderWidth: 1 }
    }
    if (kind === 'radar') return { label, data, borderColor: color(i), backgroundColor: translucent(color(i)), fill: true }

    const type = mixed ? (series.kind ?? kind) : kind
    // A lower `order` is drawn on top: the line goes over the bars.
    const layer = mixed ? { type, order: type === 'line' ? 0 : 1 } : {}
    if (type === 'bar') return { ...layer, label, data, backgroundColor: color(i) } as ChartDataset
    const fill = block.area === true
    return { ...layer, label, data, borderColor: color(i), backgroundColor: fill ? translucent(color(i)) : color(i), fill } as ChartDataset
  })
}

function scales(block: ChartBlock, theme: ChartTheme, withUnit: (value: number) => string): ChartOptions['scales'] {
  const { kind } = block
  // chart.js gives polarArea a radial axis by default.
  if (kind === 'polarArea') return { r: { display: false } }
  if (ROUND.includes(kind)) return undefined

  const grid = { color: theme.grid }
  const callback = (value: string | number) => withUnit(Number(value))
  if (kind === 'radar') {
    return {
      r: {
        beginAtZero: true,
        grid,
        angleLines: grid,
        pointLabels: { color: theme.text },
        ticks: { color: theme.text, backdropColor: 'transparent', callback },
      },
    }
  }

  const axis = { grid, border: grid, ticks: { color: theme.text } }
  if (POINTS.includes(kind)) return { x: axis, y: { ...axis, ticks: { ...axis.ticks, callback } } }

  const stacked = block.stacked === true
  const category = { ...axis, stacked }
  const beginAtZero = block.series.some((s) => (s.kind ?? kind) === 'bar')
  const value = { ...category, beginAtZero, ticks: { ...axis.ticks, callback } }
  return isHorizontal(block) ? { x: value, y: category } : { x: category, y: value }
}

const isHorizontal = (block: ChartBlock) => block.kind === 'bar' && block.horizontal === true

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

  const label = ({ dataset, raw }: TooltipItem<ChartType>) => {
    if (!POINTS.includes(kind)) return `${dataset.label}: ${withUnit(raw as number)}`
    const { x, y, r } = raw as { x: number, y: number, r?: number }
    const size = r === undefined ? '' : `, ${number.format(r)}`
    return `${dataset.label}: (${number.format(x)}, ${withUnit(y)}${size})`
  }

  const options: ChartOptions = {
    // For the numbers chart.js formats itself: the X axis of scatter and bubble.
    locale,
    plugins: {
      legend: { display: ROUND.includes(kind) || block.series.length > 1, labels: { color: theme.text } },
      tooltip: { callbacks: { label } },
    },
    scales: scales(block, theme, withUnit),
  }
  if (CARTESIAN.includes(kind)) {
    const axis = isHorizontal(block) ? 'y' : 'x'
    options.indexAxis = axis
    // A tap anywhere over a label opens its tooltip: thirty bars on a phone are too narrow to hit.
    options.interaction = { mode: 'index', axis, intersect: false }
  }

  return {
    type: kind,
    data: { labels: POINTS.includes(kind) ? [] : [...(block.labels ?? [])], datasets: datasets(block, theme) },
    options,
  }
}
