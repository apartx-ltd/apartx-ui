import type { ChatT } from '../types'
import type { WidgetI18nRecord, WidgetViewData } from './types'

type Node = Record<string | number, unknown>

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype'])

/** Identifiers go back to the server or are matched against raw input: translating them would desync a selection. */
const IDENTIFIERS = new Set(['id', 'key', 'value'])

const isStep = (step: unknown): step is string | number =>
  (typeof step === 'string' && !FORBIDDEN.has(step)) || (typeof step === 'number' && Number.isInteger(step) && step >= 0)

const isObject = (value: unknown): value is Node => value !== null && typeof value === 'object'

/** Applies one record onto `root`, copying the nodes along its path (a node in `fresh` is already a copy and is
 *  written in place). Returns the new root, or null when the record does not apply. */
function apply(root: Node, record: WidgetI18nRecord, t: ChatT, fresh: WeakSet<object>): Node | null {
  if (!isObject(record) || typeof record.key !== 'string' || !Array.isArray(record.path) || record.path.length === 0) return null
  if (IDENTIFIERS.has(String(record.path[record.path.length - 1]))) return null
  const chain: Node[] = []
  let node: unknown = root
  for (const step of record.path) {
    if (!isStep(step) || !isObject(node) || !Object.prototype.hasOwnProperty.call(node, step)) return null
    chain.push(node)
    node = node[step]
  }
  if (typeof node !== 'string') return null
  const params = isObject(record.params) && !Array.isArray(record.params) ? record.params : {}
  const text = t(record.key, { ...params, defaultValue: node })
  if (typeof text !== 'string' || text === '' || text === record.key || text === node) return null

  let value: unknown = text
  for (let i = record.path.length - 1; i >= 0; i--) {
    const parent = chain[i]
    const copy: Node = fresh.has(parent) ? parent : Array.isArray(parent) ? (parent.slice() as unknown as Node) : { ...parent }
    fresh.add(copy)
    copy[record.path[i]] = value
    value = copy
  }
  return value as Node
}

/** The view with its strings in the client's language. The source object is never changed; a view without i18n
 *  comes back as the same object, and branches no record touches keep their references. A record whose path is
 *  missing from the view, leads to a non-string or ends on `id`/`key`/`value` is skipped; a key without a translation keeps the view's text. */
export function localizeView(view: WidgetViewData, t: ChatT): WidgetViewData {
  const records = view.i18n
  if (!Array.isArray(records) || records.length === 0) return view
  const fresh = new WeakSet<object>()
  let out = view as unknown as Node
  for (const record of records) out = apply(out, record, t, fresh) ?? out
  return out as unknown as WidgetViewData
}
