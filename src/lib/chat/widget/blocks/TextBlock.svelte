<script lang="ts">
  import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
  import Callout from '../../../ui/display/Callout.svelte'
  import { cn } from '../../../ui/utils/cn'
  import type { TextBlock } from '../types'

  let { block }: { block: TextBlock } = $props()
</script>

{#if block.tone === 'warning'}
  <!-- Callout has no warning tone: the icon is what reads as a warning. -->
  <Callout tone="secondary" icon={faTriangleExclamation} data-testid="widget-block-text" data-key={block.key} class="min-w-0 break-words">
    {block.text}
  </Callout>
{:else}
  <p
    data-testid="widget-block-text"
    data-key={block.key}
    class={cn('min-w-0 whitespace-pre-line break-words text-body-md', block.tone === 'conclusion' && 'text-title-sm font-semibold')}
  >{block.text}</p>
{/if}
