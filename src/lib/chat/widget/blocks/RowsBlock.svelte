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
    <div class={cn('flex min-w-0 items-baseline justify-between gap-3', row.total && 'font-semibold')} data-total={row.total ? '' : undefined}>
      <span class="min-w-[40%] shrink-0 text-on-surface-variant">{row.label}</span>
      <span class="min-w-0 break-words text-right">{formatValue(row.value, locale)}</span>
    </div>
  {/each}
</div>
