import { MAP_PREVIEW_HEIGHT, chartHeight } from './helpers'
import type { UnknownBlock, WidgetBlock, WidgetViewData } from './types'

const count = (list: unknown) => (Array.isArray(list) ? list.length : 0)

/** The server writes a line of `alt` per label of a chart, and each stays a line: about 45 characters fit one of a phone card. */
function altHeight(alt: unknown): number {
  const lines = typeof alt === 'string' ? alt.split('\n') : []
  return Math.max(40, 20 * lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 45)), 0))
}

/** Rough height of one block in px for the feed's cold-open estimate; an unknown block draws its alt like text. */
function blockHeight(block: WidgetBlock | UnknownBlock, charts: boolean): number {
  const b = block as WidgetBlock
  switch (b.type) {
    case 'text': return 40
    case 'rows': return 28 * count(b.rows)
    case 'table': return 28 * count(b.rows)
    case 'steps': return 28 * count(b.steps)
    case 'metrics': return 72
    // A list stacks its options, a carousel is one row of tiles (taller with pictures), chips (the default) one row.
    case 'choice':
      if (b.variant === 'list') return 44 * count(b.options)
      if (b.variant === 'carousel') return 84 + (Array.isArray(b.options) && b.options.some((o) => o.imageUrl) ? 130 : 0)
      return 48
    case 'fields': return 64 * count(b.fields)
    case 'upload': return 96
    case 'files': return 48 * count(b.files)
    case 'code': return 64
    case 'person': return 48
    case 'media': return 180
    case 'map': return MAP_PREVIEW_HEIGHT
    case 'chart': return charts ? chartHeight(b) : altHeight(b.alt)
    case 'section': return 40 + (b.collapsed || !Array.isArray(b.blocks) ? 0 : b.blocks.reduce((sum, inner) => sum + blockHeight(inner, charts), 0))
    default: return 40
  }
}

/** Estimated rendered height of a widget view (px): a pure function of the view, used before the row is measured.
 *  `charts` — the host plugged the chart in (`setWidgetChart`); without it a `chart` block is counted as its `alt` text.
 *  Missing arrays count as empty; a block that is not an object throws (the feed's slot catches it). */
export function estimateWidgetHeight(view: WidgetViewData, { charts = false }: { charts?: boolean } = {}): number {
  if (view.layout === 'line') return 32
  // The card frame and header allowance — counted for every card, with or without a header.
  let h = 56
  for (const block of Array.isArray(view.blocks) ? view.blocks : []) h += blockHeight(block, charts)
  if (count(view.actions) > 0) h += 56
  if (view.timer) h += 28
  if (view.result) h += 28
  return h
}
