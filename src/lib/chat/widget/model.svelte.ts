import { WIDGET_SCHEMA } from './types'
import { pressKey } from './helpers'
import type { WidgetAction, WidgetHandlers, WidgetInput, WidgetReply, WidgetViewData } from './types'

export interface WidgetModel {
  /** The view being rendered now. */
  readonly view: WidgetViewData
  /** Values of the view's input blocks with the draft on top of the editable ones. */
  readonly input: WidgetInput
  readonly errors: Record<string, string>
  /** Id of the action being executed. */
  readonly pending: string | null
  /** The last press failed on the network — a retry line is shown. */
  readonly failed: boolean
  /** The view needs a newer schema and holds an unknown input block. */
  readonly outdated: boolean
  /** A file is uploading in at least one upload block. */
  readonly busy: boolean
  /** Open state: a section's by the block's index among top-level blocks; `line` — a line-layout widget's own. */
  readonly expanded: Record<string, boolean>
  setBusy(blockKey: string, value: boolean): void
  setExpanded(index: number | 'line', value: boolean): void
  /** Per-block scratch state that survives unmounting of the block: the same reactive object for the same key; dropped on sync when the block is gone or readonly. */
  local<T extends object>(blockKey: string, init: () => T): T
  /** For `fields` — the whole object of field values. */
  setValue(blockKey: string, value: unknown): void
  press(action: WidgetAction, option?: string): Promise<void>
  retry(): Promise<void>
  /** A newer version arrived by a live update. */
  sync(view: WidgetViewData): void
}

type AnyBlock = { type: string, key?: string, readonly?: boolean, blocks?: AnyBlock[], [k: string]: unknown }
type Press = { actionId: string, option?: string, version: number, input: WidgetInput, key: string }

const INPUT_TYPES = ['choice', 'fields', 'upload']
const KNOWN_TYPES = ['text', 'rows', 'table', 'steps', 'metrics', 'files', 'code', 'person', 'media', 'map', 'section', ...INPUT_TYPES]
/** Field types of a `fields` block this kit can edit; a newer one is shown read-only and never enters the input. */
export const KNOWN_FIELD_TYPES = ['text', 'textarea', 'number', 'phone', 'email', 'code', 'toggle', 'select', 'dateRange']
const CHANGE_DELAY_MS = 400
const MAX_MODELS = 200

const models = new Map<string, { model: WidgetModel, dispose(): void, setHandlers(next: () => WidgetHandlers | undefined): void }>()

/** A view off the wire may lack its arrays: the kit draws what it can instead of throwing. */
const normalize = (view: WidgetViewData): WidgetViewData =>
  Array.isArray(view.blocks) && Array.isArray(view.actions)
    ? view
    : { ...view, blocks: Array.isArray(view.blocks) ? view.blocks : [], actions: Array.isArray(view.actions) ? view.actions : [] }

type AnyField = { key: string, type: string, value?: unknown }
const fieldsOf = (block: AnyBlock): AnyField[] => (Array.isArray(block.fields) ? (block.fields as AnyField[]) : [])
const knownField = (field: AnyField) => KNOWN_FIELD_TYPES.includes(field.type)

/** Only the block's own fields of a known type: a draft or a view value never carries a newer field type. */
const knownFieldValues = (block: AnyBlock, value: unknown): unknown => {
  if (!value || typeof value !== 'object') return value
  const keys = new Set(fieldsOf(block).filter(knownField).map((f) => f.key))
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([k]) => keys.has(k)))
}

const flatBlocks = (view: WidgetViewData): AnyBlock[] =>
  (view.blocks as AnyBlock[]).flatMap((b) => (b.type === 'section' && Array.isArray(b.blocks) ? [b, ...b.blocks] : [b]))

const inputBlocks = (view: WidgetViewData) =>
  flatBlocks(view).filter((b) => INPUT_TYPES.includes(b.type) && typeof b.key === 'string')

const editableKeys = (view: WidgetViewData) =>
  new Set(inputBlocks(view).filter((b) => !b.readonly).map((b) => b.key as string))

function blockValue(block: AnyBlock): unknown {
  if (block.type === 'choice') return Array.isArray(block.selected) ? (block.selected as string[]) : []
  if (block.type === 'fields') {
    return Object.fromEntries(fieldsOf(block).filter((f) => knownField(f) && f.value !== undefined).map((f) => [f.key, f.value]))
  }
  const files = Array.isArray(block.files) ? (block.files as { fileId: string, status?: string }[]) : []
  return files.filter((f) => f.status === undefined || f.status === 'uploaded').map((f) => f.fileId)
}

