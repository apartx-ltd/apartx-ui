<script lang="ts">
  import Chip from '../../../ui/display/Chip.svelte'
  import Image from '../../../ui/display/Image.svelte'
  import { cn } from '../../../ui/utils/cn'
  import { formatMoney } from '../format'
  import { widgetStrings, type WidgetStrings } from '../strings'
  import type { WidgetModel } from '../model.svelte'
  import type { ChoiceBlock, ChoiceOption } from '../types'
  import BlockList from '../BlockList.svelte'

  let { block, locale = 'en', strings = widgetStrings(), model = undefined }: {
    block: ChoiceBlock
    locale?: string
    strings?: WidgetStrings
    model?: WidgetModel | undefined
  } = $props()

  let group = $state<HTMLElement>()

  const variant = $derived(block.variant ?? 'chips')
  const value = $derived<string[]>(model ? ((model.input[block.key] as string[] | undefined) ?? []) : (block.selected ?? []))
  const locked = $derived(!model || !!block.readonly)
  const error = $derived(model?.errors[block.key])
  const full = $derived(!!block.multi && block.max !== undefined && value.length >= block.max)
  const canClear = $derived(block.min === 0)

  const isSelected = (option: ChoiceOption) => value.includes(option.id)
  const isDisabled = (option: ChoiceOption) =>
    locked || !!option.disabled || (full && !isSelected(option))

  const pick = (option: ChoiceOption) => {
    if (isDisabled(option) && !(block.multi && isSelected(option) && !locked && !option.disabled)) return
    if (block.multi) {
      model?.setValue(block.key, isSelected(option) ? value.filter((id) => id !== option.id) : [...value, option.id])
      return
    }
    if (isSelected(option)) {
      if (canClear) model?.setValue(block.key, [])
      return
    }
    model?.setValue(block.key, [option.id])
  }

  // Roving tabindex for the single-choice radiogroup: the tab stop is the selected option, else the first enabled one.
  const tabStop = $derived(
    block.options.find((o) => isSelected(o) && !isDisabled(o))?.id ?? block.options.find((o) => !isDisabled(o))?.id
  )
  const tabindex = (option: ChoiceOption) => (block.multi || option.id === tabStop ? 0 : -1)

  const onKeydown = (event: KeyboardEvent, option: ChoiceOption) => {
    if (block.multi || locked) return
    const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    event.stopPropagation()
    const enabled = block.options.filter((o) => !o.disabled)
    if (enabled.length === 0) return
    const from = enabled.findIndex((o) => o.id === option.id)
    const next = enabled[(from + step + enabled.length) % enabled.length]
    model?.setValue(block.key, [next.id])
    Array.from(group?.querySelectorAll<HTMLElement>('[data-option-id]') ?? []).find((el) => el.dataset.optionId === next.id)?.focus()
  }

  const aria = (option: ChoiceOption) =>
    block.multi ? { role: undefined, 'aria-pressed': isSelected(option) } : { role: 'radio', 'aria-checked': isSelected(option) }

  const click = (event: MouseEvent, option: ChoiceOption) => {
    event.stopPropagation()
    pick(option)
  }
</script>

<div data-testid="widget-block-choice" data-key={block.key} data-variant={variant} class="flex min-w-0 flex-col gap-2">
  <div
    bind:this={group}
    role={block.multi ? 'group' : 'radiogroup'}
    aria-label={block.alt}
    data-testid={variant === 'carousel' ? 'widget-choice-carousel' : undefined}
    class={cn(
      variant === 'chips' && 'flex flex-wrap gap-2',
      variant === 'list' && 'flex flex-col gap-2',
      variant === 'carousel' && 'flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2'
    )}
  >
    {#each block.options as option (option.id)}
      {#if variant === 'chips'}
        <Chip
          selected={isSelected(option)}
          disabled={isDisabled(option)}
          tabindex={tabindex(option)}
          data-testid="widget-choice-option"
          data-option-id={option.id}
          class={cn('max-w-full', isDisabled(option) && !isSelected(option) && 'cursor-not-allowed opacity-50')}
          {...aria(option)}
          onclick={(event: MouseEvent) => click(event, option)}
          onkeydown={(event: KeyboardEvent) => onKeydown(event, option)}
        >
          <span class="min-w-0 break-words">{option.label}</span>
        </Chip>
      {:else if variant === 'list'}
        <div class="flex min-w-0 flex-col gap-2">
          <button
            type="button"
            disabled={isDisabled(option)}
            tabindex={tabindex(option)}
            data-testid="widget-choice-option"
            data-option-id={option.id}
            {...aria(option)}
            class={cn(
              'flex w-full min-w-0 items-start justify-between gap-3 rounded-md border p-3 text-left transition-colors',
              isSelected(option) ? 'border-primary bg-secondary-container text-on-secondary-container' : 'border-outline text-on-surface hover:bg-on-surface/8',
              isDisabled(option) ? 'cursor-not-allowed' : 'cursor-pointer',
              isDisabled(option) && !isSelected(option) && 'opacity-50'
            )}
            onclick={(event) => click(event, option)}
            onkeydown={(event) => onKeydown(event, option)}
          >
            <span class="flex min-w-0 flex-col">
              <span class="break-words text-body-md font-medium">{option.label}</span>
              {#if option.description}<span class="break-words text-label-md text-on-surface-variant">{option.description}</span>{/if}
            </span>
            {#if option.price}<span class="shrink-0 text-body-md">{formatMoney(option.price, locale)}</span>{/if}
          </button>
          {#if isSelected(option) && option.blocks?.length}
            <div data-testid="widget-choice-nested" class="min-w-0 pl-3">
              <BlockList blocks={option.blocks} {locale} {strings} nested />
            </div>
          {/if}
        </div>
      {:else}
        <button
          type="button"
          disabled={isDisabled(option)}
          tabindex={tabindex(option)}
          data-testid="widget-choice-option"
          data-option-id={option.id}
          {...aria(option)}
          class={cn(
            'flex w-44 shrink-0 snap-start flex-col overflow-hidden rounded-md border text-left transition-colors',
            isSelected(option) ? 'border-primary bg-secondary-container text-on-secondary-container' : 'border-outline text-on-surface hover:bg-on-surface/8',
            isDisabled(option) ? 'cursor-not-allowed' : 'cursor-pointer',
            isDisabled(option) && !isSelected(option) && 'opacity-50'
          )}
          onclick={(event) => click(event, option)}
          onkeydown={(event) => onKeydown(event, option)}
        >
          {#if option.imageUrl}<Image src={option.imageUrl} alt={option.label} ratio={4 / 3} class="w-full" />{/if}
          <span class="flex min-w-0 flex-col gap-0.5 p-2">
            <span class="break-words text-body-md font-medium">{option.label}</span>
            {#if option.description}<span class="break-words text-label-sm text-on-surface-variant">{option.description}</span>{/if}
            {#if option.price}<span class="text-body-md">{formatMoney(option.price, locale)}</span>{/if}
          </span>
        </button>
      {/if}
    {/each}
  </div>
  {#if error}
    <p role="alert" data-testid="widget-block-error" class="break-words text-label-md text-error">{error}</p>
  {/if}
</div>
