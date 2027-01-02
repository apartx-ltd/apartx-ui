/** The legend under a chart. The same figures go to chart.js and to `legendRows`, which repeats its wrapping. */
export const LEGEND = { font: 11, box: 10, padding: 8 }

/** Height (px) one more legend row adds to the block. */
export const LEGEND_ROW = LEGEND.font + LEGEND.padding

/** How many rows chart.js lays these names out in at this width. The block grows by them: otherwise the plot would shrink. */
export function legendRows(names: string[], width: number, measure: (text: string) => number): number {
  let rows = 1
  let line = 0
  for (const name of names) {
    const item = LEGEND.box + LEGEND.font / 2 + measure(name)
    if (line > 0 && line + item + 2 * LEGEND.padding > width) {
      rows++
      line = 0
    }
    line += item + LEGEND.padding
  }
  return rows
}

/** Measures text in the font chart.js draws the legend with; null where there is no canvas. */
export function legendMeasure(): ((text: string) => number) | null {
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return null
  context.font = `${LEGEND.font}px 'Helvetica Neue', 'Helvetica', 'Arial', sans-serif`
  return (text) => context.measureText(text).width
}
