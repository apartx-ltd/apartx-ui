<script lang="ts">
  import { getWidgetChartOptional } from './chart-context'
  import { widgetStrings, type WidgetStrings } from './strings'
  import type { WidgetModel } from './model.svelte'
  import type { ChartBlock, WidgetBlock, UnknownBlock, WidgetHandlers } from './types'
  import TextBlock from './blocks/TextBlock.svelte'
  import RowsBlock from './blocks/RowsBlock.svelte'
  import TableBlock from './blocks/TableBlock.svelte'
  import StepsBlock from './blocks/StepsBlock.svelte'
  import MetricsBlock from './blocks/MetricsBlock.svelte'
  import FilesBlock from './blocks/FilesBlock.svelte'
  import CodeBlock from './blocks/CodeBlock.svelte'
  import PersonBlock from './blocks/PersonBlock.svelte'
  import MediaBlock from './blocks/MediaBlock.svelte'
  import MapBlock from './blocks/MapBlock.svelte'
  import ChoiceBlock from './blocks/ChoiceBlock.svelte'
  import FieldsBlock from './blocks/FieldsBlock.svelte'
  import UploadBlock from './blocks/UploadBlock.svelte'
  import SectionBlock from './blocks/SectionBlock.svelte'
  import AltBlock from './blocks/AltBlock.svelte'

  let { blocks, locale = 'en', strings = widgetStrings(), model = undefined, onOpen, nested = false, upload = undefined, messageId = undefined, tableLimit = 8 }: {
    blocks: (WidgetBlock | UnknownBlock)[]
    locale?: string
    strings?: WidgetStrings
    model?: WidgetModel | undefined
    onOpen?: (id: string) => void
    nested?: boolean
    upload?: WidgetHandlers['upload']
    messageId?: string
    tableLimit?: number
  } = $props()

  const ChartRenderer = getWidgetChartOptional()
</script>

<div data-testid="widget-blocks" data-nested={nested ? '' : undefined} class="flex min-w-0 flex-col gap-3">
  <!-- Keyed by position: keys come from the server and a duplicate must not throw. -->
  {#each blocks as block, i (i)}
    {#if block.type === 'text'}
      <TextBlock {block} />
    {:else if block.type === 'rows'}
      <RowsBlock {block} {locale} />
    {:else if block.type === 'table'}
      <TableBlock {block} {locale} {strings} {onOpen} limit={tableLimit} />
    {:else if block.type === 'steps'}
      <StepsBlock {block} {locale} />
    {:else if block.type === 'metrics'}
      <MetricsBlock {block} />
    {:else if block.type === 'files'}
      <FilesBlock {block} {locale} {strings} />
    {:else if block.type === 'code'}
      <CodeBlock {block} {strings} />
    {:else if block.type === 'person'}
      <PersonBlock {block} />
    {:else if block.type === 'media'}
      <MediaBlock {block} />
    {:else if block.type === 'map'}
      <MapBlock {block} {strings} />
    {:else if block.type === 'choice'}
      <ChoiceBlock {block} {locale} {strings} {model} />
    {:else if block.type === 'fields'}
      <FieldsBlock {block} {locale} {strings} {model} />
    {:else if block.type === 'upload'}
      <UploadBlock
        {block}
        {locale}
        {strings}
        {model}
        upload={upload && messageId ? (file, onProgress) => upload(file, { messageId, blockKey: block.key, onProgress }) : undefined}
      />
    {:else if block.type === 'section' && !nested}
      <SectionBlock {block} index={i} {locale} {strings} {model} {onOpen} {upload} {messageId} {tableLimit} />
    {:else if block.type === 'chart' && ChartRenderer}
      <ChartRenderer block={block as ChartBlock} {locale} />
    {:else}
      <AltBlock {block} />
    {/if}
  {/each}
</div>
