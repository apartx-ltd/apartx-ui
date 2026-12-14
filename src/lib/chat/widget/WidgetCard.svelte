<script lang="ts">
  import Fa from 'svelte-fa'
  import {
    faCheck, faChevronDown, faChevronUp, faCircleCheck, faCircleInfo, faCircleXmark, faClock, faTriangleExclamation, faXmark
  } from '@fortawesome/free-solid-svg-icons'
  import Badge from '../../ui/display/Badge.svelte'
  import Button from '../../ui/display/Button.svelte'
  import { cn } from '../../ui/utils/cn'
  import BlockList from './BlockList.svelte'
  import WidgetActions from './WidgetActions.svelte'
  import { remaining, nextTick } from './timer'
  import { visibleActions, widgetTitle } from './helpers'
  import { widgetStrings, type WidgetStrings } from './strings'
  import { localizeView } from './localize'
  import { chatT } from '../i18n'
  import type { WidgetModel } from './model.svelte'
  import type { WidgetAction, WidgetHandlers, WidgetTone } from './types'

  let {
    model, locale = 'en', strings: stringsProp = undefined, onAction, onOpen = undefined, canSubmit = true, canRoute = false,
    upload = undefined, messageId = undefined, frameless = false
  }: {
    model: WidgetModel
    locale?: string
    strings?: WidgetStrings
    onAction: (action: WidgetAction, option?: string) => void
    /** Present when the view can open a detail view: `open` actions and the table's "more" show only then. */
    onOpen?: (id: string) => void
    /** False without handlers: the view is drawn, submit buttons stay disabled. */
    canSubmit?: boolean
    canRoute?: boolean
    upload?: WidgetHandlers['upload']
    messageId?: string
    /** The card sits inside a frame of its own (a feed bubble): no border, background or outer padding. */
    frameless?: boolean
  } = $props()

  // Translated for the client's language and redone when it changes; the model stays on the raw view, so the input,
  // block keys and the draft never depend on the translation.
  const view = $derived.by(() => {
    locale
    return localizeView(model.view, chatT)
  })
  const strings = $derived.by(() => {
    locale
    return stringsProp ?? widgetStrings()
  })
  const working = $derived(view.state === 'processing' || model.pending !== null)

  // Badge variants are the primitive's; the view's tones map onto them:
  // default → default (primary), success → success, warning → warning, danger → error,
  // neutral → outline, solid → secondary (a filled, quieter colour than primary).
  const badgeVariant: Record<WidgetTone, string> = {
    default: 'default', success: 'success', warning: 'warning', danger: 'error', neutral: 'outline', solid: 'secondary'
  }

  // An unparseable `until` is no timer at all: neither shown nor locking submit.
  const until = $derived(view.timer && !Number.isNaN(Date.parse(view.timer.until)) ? Date.parse(view.timer.until) : null)
  let now = $state(Date.now())
  $effect(() => {
    if (until === null) return
    const deadline = until
    let handle: ReturnType<typeof setTimeout> | undefined
    // The tick keeps its own clock: the effect never reads the `now` it writes.
    const tick = () => {
      const t = Date.now()
      now = t
      const left = deadline - t
      if (left > 0) handle = setTimeout(tick, nextTick(left))
    }
    tick()
    return () => clearTimeout(handle)
  })
  const left = $derived(view.timer && until !== null ? remaining(view.timer.until, now, locale) : null)
  // The kit never changes the state itself (final states come from the server), it only dims submit once the time is up.
  const timedOut = $derived(until !== null && left === null)

  const visible = $derived(visibleActions(view.actions, { state: view.state, outdated: model.outdated, canOpen: !!onOpen, canRoute }))
  const locked = $derived(!canSubmit || view.state === 'processing' || timedOut)

  const resultLook = {
    success: { icon: faCircleCheck, cls: 'text-success' },
    warning: { icon: faTriangleExclamation, cls: 'text-warning' },
    danger: { icon: faCircleXmark, cls: 'text-error' }
  } as const
  const itemIcon = { done: faCheck, pending: faClock, failed: faXmark } as const

  // In the model, like a section's: a remount of the row (resize, list recycling) keeps the line open.
  const lineOpen = $derived(model.expanded.line ?? false)

  const retry = (event: MouseEvent) => {
    event.stopPropagation()
    void model.retry()
  }
  const toggleLine = (event: MouseEvent) => {
    event.stopPropagation()
    model.setExpanded('line', !lineOpen)
  }
</script>

