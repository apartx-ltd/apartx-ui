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
  <!-- In the bubble the card blends into it (no second frame): the card root drops its border, background and
       padding; the bubble supplies them. A line view is centred by the row and keeps its own pill. The fixed width
       keeps a card from jumping in width between versions; the bubble's max width still caps it. -->
  <div
    data-testid="widget-slot"
    class={view.layout === 'line'
      ? 'min-w-0'
      : 'w-80 max-w-full min-w-0 *:data-[layout=card]:border-0 *:data-[layout=card]:bg-transparent *:data-[layout=card]:p-1'}
  >
    <WidgetView messageId={message._id} {view} {handlers} {locale} {strings} />
  </div>
{:else}
  <p data-testid="widget-fallback" class="break-words text-body-md">{message.meta?.widget?.text || strings.update_app}</p>
{/if}