function create(messageId: string, initial: WidgetViewData, initialHandlers: () => WidgetHandlers | undefined) {
  // Replaced on every widgetModel() call: the model always asks the newest mounted view for its handlers.
  let handlers = initialHandlers
  let view = $state.raw(normalize(initial))
  let draft = $state.raw<WidgetInput>({})
  let errors = $state.raw<Record<string, string>>({})
  let pending = $state<string | null>(null)
  let failed = $state(false)
  let uploading = $state.raw<Record<string, boolean>>({})
  let expanded = $state.raw<Record<string, boolean>>({})
  const locals = new Map<string, object>()

  let lastPress: Press | null = null
  let changeTimer: ReturnType<typeof setTimeout> | null = null
  let changeSeq = 0

  const values = (onlyEditable: boolean): WidgetInput => {
    const out: WidgetInput = {}
    for (const block of inputBlocks(view)) {
      const key = block.key as string
      if (onlyEditable && block.readonly) continue
      const value = !block.readonly && key in draft ? draft[key] : blockValue(block)
      out[key] = block.type === 'fields' ? knownFieldValues(block, value) : value
    }
    return out
  }

  const sync = (incoming: WidgetViewData) => {
    if (incoming.version <= view.version) return
    const next = normalize(incoming)
    const keep = editableKeys(next)
    draft = Object.fromEntries(Object.entries(draft).filter(([k]) => keep.has(k)))
    errors = {}
    // The server did execute the failed press (a live update moved the card on): no retry line under its result.
    if (failed && lastPress && next.version > lastPress.version) {
      failed = false
      lastPress = null
    }
    view = next
    for (const key of [...locals.keys()]) {
      if (keep.has(key)) continue
      locals.delete(key)
      if (uploading[key]) uploading = { ...uploading, [key]: false }
    }
  }

  // `sent` — the input of a change: on ok only the draft entries it carried are cleared, typing since then stays.
  const apply = (reply: WidgetReply, sent?: WidgetInput) => {
    sync(reply.view)
    if (reply.status === 'ok') draft = sent ? Object.fromEntries(Object.entries(draft).filter(([k, v]) => sent[k] !== v)) : {}
    errors = reply.status === 'invalid' ? (reply.errors ?? {}) : {}
  }

  const send = async (p: Press) => {
    const h = handlers()
    if (!h) return
    pending = p.actionId
    failed = false
    lastPress = p
    changeSeq++ // a change in flight is outdated by this press
    cancelChange() // the press carries the draft; a leftover change would wipe its reply's errors
    try {
      const reply = await h.act({ messageId, ...p })
      lastPress = null
      apply(reply)
    } catch {
      failed = true
    } finally {
      pending = null
    }
  }

  const cancelChange = () => {
    if (changeTimer) clearTimeout(changeTimer)
    changeTimer = null
  }

  const sendChange = async () => {
    changeTimer = null
    const h = handlers()
    // After a press settles as invalid or failed, a non-empty draft is not re-sent as a change until
    // the next keystroke — intended: the press reply (or the retry line) already answers that input.
    if (!h?.change || pending !== null || editableKeys(view).size === 0) return
    const seq = ++changeSeq
    try {
      const input = values(true)
      const reply = await h.change({ messageId, version: view.version, input })
      if (seq !== changeSeq) return
      apply(reply, input)
    } catch {
      // A failed change is silent: the draft stays and the next change or press carries it.
    }
  }

  const model: WidgetModel = {
    get view() { return view },
    get input() { return values(false) },
    get errors() { return errors },
    get pending() { return pending },
    get failed() { return failed },
    get outdated() {
      return view.schema > WIDGET_SCHEMA
        && flatBlocks(view).some((b) => (!KNOWN_TYPES.includes(b.type) && typeof b.key === 'string')
          || (b.type === 'fields' && fieldsOf(b).some((f) => !knownField(f))))
    },
    get busy() { return Object.values(uploading).some(Boolean) },
    get expanded() { return expanded },
    setBusy(blockKey, value) {
      uploading = { ...uploading, [blockKey]: value }
    },
    local<T extends object>(blockKey: string, init: () => T): T {
      const existing = locals.get(blockKey)
      if (existing) return existing as T
      const fresh = $state(init())
      locals.set(blockKey, fresh)
      return fresh
    },
    setExpanded(index, value) {
      expanded = { ...expanded, [String(index)]: value }
    },
    setValue(blockKey, value) {
      draft = { ...draft, [blockKey]: value }
      if (Object.keys(errors).some((k) => k === blockKey || k.startsWith(`${blockKey}.`))) {
        errors = Object.fromEntries(Object.entries(errors).filter(([k]) => k !== blockKey && !k.startsWith(`${blockKey}.`)))
      }
      if (!handlers()?.change || editableKeys(view).size === 0) return
      cancelChange()
      changeTimer = setTimeout(sendChange, CHANGE_DELAY_MS)
    },
    async press(action, option) {
      if (action.kind !== 'submit' || pending !== null || model.busy) return
      const key = pressKey()
      await send({ actionId: action.id, ...(option !== undefined ? { option } : {}), version: view.version, input: values(true), key })
    },
    async retry() {
      if (!failed || !lastPress || pending !== null) return
      await send(lastPress)
    },
    sync
  }

  return { model, dispose: cancelChange, setHandlers(next: () => WidgetHandlers | undefined) { handlers = next } }
}

/** The model of a widget message; survives unmounting of its feed row. Same messageId → same model, synced to `view`;
 *  the model then reads `handlers` of the latest caller (a remount with handlers revives a model made without them). */
export function widgetModel(messageId: string, view: WidgetViewData, handlers: () => WidgetHandlers | undefined): WidgetModel {
  const existing = models.get(messageId)
  if (existing) {
    models.delete(messageId)
    models.set(messageId, existing)
    existing.setHandlers(handlers)
    existing.model.sync(view)
    return existing.model
  }
  const entry = create(messageId, view, handlers)
  models.set(messageId, entry)
  if (models.size > MAX_MODELS) {
    const oldest = models.keys().next().value as string
    dropWidgetModel(oldest)
  }
  return entry.model
}

/** False once the model was dropped (reset or evicted): a mounted view then takes a fresh one with its next view. */
export function isLiveWidgetModel(messageId: string, model: WidgetModel): boolean {
  return models.get(messageId)?.model === model
}

export function dropWidgetModel(messageId: string): void {
  models.get(messageId)?.dispose()
  models.delete(messageId)
}

/** Drop every model. Views are built per viewer at the same version, so the host calls this when the viewer
 *  changes (account switch without a reload); mounted cards then take the next view of their message as is. */
export function resetWidgetModels(): void {
  for (const id of [...models.keys()]) dropWidgetModel(id)
}
