export const WIDGET_SCHEMA = 2

export type WidgetState = 'active' | 'processing' | 'done' | 'failed' | 'expired' | 'cancelled'
export type Money = { value: number, currency: string }
export type WidgetValue = string | { money: Money } | { date: string, tz?: string }
export type WidgetTone = 'default' | 'success' | 'warning' | 'danger' | 'neutral' | 'solid'

type Base = { alt: string, key?: string }
type InputBase = { alt: string, key: string, readonly?: boolean }

export type TextBlock = Base & { type: 'text', text: string, tone?: 'default' | 'conclusion' | 'warning' }
export type RowsBlock = Base & { type: 'rows', rows: { label: string, value: WidgetValue, total?: boolean }[] }
export type TableBlock = Base & {
  type: 'table'
  columns: { key: string, label: string, align?: 'start' | 'end' }[]
  rows: Record<string, WidgetValue>[]
  more?: { count: number, actionId: string }
}
export type StepsBlock = Base & {
  type: 'steps'
  tz?: string
  steps: { label: string, state: 'pending' | 'active' | 'done' | 'failed' | 'delayed', at?: string, eta?: string }[]
  progress?: number
}
export type MetricsBlock = Base & {
  type: 'metrics'
  metrics: { key: string, label: string, value: string, delta?: string }[]
  series?: { values: number[], reference?: number[], ariaLabel: string }
}
export type FilesBlock = Base & {
  type: 'files'
  files: { fileId: string, name: string, mime?: string, sizeBytes?: number, pages?: number, thumbUrl?: string, url?: string }[]
}
export type CodeBlock = Base & { type: 'code', code: string, secret?: boolean }
export type PersonBlock = Base & { type: 'person', name: string, role?: string, initials?: string, avatarUrl?: string }
export type MediaBlock = Base & { type: 'media', url: string, caption?: string }

/** One point on a map: a static preview, the live map on tap. No `key`: an old client keeps its buttons and shows `alt`. */
export type MapBlock = Base & { type: 'map', lat: number, lng: number, title?: string, zoom?: number }

export type DisplayBlock = TextBlock | RowsBlock | TableBlock | StepsBlock | MetricsBlock | FilesBlock | CodeBlock
  | PersonBlock | MediaBlock | MapBlock

export type ChoiceOption = {
  id: string
  label: string
  description?: string
  price?: Money
  imageUrl?: string
  disabled?: boolean
  blocks?: DisplayBlock[]
}
export type ChoiceBlock = InputBase & {
  type: 'choice'
  variant?: 'chips' | 'list' | 'carousel'
  multi?: boolean
  min?: number
  max?: number
  options: ChoiceOption[]
  selected?: string[]
}

export type WidgetField = {
  key: string
  type: 'text' | 'textarea' | 'number' | 'phone' | 'email' | 'code' | 'toggle' | 'select' | 'dateRange'
  label: string
  required?: boolean
  value?: string | number | boolean
  placeholder?: string
  help?: string
  error?: string
  options?: { id: string, label: string }[]
  price?: Money
  pattern?: string
  maxLength?: number
  /** number: with a step the kit draws "−"/"+" buttons next to the input. */
  step?: number
  /** number: the lower bound the "−" button stops at (0 when absent). */
  min?: number
}
export type FieldsBlock = InputBase & { type: 'fields', fields: WidgetField[] }

export type UploadedFile = {
  fileId: string
  name: string
  mime?: string
  sizeBytes?: number
  thumbUrl?: string
  status?: 'uploading' | 'uploaded' | 'failed'
  progress?: number
  error?: string
}
export type UploadBlock = InputBase & {
  type: 'upload'
  minFiles?: number
  maxFiles?: number
  accept?: string[]
  maxMb?: number
  hints?: string[]
  files?: UploadedFile[]
}

export type SectionBlock = Base & {
  type: 'section'
  title: string
  collapsed?: boolean
  blocks: (DisplayBlock | ChoiceBlock | FieldsBlock | UploadBlock)[]
}

export type WidgetBlock = TextBlock | RowsBlock | TableBlock | StepsBlock | MetricsBlock | FilesBlock | CodeBlock
  | PersonBlock | MediaBlock | MapBlock | ChoiceBlock | FieldsBlock | UploadBlock | SectionBlock
export type UnknownBlock = { type: string, alt: string, key?: string }

export type WidgetAction = {
  id: string
  label: string
  style: 'primary' | 'secondary' | 'ghost' | 'danger'
  kind: 'submit' | 'open' | 'link' | 'route'
  confirm?: { title: string, body?: string }
  options?: { id: string, label: string }[]
  url?: string
  route?: string
  disabled?: boolean
}

export type WidgetResult = {
  text: string
  tone?: 'success' | 'warning' | 'danger'
  items?: { label: string, state: 'done' | 'pending' | 'failed' }[]
}

export interface WidgetViewData {
  schema: number
  name: string
  layout: 'card' | 'line'
  provenance: 'system' | 'agent' | 'user'
  state: WidgetState
  version: number
  header?: { title: string, subtitle?: string, badge?: { text: string, tone: WidgetTone }, icon?: string }
  blocks: (WidgetBlock | UnknownBlock)[]
  actions: WidgetAction[]
  timer?: { until: string, label?: string }
  result?: WidgetResult
  pin?: boolean
  /** Strings of this view the client may translate: the string at `path` is the `defaultValue` of `key`. */
  i18n?: WidgetI18nRecord[]
}

export interface WidgetI18nRecord {
  path: (string | number)[]
  key: string
  params?: Record<string, string | number | boolean>
}

// { [ключ блока]: значение }; у fields — { [ключ поля]: значение }
// choice — string[]; fields — { [field.key]: string | number | boolean | { from, to } }; upload — string[] id файлов.
export type WidgetInput = Record<string, unknown>
export type WidgetReply = { status: 'ok' | 'stale' | 'invalid', view: WidgetViewData, errors?: Record<string, string> }

export interface WidgetHandlers {
  act(args: { messageId: string, actionId: string, option?: string, version: number, input: WidgetInput, key: string }): Promise<WidgetReply>
  change?(args: { messageId: string, version: number, input: WidgetInput }): Promise<WidgetReply>
  detail?(args: { messageId: string, id: string, page?: number }): Promise<{ view: WidgetViewData, nextPage?: number }>
  route?(route: string, message: { _id: string }): void
  upload?(file: File, args: { messageId: string, blockKey: string, onProgress(fraction: number): void }): Promise<UploadedFile>
}
