<script lang="ts">
  import Button from '../../ui/display/Button.svelte'
  import SplitButton from '../../ui/display/SplitButton.svelte'
  import { cn } from '../../ui/utils/cn'
  import { widgetStrings, type WidgetStrings } from './strings'
  import { missingInput, safeHref } from './helpers'
  import type { WidgetModel } from './model.svelte'
  import type { WidgetAction } from './types'

  let { actions, model, strings = widgetStrings(), onAction, locked = false }: {
    actions: WidgetAction[]
    model: WidgetModel
    strings?: WidgetStrings
    onAction: (action: WidgetAction, option?: string) => void
    /** Submit actions can't be pressed now: the view is processing, there are no handlers or the timer ran out. */
    locked?: boolean
  } = $props()

  const look = {
    primary: { variant: 'filled', color: 'primary' },
    secondary: { variant: 'outlined', color: 'primary' },
    danger: { variant: 'filled', color: 'error' },
    ghost: { variant: 'text', color: 'primary' }
  } as const

  // Ghost goes last: on a narrow screen the buttons stack and the least important one ends the column.
  const ordered = $derived([...actions.filter((a) => a.style !== 'ghost'), ...actions.filter((a) => a.style === 'ghost')])

  let chosen = $state<Record<string, string>>({})

  // The server checks the whole input on every submit, so a missing required value blocks all of them.
  const incomplete = $derived(missingInput(model.view, model.input).length > 0)

  const isDisabled = (action: WidgetAction) =>
    !!action.disabled || (action.kind === 'submit' && (locked || model.pending !== null || model.busy || incomplete))

  const press = (event: MouseEvent, action: WidgetAction, option?: string) => {
    event.stopPropagation()
    onAction(action, option)
  }

  // Labels wrap instead of being cut; the fixed height of Button gives way to the text.
  const sizing = 'h-auto min-h-10 w-full py-2 whitespace-normal break-words text-center sm:w-auto'
  const linkLook = {
    primary: 'bg-primary text-on-primary',
    secondary: 'border border-outline text-primary hover:bg-primary/8',
    danger: 'bg-error text-on-error',
    ghost: 'text-primary hover:bg-primary/8'
  } as const
</script>

{#if ordered.length > 0}
  <div data-testid="widget-actions" class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
    <!-- Keyed by position: ids come from the server and a duplicate must not throw. -->
    {#each ordered as action, i (i)}
      {#if action.kind === 'link'}
        <!-- A disabled link has no href, so it is neither clickable nor reachable by keyboard. -->
        <a
          href={action.disabled ? undefined : safeHref(action.url)}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="widget-action"
          data-action-id={action.id}
          data-kind={action.kind}
          data-style={action.style}
          aria-disabled={action.disabled ? 'true' : undefined}
          class={cn(
            'inline-flex items-center justify-center rounded-full px-6 text-label-lg font-medium',
            sizing,
            linkLook[action.style],
            action.disabled && 'pointer-events-none opacity-38'
          )}
          onclick={(event) => event.stopPropagation()}
        >{action.label}</a>
      {:else if action.options && action.options.length > 1}
        <SplitButton
          options={action.options.map((o) => ({ value: o.id, label: o.label }))}
          bind:value={chosen[action.id]}
          variant={look[action.style].variant}
          color={look[action.style].color}
          loading={model.pending === action.id}
          disabled={isDisabled(action)}
          menuLabel={action.label}
          data-testid="widget-action"
          data-action-id={action.id}
          data-kind={action.kind}
          data-style={action.style}
          class="w-full sm:w-auto"
          onclick={(event: MouseEvent, value: string) => press(event, action, value)}
        />
      {:else}
        <Button
          variant={look[action.style].variant}
          color={look[action.style].color}
          loading={model.pending === action.id}
          disabled={isDisabled(action)}
          data-testid="widget-action"
          data-action-id={action.id}
          data-kind={action.kind}
          data-style={action.style}
          class={sizing}
          onclick={(event: MouseEvent) => press(event, action, action.options?.length === 1 ? action.options[0].id : undefined)}
        >{action.label}</Button>
      {/if}
    {/each}
  </div>
{/if}
