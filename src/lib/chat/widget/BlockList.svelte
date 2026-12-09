<script lang="ts">
  import { widgetStrings, type WidgetStrings } from './strings'
  import type { WidgetModel } from './model.svelte'
  import type { WidgetBlock, UnknownBlock } from './types'
  import TextBlock from './blocks/TextBlock.svelte'
  import RowsBlock from './blocks/RowsBlock.svelte'
  import TableBlock from './blocks/TableBlock.svelte'
  import StepsBlock from './blocks/StepsBlock.svelte'
  import MetricsBlock from './blocks/MetricsBlock.svelte'
  import FilesBlock from './blocks/FilesBlock.svelte'
  import CodeBlock from './blocks/CodeBlock.svelte'
  import PersonBlock from './blocks/PersonBlock.svelte'
  import MediaBlock from './blocks/MediaBlock.svelte'
  import ChoiceBlock from './blocks/ChoiceBlock.svelte'
  import FieldsBlock from './blocks/FieldsBlock.svelte'
  import AltBlock from './blocks/AltBlock.svelte'

  let { blocks, locale = 'en', strings = widgetStrings(), model = undefined, onOpen, nested = false }: {
    blocks: (WidgetBlock | UnknownBlock)[]
    locale?: string
    strings?: WidgetStrings
    model?: WidgetModel | undefined
    onOpen?: (id: string) => void
    nested?: boolean
  } = $props()
</script>

<div data-testid="widget-blocks" data-nested={nested ? '' : undefined} class="flex min-w-0 flex-col gap-3">
  {#each blocks as block, i (block.key ?? i)}
    {#if block.type === 'text'}
      <TextBlock {block} />
    {:else if block.type === 'rows'}
      <RowsBlock {block} {locale} />
    {:else if block.type === 'table'}
      <TableBlock {block} {locale} {strings} {onOpen} />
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
    {:else if block.type === 'choice'}
      <ChoiceBlock {block} {locale} {strings} {model} />
    {:else if block.type === 'fields'}
      <FieldsBlock {block} {locale} {model} />
    {:else}
      <AltBlock {block} />
    {/if}
  {/each}
</div>
