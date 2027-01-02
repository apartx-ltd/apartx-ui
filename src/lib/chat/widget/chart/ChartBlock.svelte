<script lang="ts">
  import { onMount } from 'svelte'
  import Chart from '../../../chart/Chart.svelte'
  import AltBlock from '../blocks/AltBlock.svelte'
  import { ROUND_CHARTS, chartHasLegend, chartHeight } from '../helpers'
  import type { ChartBlock } from '../types'
  import { chartConfig, type ChartTheme } from './config'
  import { LEGEND_ROW, legendMeasure, legendRows } from './legend'
  import { readChartTheme } from './theme'

  let { block, locale = 'en' }: { block: ChartBlock, locale?: string } = $props()

  let probe: HTMLElement
  let theme = $state.raw<ChartTheme | null>(null)

  // The kit switches the theme by the `dark` class and the `--theme-*` inline styles of the root element.
  onMount(() => {
    const refresh = () => {
      const next = readChartTheme(probe)
      // The root's style also carries insets and the like: the chart is redrawn only when a color changed.
      if (JSON.stringify(next) !== JSON.stringify(theme)) theme = next
    }
    refresh()
    const observer = new MutationObserver(refresh)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] })
    return () => observer.disconnect()
  })

  // Until the colors are read (they need the DOM) the block only holds its place.
  const config = $derived(theme && chartConfig(block, theme, locale))

  let width = $state(0)
  let measure = $state.raw<ReturnType<typeof legendMeasure>>(null)
  onMount(() => { measure = legendMeasure() })

  // Names that wrap add their rows to the block, so the plot keeps its height. A round chart has its legend beside it.
  const extraHeight = $derived.by(() => {
    if (!config || !width || !measure || ROUND_CHARTS.includes(block.kind) || !chartHasLegend(block)) return 0
    // chart.js lists the names by `order`: the line of a mixed chart comes before the bars.
    const names = [...config.data.datasets].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((set) => set.label ?? '')
    return (legendRows(names, width, measure) - 1) * LEGEND_ROW
  })
</script>

<span bind:this={probe} hidden></span>
{#if theme && !config}
  <AltBlock {block} />
{:else}
  <div bind:clientWidth={width} data-testid="widget-block-chart" data-kind={block.kind} class="relative w-full min-w-0" style:height="{chartHeight(block) + extraHeight}px">
    {#if config}
      <!-- Keyed: a live chart.js chart cannot change its type. -->
      {#key block.kind}
        <Chart type={config.type} data={config.data} options={config.options} role="img" aria-label={block.alt} />
      {/key}
    {/if}
  </div>
{/if}
