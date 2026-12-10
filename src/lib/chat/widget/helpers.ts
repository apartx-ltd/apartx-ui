import type { WidgetViewData } from './types'

/** An idempotency key of a press: UUIDv4 from `getRandomValues` (the compat target, Chrome 80, has no UUID method on crypto). */
export function pressKey(): string {
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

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
