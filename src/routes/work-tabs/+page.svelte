<script lang="ts">
  import { faChartLine, faFile, faFileLines, faImage } from '@fortawesome/free-solid-svg-icons';
  import { Button, WorkTabs, type WorkTab } from '$lib/ui/display';
  import { ConfirmDialog, confirm } from '$lib/ui/overlays';

  const LIMIT = 20;

  const FILES: WorkTab[] = [
    { value: 'notes', label: 'notes.md', icon: faFileLines },
    { value: 'report', label: 'report.csv', icon: faChartLine },
    { value: 'picture', label: 'picture.png', icon: faImage },
    { value: 'long', label: 'A very long file name that does not fit into a tab.txt', icon: faFileLines },
    ...Array.from({ length: 20 }, (_, i) => ({ value: `draft-${i + 1}`, label: `Draft ${i + 1}`, icon: faFile })),
  ];

  // Правила вкладок — дело хоста: полоса о них только сообщает.
  let tabs = $state<WorkTab[]>([]);
  let active = $state<string | null>(null);
  let texts = $state<Record<string, string>>({});
  let log = $state<string[]>([]);

  const current = $derived(tabs.find((t) => t.value === active));
  const note = (event: string, value: string) => {
    log = [`${event} ${value}`, ...log];
  };

  /** Открытый файл второй раз не открывается; временная вкладка одна. */
  function open(file: WorkTab) {
    if (!tabs.some((t) => t.value === file.value)) {
      const preview = tabs.findIndex((t) => !t.pinned);
      if (preview >= 0) tabs[preview] = { ...file };
      else if (tabs.length < LIMIT) tabs.push({ ...file });
      else {
        note('limit', file.value);
        return;
      }
    }
    active = file.value;
  }

  function pin(value: string) {
    const tab = tabs.find((t) => t.value === value);
    if (tab) tab.pinned = true;
  }

  function edit(tab: WorkTab, text: string) {
    texts[tab.value] = text;
    tab.dirty = true;
    tab.pinned = true;
  }

  async function close(value: string) {
    const tab = tabs.find((t) => t.value === value);
    if (!tab) return;
    if (tab.dirty) {
      const text = `Close ${tab.label} without saving?`;
      if (!(await confirm.open({ title: 'Unsaved changes', text, confirmText: 'Close', cancelText: 'Keep' }))) return;
    }
    const index = tabs.findIndex((t) => t.value === value);
    if (index < 0) return;
    tabs.splice(index, 1);
    delete texts[value];
    if (active === value) active = (tabs[index] ?? tabs[index - 1])?.value ?? null;
  }

  function openMany() {
    for (const file of FILES) {
      if (tabs.length >= LIMIT) break;
      if (!tabs.some((t) => t.value === file.value)) tabs.push({ ...file, pinned: true });
    }
    active = tabs[tabs.length - 1].value;
  }
</script>

<ConfirmDialog />

<div class="mx-auto flex max-w-5xl flex-col gap-6">
  <header class="flex flex-col gap-1">
    <h1 class="text-headline-sm">Work tabs</h1>
    <p class="text-body-md text-on-surface-variant">
      Click a file to preview it: the next one takes the same tab. Double click the file or its tab,
      or start typing, to keep the tab open. Close with the cross, the middle mouse button or Delete.
    </p>
  </header>

  <div class="flex flex-col gap-4 md:flex-row">
    <ul
      class="h-48 shrink-0 overflow-y-auto rounded-sm border border-outline-variant p-1 md:h-96 md:w-52"
      data-testid="work-tabs-files"
    >
      {#each FILES as file (file.value)}
        <li>
          <button
            type="button"
            onclick={() => open(file)}
            ondblclick={() => pin(file.value)}
            class={[
              'w-full cursor-pointer truncate rounded-sm px-3 py-1.5 text-left text-body-md select-none hover:bg-on-surface/8',
              'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
              active === file.value && 'bg-primary/12 text-primary',
            ]}
          >
            {file.label}
          </button>
        </li>
      {/each}
    </ul>

    <div class="flex min-w-0 flex-1 flex-col rounded-sm border border-outline-variant md:h-96">
      <div data-testid="work-tabs">
        <WorkTabs
          items={tabs}
          value={active}
          label="Open files"
          onValueChange={(value) => {
            note('value', value);
            active = value;
          }}
          onPin={(value) => {
            note('pin', value);
            pin(value);
          }}
          onClose={(value) => {
            note('close', value);
            close(value);
          }}
        >
          {#snippet end()}
            <span class="px-3 text-body-sm text-on-surface-variant">{tabs.length} / {LIMIT}</span>
          {/snippet}
        </WorkTabs>
      </div>
      {#if current}
        <div role="tabpanel" aria-label={current.label} class="flex flex-col items-start gap-3 p-4">
          {#key current.value}
            <textarea
              class="w-full resize-none rounded-sm border border-outline p-3 text-body-lg focus-visible:outline-2 focus-visible:outline-primary"
              aria-label="Text of {current.label}"
              rows={5}
              value={texts[current.value] ?? ''}
              oninput={(event) => edit(current, event.currentTarget.value)}
            ></textarea>
          {/key}
          <Button class="" variant="tonal" disabled={!current.dirty} onclick={() => (current.dirty = false)}>Save</Button>
        </div>
      {:else}
        <p class="p-4 text-body-md text-on-surface-variant">Nothing is open.</p>
      {/if}
    </div>
  </div>

  <section class="flex flex-col items-start gap-2">
    <Button class="" variant="outlined" onclick={openMany}>Open {LIMIT} files</Button>
    <h2 class="text-title-md">Events</h2>
    <ol class="h-32 w-full overflow-y-auto text-body-sm text-on-surface-variant" data-testid="work-tabs-log">
      {#each log as line, i (log.length - i)}<li class="truncate">{line}</li>{:else}<li>No events yet</li>{/each}
    </ol>
  </section>
</div>
