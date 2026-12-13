<script lang="ts">
  import Link from '../../../ui/display/Link.svelte'
  import MapPreview from '../../../maps/MapPreview.svelte'
  import { getMapConfigOptional } from '../../../maps/context'
  import { MAP_PREVIEW_HEIGHT } from '../helpers'
  import { widgetStrings, type WidgetStrings } from '../strings'
  import type { MapBlock } from '../types'

  let { block, strings = widgetStrings() }: { block: MapBlock, strings?: WidgetStrings } = $props()

  const config = getMapConfigOptional()
  const zoom = $derived(block.zoom ?? 15)
  const center = $derived({ lat: block.lat, lng: block.lng })
  const provider = $derived(config?.provider ?? 'google')
  // The preview needs a static image key; without one only the label and the external link remain.
  const preview = $derived(!!config && !!(config.config.staticApiKey || config.config.apiKey))
  const href = $derived(
    provider === 'yandex'
      ? `https://yandex.com/maps/?pt=${block.lng},${block.lat}&z=${zoom}`
      : `https://maps.google.com/?q=${block.lat},${block.lng}`
  )
  const label = $derived(block.title ?? block.alt)
</script>

{#snippet openLink()}
  <Link {href} target="_blank" rel="noopener noreferrer" data-testid="widget-map-link" class="text-label-md">{strings.open_in_maps}</Link>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div data-testid="widget-block-map" class="flex min-w-0 flex-col gap-1" onclick={(event) => event.stopPropagation()}>
  {#if preview}
    <div class="overflow-hidden rounded-md" style:height="{MAP_PREVIEW_HEIGHT}px">
      <MapPreview
        {center}
        {zoom}
        size={{ width: 320, height: MAP_PREVIEW_HEIGHT }}
        markers={[{ coordinates: center }]}
        alt={block.alt}
        title={label}
        openLabel={strings.show_on_map}
        class="h-full w-full object-cover"
        footer={openLink}
      />
    </div>
    {#if block.title}<div class="break-words text-label-sm text-on-surface-variant">{block.title}</div>{/if}
  {:else}
    <div class="break-words text-body-md text-on-surface">{label}</div>
    {@render openLink()}
  {/if}
</div>
