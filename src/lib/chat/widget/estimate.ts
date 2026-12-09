import type { UnknownBlock, WidgetBlock, WidgetViewData } from './types'

/** Rough height of one block in px for the feed's cold-open estimate; an unknown block draws its alt like text. */
function blockHeight(block: WidgetBlock | UnknownBlock): number {
  const b = block as WidgetBlock
  switch (b.type) {
    case 'text': return 40
    case 'rows': return 28 * b.rows.length
    case 'table': return 28 * b.rows.length
    case 'steps': return 28 * b.steps.length
    case 'metrics': return 72
    // A list stacks its options; chips (the default) and a carousel take one row.
    case 'choice': return b.variant === 'list' ? 44 * b.options.length : 48
    case 'fields': return 64 * b.fields.length
    case 'upload': return 96
    case 'files': return 48 * b.files.length
    case 'code': return 64
    case 'person': return 48
    case 'media': return 180
    case 'section': return 40 + (b.collapsed ? 0 : b.blocks.reduce((sum, inner) => sum + blockHeight(inner), 0))
    default: return 40
  }
}

/** Estimated rendered height of a widget view (px): a pure function of the view, used before the row is measured. */
export function estimateWidgetHeight(view: WidgetViewData): number {
  if (view.layout === 'line') return 32
  // The card frame and header allowance — counted for every card, with or without a header.
  let h = 56
  for (const block of view.blocks) h += blockHeight(block)
  if (view.actions.length > 0) h += 56
  if (view.timer) h += 28
  if (view.result) h += 28
  return h
}
