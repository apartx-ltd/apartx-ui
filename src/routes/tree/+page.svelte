<script lang="ts">
  import { onDestroy } from 'svelte';
  import { faFile, faFolder, faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
  import { Tree, type TreeNode } from '$lib/ui/data';
  import { Icon } from '$lib/ui/display';

  const file = (id: string, label: string): TreeNode => ({ id, label, icon: faFile });
  const folder = (id: string, label: string, extra: Partial<TreeNode> = {}): TreeNode => ({
    id,
    label,
    icon: faFolder,
    expandable: true,
    ...extra,
  });

  // Что «лежит на сервере»: дети приходят по раскрытию, с задержкой.
  const CONTENT: Record<string, () => TreeNode[]> = {
    documents: () => [
      folder('documents/reports', 'Reports', { badge: 3 }),
      folder('documents/drafts', 'Drafts', { badge: 0 }),
      file('documents/readme', 'readme.txt'),
      file('documents/long', 'A very long file name that does not fit into the width of the tree.txt'),
    ],
    'documents/reports': () => ['January', 'February', 'March'].map((m) => file(`documents/reports/${m}`, `${m}.csv`)),
    'documents/drafts': () => [],
    pictures: () => Array.from({ length: 40 }, (_, i) => file(`pictures/${i}`, `Picture ${i + 1}.png`)),
    archive: () => [file('archive/2025', '2025.zip'), file('archive/2026', '2026.zip')],
  };

  let nodes = $state<TreeNode[]>([
    {
      id: 'shared',
      label: 'Shared',
      selectable: false,
      children: [folder('documents', 'Documents'), folder('pictures', 'Pictures', { badge: 40 })],
    },
    folder('archive', 'Archive (fails the first time)'),
    file('notes', 'notes.md'),
  ]);
  let expanded = $state<string[]>(['shared', 'documents']);
  let selected = $state<string | null>(null);
  let log = $state<string[]>([]);

  const note = (event: string, node: TreeNode) => {
    log = [...log, `${event} ${node.id}`];
  };

  function find(id: string, list: TreeNode[] = nodes): TreeNode | undefined {
    for (const node of list) {
      const found = node.id === id ? node : find(id, node.children ?? []);
      if (found) return found;
    }
  }

  const timers = new Set<ReturnType<typeof setTimeout>>();
  onDestroy(() => timers.forEach(clearTimeout));

  let archiveFailed = false;
  function load({ id }: TreeNode) {
    const node = find(id);
    if (!node) return;
    note('load', node);
    node.state = 'loading';
    const timer = setTimeout(() => {
      timers.delete(timer);
      const target = find(id);
      if (!target) return;
      if (id === 'archive' && !archiveFailed) {
        archiveFailed = true;
        target.state = 'error';
        return;
      }
      target.state = undefined;
      target.children = CONTENT[id]?.() ?? [];
    }, 700);
    timers.add(timer);
  }

  function remove(id: string, list: TreeNode[] = nodes) {
    const index = list.findIndex((n) => n.id === id);
    if (index >= 0) list.splice(index, 1);
    else for (const node of list) if (node.children) remove(id, node.children);
  }
</script>

<div class="mx-auto flex max-w-4xl flex-col gap-6">
  <header class="flex flex-col gap-1">
    <h1 class="text-headline-sm">Tree</h1>
    <p class="text-body-md text-on-surface-variant">
      Children are loaded when a folder is opened. Click selects, double click or Enter opens, arrow
      keys move and expand.
    </p>
  </header>

  <div class="flex flex-col gap-6 md:flex-row">
    <div class="h-96 w-full overflow-y-auto rounded-sm border border-outline-variant p-1 md:w-80" data-testid="tree">
      <Tree
        {nodes}
        label="Files"
        bind:expanded
        bind:selected
        onSelect={(node) => note('select', node)}
        onActivate={(node) => note('activate', node)}
        onLoad={load}
      >
        {#snippet actions(node)}
          {#if node.selectable !== false}
            {@render action(`Rename ${node.label}`, faPen, () => note('rename', node))}
            {@render action(`Delete ${node.label}`, faTrash, () => {
              note('delete', node);
              remove(node.id);
            })}
          {/if}
        {/snippet}
      </Tree>
    </div>

    <section class="flex min-w-0 flex-1 flex-col gap-2">
      <h2 class="text-title-md">Events</h2>
      <ol class="flex flex-col text-body-sm text-on-surface-variant" data-testid="tree-log">
        {#each log as line, i (i)}<li class="truncate">{line}</li>{/each}
      </ol>
    </section>
  </div>
</div>

{#snippet action(label: string, icon: typeof faPen, run: () => void)}
  <button
    type="button"
    aria-label={label}
    title={label}
    onclick={run}
    class="grid h-7 w-7 cursor-pointer place-items-center rounded-full hover:bg-on-surface/8 focus-visible:outline-2 focus-visible:outline-primary pointer-coarse:h-11 pointer-coarse:w-11"
  >
    <Icon {icon} size="xs" class="" />
  </button>
{/snippet}
