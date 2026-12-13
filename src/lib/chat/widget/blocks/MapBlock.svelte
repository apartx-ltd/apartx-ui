<script lang="ts">
  import Button from '../../../ui/display/Button.svelte'
  import Link from '../../../ui/display/Link.svelte'
  import MapPreview from '../../../maps/MapPreview.svelte'
  import { getMapConfigOptional } from '../../../maps/context'
  import { externalMapUrl } from '../../../maps/providers/static'
  import { MAP_PREVIEW_HEIGHT } from '../helpers'
  import { widgetStrings, type WidgetStrings } from '../strings'
  import type { MapBlock } from '../types'

  let { block, strings = widgetStrings() }: { block: MapBlock, strings?: WidgetStrings } = $props()

  const config = getMapConfigOptional()
  const zoom = $derived(block.zoom ?? 15)
  const center = $derived({ lat: block.lat, lng: block.lng })
  // The kit's own URL builder: null for non-finite coordinates, then there is no link.
  const href = $derived(externalMapUrl(config?.provider ?? 'yandex', center, zoom))
  const label = $derived(block.title ?? block.alt)
  // The preview needs the key its static image really loads with (see buildStaticMapUrl): Yandex takes only
  // `staticApiKey` (the JS key is refused), Google reuses the interactive `apiKey`. Without it only the label and the link remain.
  const preview = $derived.by(() => {
    if (!config) return false
    if (config.provider === 'google') return !!(config.config.apiKey || config.config.staticApiKey)
    return !!config.config.staticApiKey
  })
</script>

{#snippet openLink()}
  {#if href}
    <Link {href} target="_blank" rel="noopener noreferrer" data-testid="widget-map-link" class="text-label-md">{strings.open_in_maps}</Link>
  {/if}
{/snippet}

{#snippet dialogFooter()}
  {#if href}
    <div class="p-4">
      <!-- Button renders a <button>: the external page opens from its handler. -->
      <Button class="w-full" data-testid="widget-map-open" onclick={() => window.open(href, '_blank', 'noopener,noreferrer')}>{strings.open_in_maps}</Button>
    </div>
  {/if}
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
        openLabel={`${strings.show_on_map}: ${label}`}
        class="h-full w-full object-cover"
        footer={dialogFooter}
      />
    </div>
    {#if block.title}<div class="break-words text-label-sm text-on-surface-variant">{block.title}</div>{/if}
  {:else}
    <div class="break-words text-body-md text-on-surface">{label}</div>
    {@render openLink()}
  {/if}
</div>
