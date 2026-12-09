<script lang="ts">
  import Fa from 'svelte-fa'
  import { faThumbtack } from '@fortawesome/free-solid-svg-icons'
  import Popover from '../../ui/display/Popover.svelte'
  import { widgetStrings } from './strings'
  import type { WidgetViewData } from './types'

  /** A strip above the feed: widgets waiting for the viewer. It only points at the message; it never acts. */
  let { items, onSelect, title = widgetStrings().pinned_title }: {
    items: { messageId: string, view: WidgetViewData }[]
    onSelect: (messageId: string) => void
    title?: string
  } = $props()

  let open = $state(false)

  const titleOf = (view: WidgetViewData) => view.header?.title ?? view.blocks[0]?.alt ?? ''
  const hintOf = (view: WidgetViewData) => {
    const submits = view.actions.filter((a) => a.kind === 'submit' && !a.disabled)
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
      class="flex min-w-0 flex-1 items-center gap-2 text-start text-sm"
      onclick={(e) => select(e, first.messageId)}
    >
      <Fa icon={faThumbtack} class="shrink-0 text-primary" />
      <span class="truncate min-w-0 flex-1 text-on-surface">{titleOf(first.view)}</span>
      {#if hint}
        <span class="hidden shrink-0 text-primary sm:inline">{hint}</span>
      {/if}
    </button>
    {#if items.length > 1}
      <!-- The kit Popover renders its own trigger <button>; this wrapper only stops the click before the feed row. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="shrink-0" onclick={(e) => e.stopPropagation()}>
      <Popover bind:open side="bottom" align="end" triggerClass="rounded-full bg-secondary-container px-2 py-0.5 text-xs text-on-secondary-container">
        {#snippet trigger()}
          <span data-testid="widget-pinned-more">+{items.length - 1}</span>
        {/snippet}
        <ul class="flex min-w-48 max-w-xs flex-col py-1">
          {#each items as item (item.messageId)}
            <li>
              <button
                type="button"
                data-testid="widget-pinned-option"
                data-message-id={item.messageId}
                class="block w-full truncate px-3 py-2 text-start text-sm text-on-surface hover:bg-surface-container"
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
