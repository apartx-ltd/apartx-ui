<script lang="ts">
  import Fa from 'svelte-fa'
  import { faThumbtack } from '@fortawesome/free-solid-svg-icons'
  import Popover from '../../ui/display/Popover.svelte'
  import { widgetStrings, withCount, type WidgetStrings } from './strings'
  import { widgetTitle as titleOf } from './helpers'
  import { localizeView } from './localize'
  import { chatT } from '../i18n'
  import type { WidgetViewData } from './types'

  /** A strip above the feed: widgets waiting for the viewer. It only points at the message; it never acts. */
  let { items: rawItems, onSelect, locale = undefined, strings: stringsProp = undefined, title: titleProp = undefined }: {
    items: { messageId: string, view: WidgetViewData }[]
    onSelect: (messageId: string) => void
    /** The client's language: titles, hints and kit strings are redone when it changes. Without it they are
     *  translated once, at the language current then. */
    locale?: string
    strings?: WidgetStrings
    title?: string
  } = $props()

  const strings = $derived.by(() => {
    locale
    return stringsProp ?? widgetStrings()
  })
  const title = $derived(titleProp ?? strings.pinned_title)
  const items = $derived.by(() => {
    locale
    return rawItems.map((item) => ({ messageId: item.messageId, view: localizeView(item.view, chatT) }))
  })

  let open = $state(false)

  // The hint is the label of the primary submit, else the first enabled submit; no submit — no hint.
  const hintOf = (view: WidgetViewData) => {
    const submits = (view.actions ?? []).filter((a) => a.kind === 'submit' && !a.disabled)
    return (submits.find((a) => a.style === 'primary') ?? submits[0])?.label
  }

  const first = $derived(items[0])
  const hint = $derived(first ? hintOf(first.view) : undefined)

  function select(event: MouseEvent, messageId: string) {
    event.stopPropagation()
    open = false
    onSelect(messageId)
  }
</script>

{#if first}
  <div data-testid="widget-pinned" role="region" aria-label={title} class="flex w-full items-center gap-2 border-b border-outline-variant bg-surface-container px-3 py-1.5">
    <button
      type="button"
      data-testid="widget-pinned-item"
      data-message-id={first.messageId}
      class="flex min-w-0 flex-1 items-center gap-2 text-start text-body-md"
      onclick={(e) => select(e, first.messageId)}
    >
      <Fa icon={faThumbtack} class="shrink-0 text-primary" />
      <span class="truncate min-w-0 flex-1 text-on-surface">{titleOf(first.view)}</span>
      {#if hint}
        <span data-testid="widget-pinned-hint" class="hidden shrink-0 text-primary sm:inline">{hint}</span>
      {/if}
    </button>
    {#if items.length > 1}
      <!-- The kit Popover renders its own trigger <button>; this wrapper only stops the click before the feed row. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="shrink-0" onclick={(e) => e.stopPropagation()}>
      <Popover bind:open side="bottom" align="end" triggerClass="rounded-full bg-secondary-container px-2 py-0.5 text-label-sm text-on-secondary-container">
        {#snippet trigger()}
          <span data-testid="widget-pinned-more"><span aria-hidden="true">+{items.length - 1}</span><span class="sr-only">{withCount(strings.pinned_more, items.length - 1)}</span></span>
        {/snippet}
        <ul class="flex min-w-48 max-w-xs flex-col py-1">
          {#each items as item (item.messageId)}
            <li>
              <button
                type="button"
                data-testid="widget-pinned-option"
                data-message-id={item.messageId}
                class="block w-full truncate px-3 py-2 text-start text-body-md text-on-surface hover:bg-surface-container"
                onclick={(e) => select(e, item.messageId)}
              >{titleOf(item.view)}</button>
            </li>
          {/each}
        </ul>
      </Popover>
      </div>
    {/if}
  </div>
{/if}
