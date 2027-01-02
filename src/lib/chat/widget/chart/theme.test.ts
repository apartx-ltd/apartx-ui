// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { generateTokens } from '../../../theme/tokens'
import { readChartTheme } from './theme'

const TOKENS = ['primary', 'warning', 'success', 'info', 'error', 'tertiary', 'surface', 'on-surface', 'on-surface-variant', 'outline-variant']
const RGB = /^rgb\(\d{1,3}, \d{1,3}, \d{1,3}\)$/

let probe: HTMLElement
const style = document.createElement('style')

/** Tailwind is not run in tests: the utilities the theme reads are declared by hand. */
const paint = (color: (token: string) => string) => {
  style.textContent = TOKENS.map((token) => `.text-${token}{color:${color(token)}}`).join('\n')
}

beforeEach(() => {
  probe = document.createElement('span')
  document.body.append(probe)
  document.head.append(style)
})
afterEach(() => {
  probe.remove()
  style.remove()
  vi.restoreAllMocks()
})

/** OKLab distance ×100: about 2 is just noticeable, the closest neighbours of a chart need far more. */
function distance(a: string, b: string): number {
  const lab = (color: string) => {
    const [r, g, bl] = color.match(/\d+/g)!.map(Number).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl)
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
  }
  const [x, y] = [lab(a), lab(b)]
  return 100 * Math.hypot(...x.map((v, i) => v - y[i]))
}

/** WCAG contrast of two `rgb(…)` colors. */
function contrast(a: string, b: string): number {
  const luminance = (color: string) => {
    const [r, g, bl] = color.match(/\d+/g)!.map(Number).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

describe('readChartTheme', () => {
  it.each(['light', 'dark'] as const)('%s: every color stands out against the surface', (mode) => {
    for (const seed of ['#1976d2', '#000000']) {
      const tokens = generateTokens(seed)[mode]
      paint((token) => tokens[`--theme-${token}`])
      const { series, surface } = readChartTheme(probe)
      // The `warning` token itself is 2.96:1 on the light surface; the series keep the tokens as they are.
      series.forEach((color, i) => expect(contrast(color, surface), `${seed} ${i}`).toBeGreaterThanOrEqual(i === 1 ? 2.95 : 3))
      expect(series.slice(0, 3)).toEqual(['primary', 'warning', 'success'].map((token) => {
        const channels = tokens[`--theme-${token}`].slice(1).match(/../g)!.map((hex) => parseInt(hex, 16))
        return `rgb(${channels.join(', ')})`
      }))
    }
  })

  it.each(['light', 'dark'] as const)('%s: twelve colors, every two distinct, neighbours far apart', (mode) => {
    // The brand seeds of the consumers: blue and black.
    for (const seed of ['#1976d2', '#000000']) {
      const tokens = generateTokens(seed)[mode]
      paint((token) => tokens[`--theme-${token}`])
      const { series, surface } = readChartTheme(probe)
      expect(series).toHaveLength(12)
      series.forEach((color, i) => {
        expect(color).toMatch(RGB)
        expect(distance(color, surface), `${seed} ${i} on the surface`).toBeGreaterThan(12)
        for (let j = 0; j < i; j++) expect(distance(color, series[j]), `${seed} ${j} and ${i}`).toBeGreaterThan(9)
        if (i > 0) expect(distance(color, series[i - 1]), `${seed} neighbours ${i - 1} and ${i}`).toBeGreaterThan(18)
      })
    }
  })

  it('text, grid and surface come from their tokens', () => {
    paint((token) => ({ 'on-surface-variant': '#444444', 'outline-variant': '#dddddd', surface: '#fafafa' })[token] ?? '#112233')
    expect(readChartTheme(probe)).toMatchObject({ text: 'rgb(68, 68, 68)', grid: 'rgb(221, 221, 221)', surface: 'rgb(250, 250, 250)' })
  })

  it('a token in another notation is converted through a canvas', () => {
    paint(() => '#112233')
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) =>
      el.className === 'text-primary' ? ({ color: 'oklch(0.6 0.2 30)' } as CSSStyleDeclaration) : real(el))
    const context = { fillStyle: '', fillRect: vi.fn(), getImageData: () => ({ data: [201, 62, 40, 255] }) }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as any)
    expect(readChartTheme(probe).series[0]).toBe('rgb(201, 62, 40)')
    expect(context.fillStyle).toBe('oklch(0.6 0.2 30)')
  })
})
