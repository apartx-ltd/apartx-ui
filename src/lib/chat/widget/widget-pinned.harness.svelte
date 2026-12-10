<script lang="ts">
  // Test host for widget-pinned.dom.test.ts.
  import WidgetPinned from './WidgetPinned.svelte'
  import type { WidgetViewData } from './types'

  let { items, onSelect }: {
    items: { messageId: string, view: WidgetViewData }[]
    onSelect: (messageId: string) => void
  } = $props()
</script>

<WidgetPinned {items} {onSelect} />
