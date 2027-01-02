import type { ChartTheme } from './config'

type Rgb = [number, number, number]

/**
 * Text utility of a token and the token's share in the color, the rest being the surface. The first three color the
 * series, all twelve the slices. The theme's own accents (primary, secondary, tertiary) are too close to each other to
 * tell slices apart, so the semantic colors join them, in an order that keeps neighbours far apart in both themes
 * (theme.test.ts measures it). Utilities, not variables: Tailwind drops the variables no utility uses.
 */
const PALETTE: [string, number][] = [
  ['text-primary', 1],
  ['text-warning', 1],
  ['text-success', 1],
  ['text-info', 0.35],
  ['text-warning', 0.7],
  ['text-info', 0.7],
  ['text-error', 0.7],
  ['text-warning', 0.45],
  ['text-info', 1],
  ['text-success', 0.45],
  ['text-error', 1],
  ['text-secondary', 0.55],
]

/** Channels of a computed color. A host may keep its tokens in oklch and the like: the canvas turns any into rgb. */
function channels(color: string): Rgb {
  const plain = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color)
  if (plain) return [Number(plain[1]), Number(plain[2]), Number(plain[3])]
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d')
  if (!context) return [0, 0, 0]
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

/** The chart colors of the current theme, all as `rgb(r, g, b)`. `probe` is a hidden element of the block: its class is overwritten. */
export function readChartTheme(probe: HTMLElement): ChartTheme {
  const read = (utility: string): Rgb => {
    probe.className = utility
    return channels(getComputedStyle(probe).color)
  }
  const css = (rgb: Rgb) => `rgb(${rgb.join(', ')})`
  const surface = read('text-surface')
  const blend = (color: Rgb, share: number) => color.map((c, i) => Math.round(c * share + surface[i] * (1 - share))) as Rgb
  return {
    series: PALETTE.map(([utility, share]) => css(blend(read(utility), share))),
    text: css(read('text-on-surface-variant')),
    grid: css(read('text-outline-variant')),
    surface: css(surface),
  }
}
