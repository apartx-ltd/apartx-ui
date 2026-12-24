<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
  import { cn } from '../utils/cn';
  import Icon from '../display/Icon.svelte';
  import Loading from '../display/Loading.svelte';
  import { createLoadTracker, flattenTree, tabReach, treeKeyAction, type TreeNode, type TreeRow } from './tree';

  /**
   * Дерево с загрузкой детей по раскрытию.
   *
   * Данные держит хост: `onLoad` просит детей узла, хост ставит ему `state: 'loading'`, затем
   * `children` или `state: 'error'`. Просьба одна, пока узел раскрыт без детей, — и тогда, когда
   * он раскрыт с самого начала; повтор — после закрытия и открытия узла или по «Retry».
   *
   * `id` узла уникален во всём дереве. Виртуализации нет: дерево рассчитано примерно на тысячу строк.
   */
  interface TreeProps {
    nodes: TreeNode[];
    /** Имя дерева для вспомогательных технологий. */
    label: string;
    /** `id` раскрытых узлов; лишние (узла ещё нет в данных) сохраняются. */
    expanded?: string[];
    selected?: string | null;
    /** Кнопки узла: видны при наведении и фокусе, на сенсорном экране всегда. */
    actions?: Snippet<[TreeNode]>;
    emptyText?: string;
    loadingText?: string;
    errorText?: string;
    retryLabel?: string;
    class?: string;
    onExpandedChange?: (ids: string[]) => void;
    /** Одно нажатие, Space. */
    onSelect?: (node: TreeNode) => void;
    /** Двойное нажатие (после одного `onSelect`), Enter. */
    onActivate?: (node: TreeNode) => void;
    /** Узел раскрыт, а детей нет. */
    onLoad?: (node: TreeNode) => void;
  }

  // Без запасных значений у связываемых пропов: bind с undefined при них падает.
  let {
    nodes,
    label,
    expanded = $bindable(),
    selected = $bindable(),
    actions,
    emptyText = 'Empty',
    loadingText = 'Loading…',
    errorText = 'Failed to load',
    retryLabel = 'Retry',
    class: className,
    onExpandedChange,
    onSelect,
    onActivate,
    onLoad,
  }: TreeProps = $props();

  type Status = 'loading' | 'error' | 'empty' | null;

  const uid = $props.id();
  let root: HTMLElement;

  const expandedSet = $derived(new Set(expanded ?? []));
  const rows = $derived(flattenTree(nodes, expandedSet).map((row) => ({ ...row, status: statusOf(row) })));
  const byId = $derived(new Map(rows.map((r) => [r.node.id, r])));

  /** Что стоит под раскрытым узлом вместо детей (ошибка — и вместе с ними). */
  function statusOf({ node, expanded: open }: TreeRow): Status {
    if (!open) return null;
    if (node.state === 'error') return 'error';
    if (node.children?.length) return null;
    return node.children && node.state !== 'loading' ? 'empty' : 'loading';
  }

  // --- Загрузка: от состояния данных, а не от нажатия ---

  const dueLoads = createLoadTracker();
  $effect(() => {
    const due = dueLoads(nodes, expandedSet);
    untrack(() => due.forEach((node) => onLoad?.(node)));
  });

  // --- Объявление состояния: только смена у строки, которая уже была видна ---

  const statusText = $derived({ loading: loadingText, error: errorText, empty: emptyText });

  let announcement = $state('');
  /** Состояния строк прошлого прохода и узлы текущего объявления. */
  let lastStatus: Map<string, Status> | null = null;
  let announced: string[] = [];
  $effect(() => {
    const before = lastStatus;
    lastStatus = new Map(rows.map((r) => [r.node.id, r.status]));
    if (!before) return;
    const isChanged = (id: string) => before.get(id) !== lastStatus!.get(id);
    const changed = rows.filter((r) => r.status && before.has(r.node.id) && isChanged(r.node.id));
    if (changed.length) {
      announced = changed.map((r) => r.node.id);
      announcement = changed.map((r) => `${r.node.label}: ${statusText[r.status!]}`).join(', ');
    } else if (announced.some(isChanged)) {
      announced = [];
      announcement = '';
    }
  });

  // --- Фокус: одна остановка Tab на дерево ---

  /** Путь от корня до строки с фокусом: по нему ищется предок, когда строка исчезла. */
  let focusPath = $state.raw<string[]>([]);

  const tabStop = $derived.by(() => {
    for (let i = focusPath.length - 1; i >= 0; i--) if (byId.has(focusPath[i])) return focusPath[i];
    if (!focusPath.length && selected != null && byId.has(selected)) return selected;
    return rows[0]?.node.id ?? null;
  });

  function pathOf(id: string): string[] {
    const path: string[] = [];
    for (let at: string | null = id; at !== null; at = byId.get(at)?.parentId ?? null) path.unshift(at);
    return path;
  }

  const rowElement = (id: string) =>
    [...root.querySelectorAll<HTMLElement>('[role=treeitem]')].find((el) => el.dataset.nodeId === id);

  // Строка с фокусом может уйти из DOM вместе с ним: запоминаем до обновления, возвращаем после.
  let hadFocus = false;
  $effect.pre(() => {
    void rows;
    hadFocus = !!root?.contains(document.activeElement);
  });
  $effect(() => {
    void rows;
    if (tabStop === null) return;
    const path = pathOf(tabStop);
    untrack(() => {
      if (focusPath.length && path.join('\n') !== focusPath.join('\n')) focusPath = path;
    });
    // Фокус, который хост сам увёл в другое место, не отбираем.
    if (hadFocus && (!document.activeElement || document.activeElement === document.body)) {
      rowElement(tabStop)?.focus();
    }
    hadFocus = false;
  });

  // --- Действия ---

  function toggle(row: TreeRow) {
    if (!row.expandable) return;
    const { id } = row.node;
    const others = (expanded ?? []).filter((other) => other !== id);
    const next = row.expanded ? others : [...others, id];
    expanded = next;
    onExpandedChange?.(next);
  }

  function select(row: TreeRow) {
    if (row.node.selectable === false) {
      toggle(row);
      return;
    }
    selected = row.node.id;
    onSelect?.(row.node);
  }

  function activate(row: TreeRow) {
    if (row.node.selectable !== false) onActivate?.(row.node);
  }

  /**
   * Событие началось внутри части строки с такой отметкой. По пути события, а не `closest`: свой
   * обработчик кнопки мог уже убрать её из DOM.
   */
  const inside = (event: Event, mark: string) =>
    event.composedPath().some((el) => el instanceof Element && el.hasAttribute(mark));

  /** Части узла, двойное нажатие на которые его не открывает. */
  const PARTS = ['data-tree-actions', 'data-tree-toggle', 'data-tree-status'];

  /** Узел, на подпись которого пришлось первое нажатие: двойное считается только на нём же. */
  let pressed: string | null = null;

  function handleClick(event: MouseEvent, row: TreeRow) {
    // Второе нажатие двойного: выбор уже был, а под указателем могла оказаться другая строка.
    if (event.detail > 1) return;
    pressed = null;
    if (inside(event, 'data-tree-actions') || inside(event, 'data-tree-status')) return;
    if (inside(event, 'data-tree-toggle')) {
      toggle(row);
      return;
    }
    pressed = row.node.id;
    select(row);
  }

  function handleDblclick(event: MouseEvent, row: TreeRow) {
    const own = pressed === row.node.id;
    // Четыре быстрых нажатия дают второй dblclick — открытие всё равно одно.
    pressed = null;
    if (own && !PARTS.some((mark) => inside(event, mark))) activate(row);
  }

  const NAVIGATION = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];

  function handleKeydown(event: KeyboardEvent, row: TreeRow) {
    // Клавиши кнопок узла — их собственные; сочетания — браузера и хоста.
    if (event.target !== event.currentTarget) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === ' ' || row.node.selectable === false) select(row);
      else activate(row);
      return;
    }
    if (!NAVIGATION.includes(event.key)) return;
    event.preventDefault();
    const action = treeKeyAction(rows, row.node.id, event.key);
    if (action?.type === 'focus') rowElement(action.id)?.focus();
    else if (action) toggle(row);
  }

  function retry(event: MouseEvent, node: TreeNode) {
    if (event.detail <= 1) onLoad?.(node);
  }

  const indent = (level: number) => `padding-inline-start: ${(level - 1) * 16}px`;
  const ROW = 'flex h-8 items-center gap-2 pe-2 pointer-coarse:h-11';
