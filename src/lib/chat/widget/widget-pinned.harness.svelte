<script lang="ts">
  // Test host for widget-pinned.dom.test.ts and widget-i18n.dom.test.ts.
  import { untrack } from 'svelte'
  import WidgetPinned from './WidgetPinned.svelte'
  import type { WidgetViewData } from './types'

  let { items, onSelect, locale = undefined }: {
    items: { messageId: string, view: WidgetViewData }[]
    onSelect: (messageId: string) => void
    locale?: string
  } = $props()

  let currentLocale = $state(untrack(() => locale))

  export function setLocale(next: string) {
    currentLocale = next
  }
</script>

<WidgetPinned {items} {onSelect} locale={currentLocale} />
