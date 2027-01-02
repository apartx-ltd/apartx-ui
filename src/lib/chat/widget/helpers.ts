import type { ChartBlock, WidgetAction, WidgetInput, WidgetState, WidgetViewData } from './types'

/** An idempotency key of a press: UUIDv4 from `getRandomValues` (the compat target, Chrome 80, has no UUID method on crypto). */
export function pressKey(): string {
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Height (px) of a map block's static preview; the feed's estimate uses the same figure. */
export const MAP_PREVIEW_HEIGHT = 160

/** Chart kinds with a color per slice, not per series. */
export const ROUND_CHARTS = ['pie', 'doughnut', 'polarArea']

/** A round chart names its slices in the legend; the others need one only to tell two series or more apart. */
export const chartHasLegend = ({ kind, series }: ChartBlock): boolean =>
  ROUND_CHARTS.includes(kind) || (Array.isArray(series) && series.length > 1)

/** Up to a dozen names under a chart may slant, so that each is there; a longer row is days or the like: some are skipped, none slants. */
export const MAX_SLANTED_LABELS = 12

/** Long names that will slant under the plot on a phone: the block gives them room, so the plot keeps its height. */
const slantsLabels = ({ kind, horizontal, labels }: ChartBlock): boolean =>
  ['bar', 'line'].includes(kind) && !horizontal && Array.isArray(labels) && labels.length > 4
  && labels.length <= MAX_SLANTED_LABELS && labels.some((text) => typeof text === 'string' && text.length > 8)

export const isHorizontal = ({ kind, horizontal }: ChartBlock): boolean => kind === 'bar' && horizontal === true

/** Height of the plot with its axes. Horizontal bars get a row per name, taller when several bars stand side by side in it. */
function plotHeight(block: ChartBlock): number {
  if ([...ROUND_CHARTS, 'radar'].includes(block.kind)) return 220
  if (!isHorizontal(block) || !Array.isArray(block.labels) || !Array.isArray(block.series)) return 180
  const bars = block.stacked === true ? 1 : block.series.filter((s) => s?.kind !== 'line').length
  // 30 px is the value axis under the bars.
  return Math.max(180, 30 + block.labels.length * (16 + 4 * Math.max(bars, 1)))
}

/** Height (px) of a chart block with a legend of one row; the feed's estimate uses the same figure. */
export const chartHeight = (block: ChartBlock): number =>
  plotHeight(block) + (chartHasLegend(block) ? 28 : 0) + (slantsLabels(block) ? 20 : 0)

const SAFE_SCHEMES = ['http:', 'https:', 'mailto:', 'tel:']

/** A server URL usable as `href`: absolute http(s), mailto or tel only; anything else (javascript:, relative) → undefined. */
export function safeHref(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined
  const trimmed = url.trim()
  const scheme = /^([a-z][a-z0-9+.-]*:)/i.exec(trimmed)?.[1].toLowerCase()
  return scheme && SAFE_SCHEMES.includes(scheme) ? trimmed : undefined
}

/** The one-line title of a view: its header, else the first block's alt. */
export function widgetTitle(view: WidgetViewData): string {
  return view.header?.title || view.blocks?.[0]?.alt || ''
}

/** The actions a card shows. A closed view (expired, cancelled) keeps only its detail openers (`open`): they change
 *  nothing and its read-only details stay reachable; submit, link and route go. Otherwise every kind shows when it
 *  can work here: submit unless the view is outdated, open with a detail handler, route with a router and a route,
 *  link with a safe url. */
export function visibleActions(actions: WidgetAction[], { state, outdated, canOpen, canRoute }: {
  state: WidgetState
  outdated: boolean
  canOpen: boolean
  canRoute: boolean
}): WidgetAction[] {
  const closed = state === 'expired' || state === 'cancelled'
  return actions.filter((a) => {
    if (a.kind === 'open') return canOpen
    if (closed) return false
    if (a.kind === 'submit') return !outdated
    if (a.kind === 'route') return canRoute && !!a.route
    return !!safeHref(a.url)
  })
}

export type AnyBlock = { type: string, key?: string, readonly?: boolean, blocks?: AnyBlock[], [k: string]: unknown }
export type AnyField = { key: string, type: string, required?: boolean, value?: unknown }

export const INPUT_TYPES = ['choice', 'fields', 'upload']

/** Every block of a view in reading order: the top-level ones and those inside sections. */
export const flatBlocks = (view: WidgetViewData): AnyBlock[] =>
  (view.blocks as AnyBlock[]).flatMap((b) => (b.type === 'section' && Array.isArray(b.blocks) ? [b, ...b.blocks] : [b]))

/** The keyed blocks that carry a value, readonly ones included. */
export const inputBlocks = (view: WidgetViewData): AnyBlock[] =>
  flatBlocks(view).filter((b) => INPUT_TYPES.includes(b.type) && typeof b.key === 'string')

export const fieldsOf = (block: AnyBlock): AnyField[] => (Array.isArray(block.fields) ? (block.fields as AnyField[]) : [])

const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0)

/** Whitespace, `false` and 0 are values for the server, so they are here too. */
function isEmptyField(field: AnyField, value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true
  if (field.type !== 'dateRange') return false
  const { from, to } = value as { from?: string, to?: string }
  return !from || !to
}

/** Keys of the editable blocks (`"<blockKey>.<fieldKey>"` for a field) that still lack a required value. Only
 *  emptiness is checked, by the server's own rules: format, limits and the like stay with the server. */
export function missingInput(view: WidgetViewData, input: WidgetInput): string[] {
  return inputBlocks(view).filter((b) => !b.readonly).flatMap((block) => {
    const key = block.key as string
    const value = input[key]
    if (block.type === 'choice') return count(value) < ((block.min as number | undefined) ?? 1) ? [key] : []
    if (block.type === 'upload') return count(value) < ((block.minFiles as number | undefined) ?? 0) ? [key] : []
    const values = (value ?? {}) as Record<string, unknown>
    return fieldsOf(block).filter((f) => f.required && isEmptyField(f, values[f.key])).map((f) => `${key}.${f.key}`)
  })
}
