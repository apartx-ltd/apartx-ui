<script lang="ts">
  import Separator from '../../../ui/display/Separator.svelte'
  import { cn } from '../../../ui/utils/cn'
  import { formatValue } from '../format'
  import type { RowsBlock } from '../types'

  let { block, locale = 'en' }: { block: RowsBlock, locale?: string } = $props()
</script>

<div data-testid="widget-block-rows" data-key={block.key} class="flex min-w-0 flex-col gap-2 text-body-md">
  {#each block.rows as row, i (i)}
    {#if row.total}<Separator />{/if}
    <!-- The label keeps at least 40% and wraps; the value is never split while it fits the card's width: when it
         does not fit beside the label, it moves to its own line on the right instead of breaking inside the amount. -->
    <div class={cn('flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5', row.total && 'font-semibold')} data-total={row.total ? '' : undefined}>
      <span class="min-w-[40%] flex-1 break-words text-on-surface-variant">{row.label}</span>
      <span class="ml-auto max-w-full break-words text-right">{formatValue(row.value, locale)}</span>
    </div>
  {/each}
</div>
