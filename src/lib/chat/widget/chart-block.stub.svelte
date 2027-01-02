<script lang="ts">
  /** Stands in for the kit's Chart: jsdom has no canvas to draw on. */
  let { type, data, options, ...rest }: { type: string, data: any, options: any, [key: string]: any } = $props()
</script>

<canvas
  data-testid="chart-stub"
  data-type={type}
  data-colors={JSON.stringify(data.datasets.map((d: any) => d.backgroundColor))}
  data-tick={options.scales?.y?.ticks?.callback?.(1500)}
  {...rest}
></canvas>
