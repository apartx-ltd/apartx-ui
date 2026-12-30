<script lang="ts">
  import Fa from 'svelte-fa'
  import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons'
  import Chip from '../../../ui/display/Chip.svelte'
  import Image from '../../../ui/display/Image.svelte'
  import { cn } from '../../../ui/utils/cn'
  import { prefersReducedMotion } from '../../../ui/utils/motion'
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
    // The carousel brings the tile in by itself (below); the browser's own focus scroll could move the chat too.
    optionElements().find((el) => el.dataset.optionId === next.id)?.focus({ preventScroll: variant === 'carousel' })
  }

  // ── Carousel strip ─────────────────────────────────────────────────────────
  // The strip only ever scrolls itself, sideways: scrollIntoView would move the chat as well.

  /** Width of the edge fade; `scroll-px-6` and the mask below repeat it, so a snapped tile rests clear of the fade. */
  const FADE = 24
  let moreStart = $state(false)
  let moreEnd = $state(false)
  let width = 0
  /** The selected tile while it is in view: a resize (or a first layout after a hidden mount) keeps it there. */
  let held: string | undefined
  /** The selection the strip has already followed. */
  let shown: string[] | undefined

  const optionElements = () => Array.from(group?.querySelectorAll<HTMLElement>('[data-option-id]') ?? [])
  const hasImages = $derived(block.options.some((o) => o.imageUrl))
  // A mask, not an overlay in the surface colour: the card is drawn on several surfaces (bubble, frame, dialog).
  const fade = $derived(
    moreStart && moreEnd
      ? '[-webkit-mask-image:linear-gradient(to_right,transparent,black_24px,black_calc(100%-24px),transparent)] [mask-image:linear-gradient(to_right,transparent,black_24px,black_calc(100%-24px),transparent)]'
      : moreStart
        ? '[-webkit-mask-image:linear-gradient(to_right,transparent,black_24px)] [mask-image:linear-gradient(to_right,transparent,black_24px)]'
        : moreEnd
          ? '[-webkit-mask-image:linear-gradient(to_left,transparent,black_24px)] [mask-image:linear-gradient(to_left,transparent,black_24px)]'
          : undefined
  )

  /** The whole tile is on screen, clear of the fades. */
  const isWhole = (strip: HTMLElement, tile: HTMLElement) => {
    const start = strip.scrollLeft
    const end = start + strip.clientWidth
    const right = tile.offsetLeft + tile.offsetWidth
    return (start <= 1 || tile.offsetLeft >= start + FADE - 1) && (end >= strip.scrollWidth - 1 || right <= end - FADE + 1)
  }

  const measure = () => {
    if (!group) return
    // Checked here and not only in the observer: after a resize the browser snaps first, and that scroll comes earlier.
    if (group.clientWidth !== width) {
      width = group.clientWidth
      if (held !== undefined) reveal(held, false)
    }
    moreStart = group.scrollLeft > 1
    moreEnd = group.scrollLeft + group.clientWidth < group.scrollWidth - 1
    const id = block.options.find(isSelected)?.id
    const tile = optionElements().find((el) => el.dataset.optionId === id)
    held = tile && isWhole(group, tile) ? id : undefined
  }

  const smooth = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth')

  /** Scrolls the strip the shortest way that shows the whole tile. */
  const reveal = (id: string, animated: boolean) => {
    const tiles = optionElements()
    const tile = tiles.find((el) => el.dataset.optionId === id)
    if (!group || !tile || isWhole(group, tile)) return
    const visible = group.clientWidth
    const right = tile.offsetLeft + tile.offsetWidth
    // Stop only where the strip snaps (a tile's start): any other position would snap back and may cut the tile.
    const stops = tiles.map((el) => el.offsetLeft - FADE).filter((left) => left + visible - FADE >= right)
    const left = Math.max(0, Math.min(tile.offsetLeft - FADE, group.scrollWidth - visible, ...stops))
    group.scrollTo({ left, behavior: animated ? smooth() : 'auto' })
  }

  $effect(() => {
    const strip = group
    if (variant !== 'carousel' || !strip) return
    void block.options
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(strip)
    return () => observer.disconnect()
  })

  // Follows what was newly selected: at once on mount, smoothly later. The same selection coming back in a newer
  // view, or an unpicked tile, leaves the strip where the reader put it.
  $effect(() => {
    if (variant !== 'carousel' || !group) return
    const before = shown
    shown = [...value]
    const added = block.options.find((o) => isSelected(o) && !before?.includes(o.id))
    if (added) reveal(added.id, before !== undefined)
  })

  const page = (event: MouseEvent, direction: 1 | -1) => {
    event.stopPropagation()
    const [first, second] = optionElements()
    if (!group || !first) return
    const step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth
    group.scrollBy({ left: direction * step, behavior: smooth() })
  }

  const aria = (option: ChoiceOption) =>
    block.multi ? { role: undefined, 'aria-pressed': isSelected(option) } : { role: 'radio', 'aria-checked': isSelected(option) }

  const click = (event: MouseEvent, option: ChoiceOption) => {
    event.stopPropagation()
    pick(option)
  }
</script>

{#snippet arrow(direction: 1 | -1)}
  <!-- For the mouse only: the keyboard walks the tiles and the strip follows. The press must not take the focus. -->
  <button
    type="button"
    tabindex="-1"
    aria-hidden="true"
    data-testid={direction === 1 ? 'widget-choice-next' : 'widget-choice-prev'}
    class={cn(
      'absolute hidden h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-outline-variant bg-surface-container-high text-on-surface shadow-level-2 [@media(hover:hover)_and_(pointer:fine)]:flex',
      direction === 1 ? 'right-0' : 'left-0',
      // Beside the pictures (their middle: a 4:3 picture in a 176px tile), clear of the captions.
      hasImages ? 'top-[66px]' : 'top-1/2'
    )}
    onmousedown={(event) => event.preventDefault()}
    onclick={(event) => page(event, direction)}
  >
    <Fa icon={direction === 1 ? faChevronRight : faChevronLeft} size="sm" />
  </button>
{/snippet}

<div data-testid="widget-block-choice" data-key={block.key} data-variant={variant} class="relative flex min-w-0 flex-col gap-2">
  <div
    bind:this={group}
    onscroll={variant === 'carousel' ? measure : undefined}
    data-more-start={moreStart ? 'true' : undefined}
    data-more-end={moreEnd ? 'true' : undefined}
    role={block.multi ? 'group' : 'radiogroup'}
    aria-label={block.alt}
    data-testid={variant === 'carousel' ? 'widget-choice-carousel' : undefined}
    class={cn(
      variant === 'chips' && 'flex flex-wrap gap-2',
      variant === 'list' && 'flex flex-col gap-2',
      variant === 'carousel' && 'relative flex snap-x snap-mandatory scroll-px-6 gap-3 overflow-x-auto pb-2',
      variant === 'carousel' && fade
    )}
  >
    {#each block.options as option, i (i)}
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
  {#if moreStart}{@render arrow(-1)}{/if}
  {#if moreEnd}{@render arrow(1)}{/if}
  {#if error}
    <p role="alert" data-testid="widget-block-error" class="break-words text-label-md text-error">{error}</p>
  {/if}
</div>
