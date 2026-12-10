<script lang="ts">
  import Fa from 'svelte-fa'
  import { faFile } from '@fortawesome/free-solid-svg-icons'
  import { formatBytes } from '../format'
  import { widgetStrings, withCount, type WidgetStrings } from '../strings'
  import { safeHref } from '../helpers'
  import type { FilesBlock } from '../types'

  let { block, locale = 'en', strings = widgetStrings() }: { block: FilesBlock, locale?: string, strings?: WidgetStrings } = $props()
</script>

<ul data-testid="widget-block-files" data-key={block.key} class="flex min-w-0 flex-col gap-2">
  {#each block.files as file, i (i)}
    {@const href = safeHref(file.url)}
    <li class="flex min-w-0 items-center gap-3">
      {#if file.thumbUrl}
        <img src={file.thumbUrl} alt="" class="h-10 w-10 shrink-0 rounded-md object-cover" />
      {:else}
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-variant text-on-surface-variant"><Fa icon={faFile} /></span>
      {/if}
      <div class="min-w-0 flex-1">
        <div class="break-words text-body-md">{file.name}</div>
        <div class="text-label-sm text-on-surface-variant">
          {#if file.sizeBytes !== undefined}{formatBytes(file.sizeBytes, locale)}{/if}
          {#if file.pages !== undefined}<span>{file.sizeBytes !== undefined ? ' · ' : ''}{withCount(strings.pages, file.pages)}</span>{/if}
        </div>
      </div>
      {#if href}
        <a
          {href}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="widget-file-download"
          class="shrink-0 text-label-lg text-primary"
          onclick={(event) => event.stopPropagation()}
        >{strings.download}</a>
      {/if}
    </li>
  {/each}
</ul>
