import type { WidgetAction, WidgetState, WidgetViewData } from './types'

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
