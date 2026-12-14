<script lang="ts">
  import { untrack } from 'svelte'
  import Button from '../../ui/display/Button.svelte'
  import Skeleton from '../../ui/display/Skeleton.svelte'
  import Dialog from '../../ui/overlays/Dialog.svelte'
  import BlockList from './BlockList.svelte'
  import { widgetStrings, type WidgetStrings } from './strings'
  import { localizeView } from './localize'
  import { chatT } from '../i18n'
  import type { WidgetBlock, UnknownBlock, WidgetHandlers, WidgetViewData } from './types'

  /** The detail view of an `open` action or a table's "more": paged, display-only. */
  let { messageId, id, handlers, locale = 'en', strings: stringsProp = undefined, open = $bindable(false) }: {
    messageId: string
    id: string
    handlers: WidgetHandlers
    locale?: string
    strings?: WidgetStrings
    open?: boolean
  } = $props()

  const strings = $derived.by(() => {
    locale
    return stringsProp ?? widgetStrings()
  })

  // The pages as they came; each is translated on its own (its i18n paths count its own blocks) and again on a
  // language change.
  let pages = $state.raw<WidgetViewData[]>([])
  const localized = $derived.by(() => {
    locale
    return pages.map((page) => localizeView(page, chatT))
  })
  const title = $derived(localized[0]?.header?.title ?? '')
  const blocks = $derived<(WidgetBlock | UnknownBlock)[]>(localized.flatMap((page) => (Array.isArray(page.blocks) ? page.blocks : [])))
  let nextPage = $state<number | undefined>(undefined)
  let loading = $state(false)
  let failed = $state(false)
  let seq = 0
  let page = 0

  async function load(wanted: number) {
    const mine = ++seq
    page = wanted
    loading = true
    failed = false
    try {
      const reply = await handlers.detail!({ messageId, id, page: wanted })
      if (mine !== seq) return
      // A reply without a view is a failed page, as before (it threw on reading its header).
      if (!reply.view || typeof reply.view !== 'object') throw new Error('no view')
      pages = wanted === 0 ? [reply.view] : [...pages, reply.view]
      nextPage = reply.nextPage
    } catch {
      if (mine !== seq) return
      failed = true
    }
    loading = false
  }

  // Every opening (or a new id while open) starts again from page 0; closing drops late replies.
  $effect(() => {
    const isOpen = open
    const forId = id
    untrack(() => {
      seq++
      if (!isOpen || !forId) return
      pages = []
      nextPage = undefined
      void load(0)
    })
  })

  const next = (event: MouseEvent) => {
    event.stopPropagation()
    if (!loading && nextPage !== undefined) void load(nextPage)
  }
  const retry = (event: MouseEvent) => {
    event.stopPropagation()
    void load(page)
  }
</script>

<Dialog bind:open {title} layout="list" data-testid="widget-detail">
  <div class="flex min-w-0 flex-col gap-3 px-4 py-2 sm:px-6">
    {#if blocks.length}
      <BlockList {blocks} {locale} {strings} {messageId} tableLimit={Infinity} />
    {/if}
    {#if loading}
      <div data-testid="widget-detail-loading" class="flex flex-col gap-2" aria-busy="true">
        <Skeleton class="h-5 w-2/3" />
        <Skeleton class="h-5 w-full" />
        <Skeleton class="h-5 w-1/2" />
      </div>
    {/if}
    {#if failed}
      <div data-testid="widget-detail-error" role="alert" class="flex min-w-0 flex-wrap items-center justify-between gap-2 text-label-md text-error">
        <span class="min-w-0 break-words">{strings.failed}</span>
        <Button variant="text" size="sm" data-testid="widget-detail-retry" onclick={retry}>{strings.retry}</Button>
      </div>
    {/if}
  </div>
  {#snippet footer()}
    {#if nextPage !== undefined && !failed}
      <div class="flex justify-end px-4 py-3 sm:px-6">
        <Button variant="text" data-testid="widget-detail-next" disabled={loading} onclick={next}>{strings.next_page}</Button>
      </div>
    {/if}
  {/snippet}
</Dialog>
