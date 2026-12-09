<script lang="ts">
  import type { MetricsBlock } from '../types'

  let { block }: { block: MetricsBlock } = $props()

  const W = 120
  const H = 32
  const points = (values: number[], min: number, max: number) => {
    const span = max - min || 1
    const step = values.length > 1 ? W / (values.length - 1) : 0
    return values.map((v, i) => `${(i * step).toFixed(1)},${(H - 2 - ((v - min) / span) * (H - 4)).toFixed(1)}`).join(' ')
  }
  const range = $derived.by(() => {
    const all = [...(block.series?.values ?? []), ...(block.series?.reference ?? [])]
    return { min: Math.min(...all), max: Math.max(...all) }
  })
</script>

<div data-testid="widget-block-metrics" data-key={block.key} class="flex min-w-0 flex-col gap-3">
  <div class="grid grid-cols-2 gap-2">
    {#each block.metrics.slice(0, 4) as metric (metric.key)}
      <div data-testid="widget-metric" class="min-w-0 rounded-md bg-surface-variant/40 p-3">
        <div class="break-words text-label-sm text-on-surface-variant">{metric.label}</div>
        <div class="break-words text-title-md font-semibold">{metric.value}</div>
        {#if metric.delta}<div class="break-words text-label-sm text-on-surface-variant">{metric.delta}</div>{/if}
      </div>
    {/each}
  </div>
  {#if block.series && block.series.values.length > 0}
    <svg viewBox="0 0 {W} {H}" class="h-10 w-full text-primary" role="img" aria-label={block.series.ariaLabel} preserveAspectRatio="none">
      {#if block.series.reference && block.series.reference.length > 0}
        <polyline points={points(block.series.reference, range.min, range.max)} fill="none" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
      {/if}
      <polyline points={points(block.series.values, range.min, range.max)} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
    </svg>
  {/if}
</div>
