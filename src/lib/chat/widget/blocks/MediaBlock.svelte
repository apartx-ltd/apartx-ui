<script lang="ts">
  import Image from '../../../ui/display/Image.svelte'
  import Lightbox from '../../../lightbox/Lightbox.svelte'
  import type { MediaBlock } from '../types'

  let { block }: { block: MediaBlock } = $props()

  let open = $state(false)
</script>

<figure data-testid="widget-block-media" data-key={block.key} class="flex min-w-0 flex-col gap-1">
  <button
    type="button"
    data-testid="widget-media-open"
    class="block w-full cursor-zoom-in overflow-hidden rounded-md"
    aria-label={block.caption ?? block.alt}
    onclick={(event) => { event.stopPropagation(); open = true }}
  >
    <Image src={block.url} alt={block.alt} ratio={16 / 9} class="w-full" />
  </button>
  {#if block.caption}<figcaption class="break-words text-label-sm text-on-surface-variant">{block.caption}</figcaption>{/if}
  <Lightbox images={[{ src: block.url, alt: block.alt }]} bind:open />
</figure>
