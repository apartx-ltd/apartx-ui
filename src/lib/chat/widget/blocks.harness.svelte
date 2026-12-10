<script lang="ts">
  import BlockList from './BlockList.svelte'
  import type { WidgetBlock, UnknownBlock } from './types'

  let { blocks, locale = 'en', onOpen = undefined }: {
    blocks: (WidgetBlock | UnknownBlock)[]
    locale?: string
    onOpen?: (id: string) => void
  } = $props()
</script>

<div data-testid="host-row">
  <BlockList {blocks} {locale} model={undefined} {onOpen} />
</div>
