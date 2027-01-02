<script lang="ts">
  import { untrack } from 'svelte'
  import BlockList from './BlockList.svelte'
  import { setWidgetChart, type WidgetChart } from './chart-context'
  import type { WidgetBlock, UnknownBlock } from './types'

  let { blocks, chart = undefined, locale = 'en' }: {
    blocks: (WidgetBlock | UnknownBlock)[]
    chart?: WidgetChart
    locale?: string
  } = $props()

  const plugged = untrack(() => chart)
  if (plugged) setWidgetChart(plugged)
</script>

<BlockList {blocks} {locale} model={undefined} />
