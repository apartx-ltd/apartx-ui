<script lang="ts">
  let { block }: { block: { alt: string, key?: string } } = $props()
</script>

<p data-testid="widget-block-alt" data-block-fallback data-key={block.key} class="min-w-0 whitespace-pre-line break-words text-body-md text-on-surface-variant">{block.alt}</p>
