<script lang="ts">
  import { untrack } from 'svelte'
  import { ConfirmDialog } from '../../ui/overlays/confirm.svelte'
  import WidgetCard from './WidgetCard.svelte'
  import WidgetDetail from './WidgetDetail.svelte'
  import { isLiveWidgetModel, widgetModel } from './model.svelte'
  import { widgetStrings, type WidgetStrings } from './strings'
  import type { WidgetAction, WidgetHandlers, WidgetViewData } from './types'

  /** A widget message: independent of the feed, works on any page. */
  let { messageId, view, handlers = undefined, locale = 'en', strings: stringsProp = undefined, onOpen = undefined, frameless = false }: {
    messageId: string
    view: WidgetViewData
    handlers?: WidgetHandlers
    locale?: string
    strings?: WidgetStrings
    /** Opens the detail view of an `open` action or a table's "more" by its id. */
    onOpen?: (id: string) => void
    /** A card inside a frame of its own (a feed bubble) drops its border, background and outer padding. */
    frameless?: boolean
  } = $props()

  // Kit strings follow the language; ones passed by the host win.
  const strings = $derived.by(() => {
    locale
    return stringsProp ?? widgetStrings()
  })

  // The getter reads this view's current `handlers` prop. widgetModel() hands it to the shared model on every call,
  // so the model of a messageId always asks the latest mounted view — a remount with handlers revives a model
  // first made without them, and a host swapping the handlers object is picked up.
  const handlersNow = () => handlers

  let boundId = untrack(() => messageId)
  let model = $state.raw(untrack(() => widgetModel(messageId, view, handlersNow)))

  // A newer `view` prop is synced into the model (older ones are ignored there); a new messageId switches models,
  // and so does a dropped model (resetWidgetModels on a viewer change): the fresh one starts from this view.
  $effect.pre(() => {
    const id = messageId
    const next = view
    untrack(() => {
      if (id !== boundId || !isLiveWidgetModel(id, model)) {
        boundId = id
        model = widgetModel(id, next, handlersNow)
        return
      }
      model.sync(next)
    })
  })

  let detailId = $state<string | undefined>(undefined)
  let detailOpen = $state(false)
  // With a detail handler the view opens the dialog itself (onOpen is only a notification).
  const open = $derived(
    onOpen || handlers?.detail
      ? (id: string) => {
          onOpen?.(id)
          if (!handlers?.detail) return
          detailId = id
          detailOpen = true
        }
      : undefined
  )

  async function onAction(action: WidgetAction, option?: string) {
    if (action.kind === 'open') {
      open?.(action.id)
      return
    }
    if (action.kind === 'route') {
      if (action.route) handlers?.route?.(action.route, { _id: messageId })
      return
    }
    if (action.kind !== 'submit' || !handlers || model.pending !== null) return
    if (action.confirm) {
      const ok = await ConfirmDialog.open({
        title: action.confirm.title,
        text: action.confirm.body,
        confirmText: action.label,
        cancelText: strings.cancel
      })
      if (!ok) return
    }
    await model.press(action, option)
  }
</script>

<WidgetCard
  {model}
  {locale}
  {strings}
  {onAction}
  onOpen={open}
  canSubmit={!!handlers}
  canRoute={!!handlers?.route}
  upload={handlers?.upload}
  {messageId}
  {frameless}
/>

{#if handlers?.detail && detailId}
  <WidgetDetail {messageId} id={detailId} {handlers} {locale} {strings} bind:open={detailOpen} />
{/if}
