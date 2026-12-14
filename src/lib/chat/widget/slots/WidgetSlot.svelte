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

  // A view without its blocks array is not a view: the fallback text is shown instead.
  const view = $derived.by(() => {
    const v = message.meta?.widget?.view as WidgetViewData | undefined
    return v && typeof v === 'object' && Array.isArray(v.blocks) ? v : undefined
  })
  const handlers = $derived(widget as WidgetHandlers | undefined)
  const locale = $derived(language ?? 'en')
  const strings = $derived.by(() => {
    locale
    return widgetStrings()
  })
</script>

{#snippet fallback()}
  <p data-testid="widget-fallback" class="break-words text-body-md">{message.meta?.widget?.text || strings.update_app}</p>
{/snippet}

{#if view}
  <!-- In the bubble the card is frameless (no second frame): the bubble supplies border-less background and padding.
       A line view is centred by the row and keeps its own pill. The fixed width keeps a card from jumping in width
       between versions; the bubble's max width still caps it. -->
  <div data-testid="widget-slot" class={view.layout === 'line' ? 'min-w-0' : 'w-80 max-w-full min-w-0'}>
    <!-- One malformed view must not take the feed down: a render error shows the same fallback as "no view". -->
    <svelte:boundary>
      <WidgetView messageId={message._id} {view} {handlers} {locale} {strings} frameless />
      {#snippet failed()}
        {@render fallback()}
      {/snippet}
    </svelte:boundary>
  </div>
{:else}
  {@render fallback()}
{/if}
