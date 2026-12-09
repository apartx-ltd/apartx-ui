<script lang="ts">
  import Button from '../../../ui/display/Button.svelte'
  import { cn } from '../../../ui/utils/cn'
  import { formatValue } from '../format'
  import { showMore, widgetStrings, type WidgetStrings } from '../strings'
  import type { TableBlock } from '../types'

  let { block, locale = 'en', strings = widgetStrings(), onOpen }: {
    block: TableBlock
    locale?: string
    strings?: WidgetStrings
    onOpen?: (id: string) => void
  } = $props()

  const align = (end: boolean | undefined) => (end ? 'text-right' : 'text-left')
</script>

<div data-testid="widget-block-table" data-key={block.key} class="flex min-w-0 flex-col gap-2">
  <div class="max-w-full overflow-x-auto">
    <table class="w-full text-body-md">
      <thead>
        <tr class="border-b border-outline-variant text-on-surface-variant">
          {#each block.columns as column (column.key)}
            <th class={cn('whitespace-nowrap px-2 py-1 font-medium', align(column.align === 'end'))}>{column.label}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each block.rows.slice(0, 8) as row, i (i)}
          <tr class="border-b border-outline-variant/50">
            {#each block.columns as column (column.key)}
              <td class={cn('px-2 py-1 align-top', align(column.align === 'end'))}>
                {row[column.key] === undefined ? '' : formatValue(row[column.key], locale)}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if block.more && onOpen}
    {@const more = block.more}
    <Button
      variant="text"
      size="sm"
      class="self-start"
      data-testid="widget-table-more"
      onclick={(event: MouseEvent) => { event.stopPropagation(); onOpen?.(more.actionId) }}
    >{showMore(strings, more.count)}</Button>
  {/if}
</div>
