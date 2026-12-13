<script lang="ts">
  import MapConfig from '../../maps/MapConfig.svelte'
  import BlockList from './BlockList.svelte'
  import type { WidgetBlock, UnknownBlock } from './types'

  let { blocks, mapConfig = undefined }: {
    blocks: (WidgetBlock | UnknownBlock)[]
    mapConfig?: { provider: 'google' | 'yandex', apiKey?: string, staticApiKey?: string }
  } = $props()
</script>

{#if mapConfig}
  <MapConfig {...mapConfig}>
    <BlockList {blocks} model={undefined} />
  </MapConfig>
{:else}
  <BlockList {blocks} model={undefined} />
{/if}
