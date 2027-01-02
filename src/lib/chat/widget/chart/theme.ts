import type { ChartTheme } from './config'

type Rgb = [number, number, number]

/** Text utility of a token; mixed with a second one, the first one's share in the color. */
type Swatch = [string] | [string, string, number]

/** The first three color the series, and so are the plain tokens in both themes. */
const SERIES: Swatch[] = [['text-primary'], ['text-warning'], ['text-success']]

/**
 * The other nine slices. The theme's own accents (primary, secondary, tertiary) are too close to each other to tell
 * slices apart, so the semantic colors join them. A list per theme: the tint that reads on a light surface vanishes on
 * a dark one. Every color is at least 3:1 against the surface, neighbours are far apart (theme.test.ts measures both).
 * Utilities, not variables: Tailwind drops the variables no utility uses.
 */
const SLICES: { light: Swatch[], dark: Swatch[] } = {
  light: [
    ['text-error'],
    ['text-success', 'text-on-surface', 0.5],
    ['text-tertiary', 'text-surface', 0.8],
    ['text-info', 'text-on-surface', 0.4],
    ['text-error', 'text-surface', 0.7],
    ['text-info', 'text-success', 0.5],
    ['text-error', 'text-on-surface', 0.7],
    ['text-info'],
    ['text-error', 'text-success', 0.5],
  ],
  dark: [
    ['text-error', 'text-surface', 0.7],
    ['text-info'],
    ['text-success', 'text-warning', 0.5],
    ['text-error'],
    ['text-success', 'text-on-surface', 0.7],
    ['text-primary', 'text-on-surface', 0.2],
    ['text-info', 'text-success', 0.6],
    ['text-warning', 'text-on-surface', 0.6],
    ['text-error', 'text-surface', 0.5],
  ],
}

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
  const swatch = ([utility, mixed = utility, share = 1]: Swatch) => {
    const [color, other] = [read(utility), read(mixed)]
    return css(color.map((c, i) => Math.round(c * share + other[i] * (1 - share))) as Rgb)
  }
  // By the colors themselves, not by the `dark` class: a host may set dark tokens without it.
  const sum = (rgb: Rgb) => rgb[0] + rgb[1] + rgb[2]
  const mode = sum(surface) < sum(read('text-on-surface')) ? 'dark' : 'light'
  return {
    series: [...SERIES, ...SLICES[mode]].map(swatch),
    text: css(read('text-on-surface-variant')),
    grid: css(read('text-outline-variant')),
    surface: css(surface),
  }
}
