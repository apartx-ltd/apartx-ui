<script lang="ts">
  import BlockList from './BlockList.svelte'
  import type { WidgetModel } from './model.svelte'
  import type { WidgetBlock, UnknownBlock, WidgetHandlers } from './types'

  let { blocks, model = undefined, locale = 'en', onRowClick = undefined, handlers = undefined }: {
    blocks: (WidgetBlock | UnknownBlock)[]
    model?: WidgetModel
    locale?: string
    onRowClick?: () => void
    handlers?: WidgetHandlers
  } = $props()
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div data-testid="host-row" onclick={() => onRowClick?.()}>
  <BlockList {blocks} {locale} {model} messageId="m1" upload={handlers?.upload} />
</div>
