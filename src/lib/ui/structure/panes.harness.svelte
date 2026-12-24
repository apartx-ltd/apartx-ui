<script lang="ts" module>
  import type { ComponentProps } from 'svelte';
  import type ResizablePanesComponent from './ResizablePanes.svelte';
  import type { PaneSizes, PaneSpec } from './panes';

  type PanesProps = ComponentProps<typeof ResizablePanesComponent>;

  export interface HarnessApi {
    readonly sizes: PaneSizes | undefined;
    setSizes(next: PaneSizes | undefined): void;
    /** Другой порядок или другие свойства областей. */
    setPanes(next: PaneSpec[]): void;
    addPane(id: string): void;
    removePane(id: string): void;
  }
</script>

<script lang="ts">
  // Тестовый хост ResizablePanes: держит список областей и связанные размеры.
  import { onMount, untrack } from 'svelte';
  import ResizablePanes from './ResizablePanes.svelte';

  let {
    all,
    shown: initialShown,
    sizes: initialSizes,
    ready,
    ...rest
  }: Omit<PanesProps, 'panes' | 'pane'> & {
    all: PaneSpec[];
    /** Какие области видны сначала; порядок — как в `all`. */
    shown: string[];
    ready: (api: HarnessApi) => void;
  } = $props();

  let shown = $state(untrack(() => initialShown));
  let sizes = $state(untrack(() => initialSizes));
  let specs = $state.raw(untrack(() => all));
  const panes = $derived(specs.filter((p) => shown.includes(p.id)));

  onMount(() =>
    ready({
      get sizes() {
        return $state.snapshot(sizes);
      },
      setSizes: (next) => {
        sizes = next;
      },
      setPanes: (next) => {
        specs = next;
      },
      addPane: (id) => {
        shown = [...shown, id];
      },
      removePane: (id) => {
        shown = shown.filter((s) => s !== id);
      },
    }),
  );
</script>

<ResizablePanes {...rest} {panes} bind:sizes>
  {#snippet pane(id)}
    <div data-testid="{id}-body">{id}</div>
  {/snippet}
</ResizablePanes>
