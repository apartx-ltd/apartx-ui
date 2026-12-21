<script lang="ts">
  import BlockList from './BlockList.svelte'
  import type { WidgetBlock, UnknownBlock } from './types'

  let { blocks, locale = 'en', onOpen = undefined, tableLimit = undefined }: {
    blocks: (WidgetBlock | UnknownBlock)[]
    locale?: string
    onOpen?: (id: string) => void
    tableLimit?: number
  } = $props()
</script>

<div data-testid="host-row">
  <BlockList {blocks} {locale} model={undefined} {onOpen} {...(tableLimit === undefined ? {} : { tableLimit })} />
</div>
