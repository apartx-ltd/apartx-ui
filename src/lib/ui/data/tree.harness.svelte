<script lang="ts" module>
  import type { ComponentProps } from 'svelte';
  import type TreeComponent from './Tree.svelte';
  import type { TreeNode } from './tree';

  type TreeProps = ComponentProps<typeof TreeComponent>;

  export interface HarnessApi {
    readonly expanded: string[] | undefined;
    readonly selected: string | null | undefined;
    readonly nodes: TreeNode[];
    setExpanded(ids: string[]): void;
    setSelected(id: string | null): void;
    setNodes(next: TreeNode[]): void;
  }
</script>

<script lang="ts">
  // Тестовый хост Tree: держит данные и связанные значения, как настоящий консьюмер.
  import { onMount, untrack } from 'svelte';
  import Tree from './Tree.svelte';

  let {
    initial,
    ready,
    onAction,
    removable = false,
    sync,
  }: {
    initial: Partial<TreeProps> & { nodes: TreeNode[] };
    ready: (api: HarnessApi) => void;
    onAction?: (node: TreeNode) => void;
    /** Кнопка узла удаляет сам узел (верхний уровень). */
    removable?: boolean;
    /**
     * Хост меняет узел верхнего уровня прямо в `onLoad`, начиная с монтирования: `deep` — правкой
     * узла в глубоком `$state`, иначе новыми объектами.
     */
    sync?: { deep: boolean; patch: Partial<TreeNode> };
  } = $props();

  const deepNodes = $state<TreeNode[]>(untrack(() => initial.nodes));
  let nodes = $state.raw<TreeNode[]>(untrack(() => (sync?.deep ? deepNodes : initial.nodes)));
  let expanded = $state(untrack(() => initial.expanded));
  let selected = $state(untrack(() => initial.selected));
  const rest = untrack(() => {
    const { nodes: _n, expanded: _e, selected: _s, onLoad: _l, ...others } = initial;
    return others;
  });

  function load(node: TreeNode) {
    initial.onLoad?.(node);
    if (!sync) return;
    const { deep, patch } = sync;
    if (deep) Object.assign(nodes.find((n) => n.id === node.id)!, patch);
    else nodes = nodes.map((n) => (n.id === node.id ? { ...n, ...patch } : { ...n }));
  }

  onMount(() =>
    ready({
      get expanded() {
        return expanded;
      },
      get selected() {
        return selected;
      },
      get nodes() {
        return nodes;
      },
      setExpanded: (ids) => {
        expanded = ids;
      },
      setSelected: (id) => {
        selected = id;
      },
      setNodes: (next) => {
        nodes = next;
      },
    }),
  );

  function act(node: TreeNode) {
    onAction?.(node);
    if (removable) nodes = nodes.filter((n) => n.id !== node.id);
  }
</script>

<Tree label="Files" {...rest} {nodes} onLoad={load} bind:expanded bind:selected>
  {#snippet actions(node)}
    <button type="button" data-testid="action-{node.id}" onclick={() => act(node)}>act</button>
  {/snippet}
</Tree>
