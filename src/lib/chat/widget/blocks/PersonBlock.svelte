<script lang="ts">
  import Avatar from '../../../ui/display/Avatar.svelte'
  import type { PersonBlock } from '../types'

  let { block }: { block: PersonBlock } = $props()
</script>

<div data-testid="widget-block-person" data-key={block.key} class="flex min-w-0 items-center gap-3">
  <Avatar src={block.avatarUrl} alt={block.name} fallback={block.initials} />
  <div class="min-w-0">
    <div class="break-words text-body-md font-medium">{block.name}</div>
    {#if block.role}<div class="break-words text-label-sm text-on-surface-variant">{block.role}</div>{/if}
  </div>
</div>
