<script lang="ts">
  import WidgetView from '../WidgetView.svelte'
  import { widgetStrings } from '../strings'
  import type { Message } from '../../types'
  import type { WidgetHandlers, WidgetViewData } from '../types'

  /** Body slot of the built-in `widget` message type. `widget` and `language` arrive from the host's slot context. */
  let { message, widget = undefined, language = undefined }: {
    message: Message
    widget?: unknown
    language?: string
  } = $props()

  const view = $derived(message.meta?.widget?.view as WidgetViewData | undefined)
  const handlers = $derived(widget as WidgetHandlers | undefined)
  const locale = $derived(language ?? 'en')
  const strings = widgetStrings()
</script>

{#if view}
  <!-- In the bubble the card is frameless (no second frame): the bubble supplies border-less background and padding.
       A line view is centred by the row and keeps its own pill. The fixed width keeps a card from jumping in width
       between versions; the bubble's max width still caps it. -->
  <div data-testid="widget-slot" class={view.layout === 'line' ? 'min-w-0' : 'w-80 max-w-full min-w-0'}>
    <WidgetView messageId={message._id} {view} {handlers} {locale} {strings} frameless />
  </div>
{:else}
  <p data-testid="widget-fallback" class="break-words text-body-md">{message.meta?.widget?.text || strings.update_app}</p>
{/if}
