<script lang="ts">
  // Test host for widget-view.dom.test.ts: a feed row with its own click handler, the view swappable from outside.
  import { untrack } from 'svelte'
  import WidgetView from './WidgetView.svelte'
  import { setWidgetChart, type WidgetChart } from './chart-context'
  import type { WidgetHandlers, WidgetViewData } from './types'

  let { messageId = 'm1', view, handlers = undefined, chart = undefined, onOpen = undefined, onRowClick = undefined }: {
    messageId?: string
    view: WidgetViewData
    handlers?: WidgetHandlers
    chart?: WidgetChart
    onOpen?: (id: string) => void
    onRowClick?: () => void
  } = $props()

  const plugged = untrack(() => chart)
  if (plugged) setWidgetChart(plugged)

  let current = $state.raw(untrack(() => view))
  let currentId = $state(untrack(() => messageId))

  export function setView(next: WidgetViewData) {
    current = next
  }

  export function setMessageId(next: string) {
    currentId = next
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div data-testid="host-row" onclick={() => onRowClick?.()}>
  <WidgetView messageId={currentId} view={current} {handlers} {onOpen} />
</div>