</script>

<!-- relative: скрытое объявление — absolute, без опоры оно растянуло бы прокрутку страницы. -->
<div class={cn('relative w-full min-w-0 text-body-md text-on-surface', className)}>
  <div bind:this={root} role="tree" aria-label={label}>
    {#each rows as row, index (row.node.id)}
      {@const { node, status } = row}
      {@const active = selected === node.id}
      {@const hasBadge = node.badge !== undefined && node.badge !== ''}
      <div
        role="treeitem"
        data-node-id={node.id}
        tabindex={tabStop === node.id ? 0 : -1}
        aria-label={hasBadge ? `${node.label} ${node.badge}` : node.label}
        aria-level={row.level}
        aria-setsize={row.setSize}
        aria-posinset={row.posInSet}
        aria-expanded={row.expandable ? row.expanded : undefined}
        aria-selected={node.selectable === false ? undefined : active}
        aria-busy={node.state === 'loading' || undefined}
        aria-describedby={status ? `${uid}-${index}` : undefined}
        class="group/tree-node touch-manipulation outline-none select-none"
        onclick={(event) => handleClick(event, row)}
        ondblclick={(event) => handleDblclick(event, row)}
        onkeydown={(event) => handleKeydown(event, row)}
        onfocusin={() => (focusPath = pathOf(node.id))}
      >
        <div
          class={cn(
            ROW,
            'group/tree-row cursor-pointer rounded-xs hover:bg-on-surface/8',
            'group-focus-visible/tree-node:outline-2 group-focus-visible/tree-node:-outline-offset-2 group-focus-visible/tree-node:outline-primary',
            active && 'bg-secondary-container text-on-secondary-container hover:bg-secondary-container'
          )}
          style={indent(row.level)}
        >
          <!-- Стрелка — для мыши; с клавиатуры раскрывают → и ←, состояние несёт aria-expanded. -->
          <span
            class="-me-2 flex h-full w-7 shrink-0 items-center justify-center pointer-coarse:w-11"
            data-tree-toggle={row.expandable ? '' : undefined}
            aria-hidden="true"
          >
            {#if row.expandable}
              <Icon
                icon={faChevronRight}
                size="xs"
                class={cn('transition-transform', !active && 'text-on-surface-variant', row.expanded && 'rotate-90')}
              />
            {/if}
          </span>
          {#if node.icon}
            <Icon
              icon={node.icon}
              size={undefined}
              class={cn('w-5 shrink-0', !active && 'text-on-surface-variant')}
              aria-hidden="true"
            />
          {/if}
          <span class="min-w-0 flex-1 truncate" title={node.label}>{node.label}</span>
          {#if hasBadge}
            <span class={cn('shrink-0 text-label-sm', !active && 'text-on-surface-variant')}>{node.badge}</span>
          {/if}
          {#if actions}
            <span
              data-tree-actions
              class="invisible flex shrink-0 cursor-auto items-center group-focus-within/tree-node:visible group-hover/tree-row:visible pointer-coarse:visible"
              use:tabReach={tabStop === node.id}
            >
              {@render actions(node)}
            </span>
          {/if}
        </div>
        {#if status}
          <!-- Внутри узла, но не часть строки: нажатие узел не выбирает, наведение не подсвечивает. -->
          <div data-tree-status class={cn(ROW, 'text-on-surface-variant')} style={indent(row.level + 1)}>
            <span class="w-5 shrink-0 pointer-coarse:w-9"></span>
            {#if status === 'loading'}<Loading size="sm" class="shrink-0" aria-hidden="true" />{/if}
            <span id="{uid}-{index}" class={cn('min-w-0 truncate', status === 'error' && 'text-error')}>
              {statusText[status]}
            </span>
            {#if status === 'error'}
              <button
                type="button"
                aria-label="{retryLabel}: {node.label}"
                tabindex={tabStop === node.id ? 0 : -1}
                class="h-7 shrink-0 cursor-pointer rounded-xs px-2 text-label-md text-primary hover:bg-primary/8 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary pointer-coarse:h-11"
                onclick={(event) => retry(event, node)}
              >
                {retryLabel}
              </button>
            {/if}
          </div>
        {/if}
      </div>
    {:else}
      <div role="none" class={cn(ROW, 'px-2 text-on-surface-variant')}>{emptyText}</div>
    {/each}
  </div>
  <span class="sr-only" role="status">{announcement}</span>
</div>
