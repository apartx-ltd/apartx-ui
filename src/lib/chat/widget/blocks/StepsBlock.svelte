<script lang="ts">
  import Progress from '../../../ui/display/Progress.svelte'
  import { cn } from '../../../ui/utils/cn'
  import { formatDate } from '../format'
  import type { StepsBlock } from '../types'

  let { block, locale = 'en' }: { block: StepsBlock, locale?: string } = $props()

  const dot: Record<string, string> = {
    pending: 'border-outline text-outline',
    active: 'border-primary bg-primary text-on-primary',
    done: 'border-primary bg-primary-container text-on-primary-container',
    failed: 'border-error bg-error-container text-on-error-container',
    delayed: 'border-tertiary bg-tertiary-container text-on-tertiary-container'
  }
  const glyph: Record<string, string> = { pending: '', active: 'M12 7v5l3 2', done: 'M7 12.5l3.2 3.2L17 9', failed: 'M8 8l8 8M16 8l-8 8', delayed: 'M12 7v6M12 16.5v.5' }
</script>

<div data-testid="widget-block-steps" data-key={block.key} class="flex min-w-0 flex-col gap-2">
  {#if block.progress !== undefined}
    <Progress value={block.progress} />
  {/if}
  <ol class="flex flex-col">
    {#each block.steps as step, i (i)}
      {@const time = step.at ?? step.eta}
      <li data-step data-state={step.state} class="flex min-w-0 gap-3">
        <div class="flex flex-col items-center">
          <span class={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2', dot[step.state])}>
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              {#if glyph[step.state]}<path d={glyph[step.state]} />{/if}
            </svg>
          </span>
          {#if i < block.steps.length - 1}<span class="min-h-3 w-px flex-1 bg-outline-variant"></span>{/if}
        </div>
        <div class="min-w-0 flex-1 pb-3">
          <div class={cn('break-words text-body-md', step.state === 'pending' && 'text-on-surface-variant', step.state === 'active' && 'font-semibold')}>{step.label}</div>
          {#if time}
            <div class="text-label-sm text-on-surface-variant">{formatDate(time, { locale, tz: block.tz })}</div>
          {/if}
        </div>
      </li>
    {/each}
  </ol>
</div>
