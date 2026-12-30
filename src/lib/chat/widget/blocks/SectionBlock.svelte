<script lang="ts">
  import Fa from 'svelte-fa'
  import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons'
  import { missingInput } from '../helpers'
  import { widgetStrings, type WidgetStrings } from '../strings'
  import type { WidgetModel } from '../model.svelte'
  import type { SectionBlock, WidgetHandlers } from '../types'
  import BlockList from '../BlockList.svelte'

  let { block, index = 0, locale = 'en', strings = widgetStrings(), model = undefined, onOpen, upload = undefined, messageId = undefined, tableLimit = 8 }: {
    block: SectionBlock
    index?: number
    locale?: string
    strings?: WidgetStrings
    model?: WidgetModel | undefined
    onOpen?: (id: string) => void
    upload?: WidgetHandlers['upload']
    messageId?: string
    tableLimit?: number
  } = $props()

  let localOpen = $state<boolean | undefined>(undefined)

  // Input still missing inside keeps the submit disabled: closed, the section would hide why.
  const needsInput = $derived(!!model && !!block.collapsed && missingInput({ ...model.view, blocks: [block] }, model.input).length > 0)
  const open = $derived(model ? (model.expanded[String(index)] ?? (!block.collapsed || needsInput)) : (localOpen ?? !block.collapsed))

  // Opened that way once, it is an ordinary open section: filling the input must not close it, the reader may.
  $effect(() => {
    if (model && needsInput && model.expanded[String(index)] === undefined) model.setExpanded(index, true)
  })

  const toggle = (event: MouseEvent) => {
    event.stopPropagation()
    if (model) model.setExpanded(index, !open)
    else localOpen = !open
  }
</script>

<div data-testid="widget-block-section" data-key={block.key} class="flex min-w-0 flex-col gap-2">
  <button
    type="button"
    aria-expanded={open}
    aria-label={`${block.title}: ${open ? strings.collapse : strings.expand}`}
    data-testid="widget-section-toggle"
    class="flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 text-left text-label-lg text-on-surface"
    onclick={toggle}
  >
    <span class="min-w-0 break-words">{block.title}</span>
    <Fa icon={open ? faChevronUp : faChevronDown} class="shrink-0" />
  </button>
  {#if open}
    <div data-testid="widget-section-body" class="min-w-0">
      <BlockList blocks={block.blocks} {locale} {strings} {model} {onOpen} {upload} {messageId} {tableLimit} nested />
    </div>
  {/if}
</div>
