import { chatT } from '../i18n'

const defaults = {
  update_app: 'Update the app to see this message',
  show_more: 'Show {{count}} more',
  copy: 'Copy',
  copied: 'Copied',
  cancel: 'Cancel',
  confirm: 'Confirm',
  retry: 'Try again',
  failed: "Couldn't send. Try again",
  add_files: 'Add files',
  upload_failed: 'Upload failed',
  remove_file: 'Remove',
  download: 'Download',
  expand: 'Show',
  collapse: 'Hide',
  next_page: 'Next',
  pinned_title: 'Waiting for you',
  from_agent: 'From the assistant',
  pages: 'Pages: {{count}}',
  decrease: 'Decrease',
  increase: 'Increase',
  show_on_map: 'Show on map',
  open_in_maps: 'Open in Maps',
  pinned_more: '{{count}} more'
} as const

export type WidgetStringKey = keyof typeof defaults
export type WidgetStrings = Record<WidgetStringKey, string>

export function widgetStrings(): WidgetStrings {
  const out = {} as WidgetStrings
  for (const key of Object.keys(defaults) as WidgetStringKey[]) {
    out[key] = chatT(`chat.widget.${key}`, { defaultValue: defaults[key] })
  }
  return out
}

/** A kit string with its `{{count}}` filled in. */
export function withCount(template: string, count: number): string {
  return template.replace('{{count}}', String(count))
}

export function showMore(strings: WidgetStrings, count: number): string {
  return withCount(strings.show_more, count)
}