{#snippet body()}
  {#if view.blocks.length > 0}
    <!-- `inert` needs Chrome 102; pointer-events-none keeps older WebViews from pressing through. -->
    <div data-testid="widget-body" inert={working} aria-disabled={working ? 'true' : undefined} class={cn('min-w-0', working && 'pointer-events-none opacity-60')}>
      <BlockList blocks={view.blocks} {locale} {strings} {model} {onOpen} {upload} {messageId} />
    </div>
  {/if}
{/snippet}

{#snippet tail()}
  {#if view.timer && left}
    <div data-testid="widget-timer" class="flex items-center gap-2 text-label-md text-on-surface-variant">
      <Fa icon={faClock} class="shrink-0" />
      {#if view.timer.label}<span class="min-w-0 break-words">{view.timer.label}</span>{/if}
      <span class="font-medium tabular-nums text-on-surface">{left}</span>
    </div>
  {/if}
  {#if view.result}
    {@const look = view.result.tone ? resultLook[view.result.tone] : { icon: faCircleInfo, cls: 'text-on-surface-variant' }}
    <div data-testid="widget-result" role="status" data-tone={view.result.tone ?? 'default'} class="flex min-w-0 flex-col gap-1 text-body-md">
      <div class="flex min-w-0 items-start gap-2">
        <Fa icon={look.icon} class={cn('mt-0.5 shrink-0', look.cls)} />
        <span class="min-w-0 break-words font-medium">{view.result.text}</span>
      </div>
      {#if view.result.items?.length}
        <ul class="flex flex-col gap-1 pl-6 text-label-md text-on-surface-variant">
          {#each view.result.items as item, i (i)}
            <li data-state={item.state} class="flex min-w-0 items-start gap-2">
              <Fa icon={itemIcon[item.state]} class={cn('mt-0.5 shrink-0', item.state === 'failed' && 'text-error', item.state === 'done' && 'text-success')} />
              <span class="min-w-0 break-words">{item.label}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
  {#if model.outdated}
    <p data-testid="widget-update-app" class="break-words text-label-md text-on-surface-variant">{strings.update_app}</p>
  {/if}
  {#if model.failed}
    <div data-testid="widget-failed" role="alert" class="flex min-w-0 flex-wrap items-center justify-between gap-2 text-label-md text-error">
      <span class="min-w-0 break-words">{strings.failed}</span>
      <Button variant="text" size="sm" data-testid="widget-retry" disabled={model.pending !== null} onclick={retry}>{strings.retry}</Button>
    </div>
  {/if}
  <WidgetActions actions={visible} {model} {strings} {onAction} {locked} />
{/snippet}

{#if view.layout === 'line'}
  <div
    data-testid="widget"
    data-layout="line"
    data-state={view.state}
    data-version={view.version}
    data-name={view.name}
    aria-busy={model.pending !== null ? 'true' : undefined}
    class="flex w-full justify-center"
  >
    <div data-testid="widget-line" class="flex min-w-0 max-w-full flex-col gap-3 rounded-2xl bg-surface-container px-3 py-1.5 text-label-md text-on-surface-variant">
      <button
        type="button"
        data-testid="widget-line-toggle"
        aria-expanded={lineOpen}
        class="flex min-w-0 cursor-pointer items-center justify-center gap-2 text-center"
        onclick={toggleLine}
      >
        <span class="min-w-0 break-words">
          {widgetTitle(view)}{#if view.header?.subtitle}<span class="opacity-75"> · {view.header.subtitle}</span>{/if}
        </span>
        <Fa icon={lineOpen ? faChevronUp : faChevronDown} class="shrink-0" />
      </button>
      {#if lineOpen}
        <div class="flex min-w-0 flex-col gap-3 pb-1.5 text-on-surface">
          {@render body()}
          {@render tail()}
        </div>
      {/if}
    </div>
  </div>
{:else}
  <div
    data-testid="widget"
    data-layout="card"
    data-state={view.state}
    data-version={view.version}
    data-name={view.name}
    data-frameless={frameless ? 'true' : undefined}
    aria-busy={model.pending !== null ? 'true' : undefined}
    class={cn('flex w-full min-w-0 flex-col gap-3 text-on-surface', frameless ? 'p-1' : 'rounded-2xl border border-outline-variant bg-surface p-4')}
  >
    {#if view.provenance === 'agent'}
      <p data-testid="widget-provenance" class="text-label-sm text-on-surface-variant">{strings.from_agent}</p>
    {/if}
    {#if view.header}
      <!-- header.icon is not rendered yet: it is a free server string and the kit has no icon-name registry. -->
      <div data-testid="widget-header" class="flex min-w-0 items-start justify-between gap-3">
        <div class="flex min-w-0 flex-col gap-0.5">
          <h3 class="break-words text-title-md text-on-surface">{view.header.title}</h3>
          {#if view.header.subtitle}
            <p class="break-words text-body-md text-on-surface-variant">{view.header.subtitle}</p>
          {/if}
        </div>
        {#if view.header.badge}
          <Badge variant={badgeVariant[view.header.badge.tone] ?? 'default'} data-testid="widget-badge" data-tone={view.header.badge.tone} class="shrink-0">
            {view.header.badge.text}
          </Badge>
        {/if}
      </div>
    {/if}
    {@render body()}
    {@render tail()}
  </div>
{/if}
