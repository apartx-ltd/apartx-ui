<script lang="ts">
  import { useLocalStorage } from '$lib/hooks';
  import { CodeEditor } from '$lib/code';
  import { Button } from '$lib/ui/display';
  import { ResizablePanes, type PaneSizes, type PaneSpec } from '$lib/ui/structure';

  const FILES = ['notes.md', 'report.csv', 'picture.png', 'archive.zip', 'settings.json'];

  // Размеры хранит хост: у внешнего столбца и внутреннего ряда свои ключи.
  const rows = useLocalStorage('demo-panes-rows', {}) as { current: PaneSizes };
  const columns = useLocalStorage('demo-panes-columns', {}) as { current: PaneSizes };

  const outer: PaneSpec[] = [
    { id: 'main', flex: true, min: 160 },
    { id: 'bottom', label: 'Events', size: 140, min: 80, max: 320 },
  ];

  let selected = $state<string | null>('notes.md');
  // Последняя область видна, пока что-то выбрано.
  const inner = $derived<PaneSpec[]>([
    { id: 'files', label: 'Files', size: 200, min: 120 },
    { id: 'editor', flex: true, min: 200 },
    ...(selected ? [{ id: 'details', label: 'Details', size: 240, min: 160 }] : []),
  ]);

  let text = $state('{\n  "title": "Type here, then select another file:",\n  "note": "the editor is not recreated"\n}');
  let log = $state<string[]>([]);
  const note = (group: string, sizes: PaneSizes) => {
    log = [...log, `${group} ${JSON.stringify(sizes)}`];
  };
</script>

<div class="mx-auto flex max-w-5xl flex-col gap-6">
  <header class="flex flex-col gap-1">
    <h1 class="text-headline-sm">Resizable panes</h1>
    <p class="text-body-md text-on-surface-variant">
      Drag a separator, or focus it and use the arrow keys (Shift for bigger steps), Home and End.
      Double click restores the default size. Sizes are kept in the browser.
    </p>
  </header>

  <div class="h-[32rem] rounded-sm border border-outline-variant" data-testid="panes">
    <ResizablePanes
      direction="vertical"
      panes={outer}
      bind:sizes={rows.current}
      onSizesChange={(sizes) => note('rows', sizes)}
    >
      {#snippet pane(id)}
        {#if id === 'main'}
          <ResizablePanes
            panes={inner}
            bind:sizes={columns.current}
            onSizesChange={(sizes) => note('columns', sizes)}
          >
            {#snippet pane(id)}
              {#if id === 'files'}
                {@render files()}
              {:else if id === 'editor'}
                <CodeEditor bind:value={text} language="json" size="fill" label="Editor" />
              {:else}
                {@render details()}
              {/if}
            {/snippet}
          </ResizablePanes>
        {:else}
          <ol class="h-full overflow-y-auto p-3 text-body-sm text-on-surface-variant" data-testid="panes-log">
            {#each log as line, i (i)}<li class="truncate">{line}</li>{:else}<li>No events yet</li>{/each}
          </ol>
        {/if}
      {/snippet}
    </ResizablePanes>
  </div>
</div>

{#snippet files()}
  <ul class="h-full overflow-y-auto p-1">
    {#each FILES as name (name)}
      <li>
        <button
          type="button"
          aria-pressed={selected === name}
          onclick={() => (selected = selected === name ? null : name)}
          class={[
            'w-full cursor-pointer truncate rounded-sm px-3 py-1.5 text-left text-body-md hover:bg-on-surface/8',
            'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
            selected === name && 'bg-primary/12 text-primary',
          ]}
        >
          {name}
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet details()}
  <div class="flex h-full flex-col items-start gap-3 overflow-y-auto p-4">
    <h2 class="text-title-md">{selected}</h2>
    <p class="text-body-sm text-on-surface-variant">This pane is shown while a file is selected.</p>
    <Button variant="outlined"class="" onclick={() => (selected = null)}>Close</Button>
  </div>
{/snippet}
