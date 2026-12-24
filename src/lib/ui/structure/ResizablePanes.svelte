<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { cn } from '../utils/cn';
  import { fitPanes, flexIndex, paneBounds, resizePane, type PaneSizes, type PaneSpec } from './panes';

  interface ResizablePanesProps {
    /** Области по порядку; ровно одна с `flex`. Содержимое привязано к `id`. */
    panes: PaneSpec[];
    pane: Snippet<[string]>;
    direction?: 'horizontal' | 'vertical';
    /** Размеры, заданные человеком. Показанные могут быть меньше, если места не хватает. */
    sizes?: PaneSizes;
    /** Название разделителя; за ним следует `label` области, которую он меняет. */
    resizeLabel?: string;
    class?: string;
    /** Человек изменил размер: в конце перетаскивания, по клавише, по двойному нажатию. */
    onSizesChange?: (sizes: PaneSizes) => void;
  }

  let {
    panes,
    pane,
    direction = 'horizontal',
    sizes = $bindable(),
    resizeLabel = 'Resize',
    class: className,
    onSizesChange,
  }: ResizablePanesProps = $props();

  const SEPARATOR = 1;
  const STEP = 16;
  const BIG_STEP = 64;

  interface Drag {
    /** Область, которую меняет разделитель. */
    id: string;
    pointerId: number;
    start: number;
    base: PaneSizes;
    next: PaneSizes;
  }

  let root: HTMLDivElement;
  let box = $state.raw<{ width: number; height: number } | null>(null);
  let drag = $state.raw<Drag | null>(null);

  const horizontal = $derived(direction === 'horizontal');
  const flex = $derived(flexIndex(panes));
  // До первого измерения места «сколько угодно»: показываются желаемые размеры.
  const container = $derived(
    box ? Math.max(0, (horizontal ? box.width : box.height) - SEPARATOR * (panes.length - 1)) : Infinity,
  );
  const wanted = $derived(drag?.next ?? sizes ?? {});
  const shown = $derived(fitPanes(panes, wanted, container));

  $effect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      // Контейнер скрыт: размеры остаются прежними до показа.
      if (contentRect.width > 0 && contentRect.height > 0) box = contentRect;
    });
    observer.observe(root);
    return () => observer.disconnect();
  });

  // Область убрали посреди перетаскивания: её разделителя больше нет, pointerup не придёт.
  $effect(() => {
    if (drag && !panes.some((p) => p.id === drag?.id)) untrack(finish);
  });

  function commit(next: PaneSizes) {
    sizes = next;
    onSizesChange?.(next);
  }

  /** Номер разделителя, который меняет область: слева от `flex` он после неё, справа — перед ней. */
  function separatorOf(id: string) {
    const index = panes.findIndex((p) => p.id === id);
    return index < flex ? index : index - 1;
  }

  const position = (event: PointerEvent) => (horizontal ? event.clientX : event.clientY);

  function start(event: PointerEvent, id: string) {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const base = sizes ?? {};
    drag = { id, pointerId: event.pointerId, start: position(event), base, next: base };
  }

  function move(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const delta = position(event) - drag.start;
    drag = { ...drag, next: resizePane(panes, drag.base, separatorOf(drag.id), delta, container) };
  }

  function end(event: PointerEvent) {
    if (event.pointerId === drag?.pointerId) finish();
  }

  function finish() {
    if (!drag) return;
    const { id, base, next } = drag;
    drag = null;
    if (!Object.is(next[id], base[id])) commit(next);
  }

  function onkeydown(event: KeyboardEvent, id: string) {
    if (drag || event.altKey || event.ctrlKey || event.metaKey) return;
    const step = event.shiftKey ? BIG_STEP : STEP;
    const separator = separatorOf(id);
    const towardsEnd = separator < flex ? 1 : -1;
    let delta: number;
    if (event.key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) delta = -step;
    else if (event.key === (horizontal ? 'ArrowRight' : 'ArrowDown')) delta = step;
    else if (event.key === 'Home') delta = -Infinity * towardsEnd;
    else if (event.key === 'End') delta = Infinity * towardsEnd;
    else return;
    event.preventDefault();
    const base = sizes ?? {};
    const next = resizePane(panes, base, separator, delta, container);
    if (!Object.is(next[id], base[id])) commit(next);
  }

  function reset(id: string) {
    if (!sizes || !(id in sizes)) return;
    const { [id]: _removed, ...rest } = sizes;
    commit(rest);
  }
</script>

{#snippet separator(spec: PaneSpec)}
  {@const bounds = paneBounds(panes, wanted, spec.id, container)}
  {@const now = shown[spec.id]}
  <!-- Линия 1px; ::before — зона захвата 9px поверх соседних областей, ::after — подсветка. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    role="separator"
    tabindex="0"
    aria-label={spec.label ? `${resizeLabel} ${spec.label}` : resizeLabel}
    aria-orientation={horizontal ? 'vertical' : 'horizontal'}
    aria-valuenow={Math.round(now)}
    aria-valuemin={Math.round(bounds.min)}
    aria-valuemax={Math.round(Number.isFinite(bounds.max) ? bounds.max : now)}
    class={cn(
      'relative z-10 shrink-0 touch-none select-none bg-outline-variant outline-none',
      "before:absolute before:content-['']",
      "after:absolute after:bg-primary after:opacity-0 after:transition-opacity after:content-['']",
      'hover:after:opacity-100 focus-visible:after:opacity-100',
      horizontal
        ? 'w-px cursor-col-resize before:inset-y-0 before:-inset-x-1 after:inset-y-0 after:-inset-x-px'
        : 'h-px cursor-row-resize before:inset-x-0 before:-inset-y-1 after:inset-x-0 after:-inset-y-px',
      drag?.id === spec.id && 'after:opacity-100',
    )}
    onpointerdown={(e) => start(e, spec.id)}
    onpointermove={move}
    onpointerup={end}
    onpointercancel={end}
    onlostpointercapture={end}
    ondblclick={() => reset(spec.id)}
    onkeydown={(e) => onkeydown(e, spec.id)}
  ></div>
{/snippet}

<div
  bind:this={root}
  class={cn(
    'flex h-full min-h-0 w-full min-w-0 overflow-hidden',
    horizontal ? 'flex-row' : 'flex-col',
    drag && 'select-none',
    className,
  )}
>
  {#each panes as spec, i (spec.id)}
    {#if i > flex}{@render separator(spec)}{/if}
    <div
      class="min-h-0 min-w-0 shrink-0 overflow-hidden"
      style:flex-grow={i === flex ? 1 : 0}
      style:flex-basis={i === flex ? '0px' : `${shown[spec.id]}px`}
    >
      {@render pane(spec.id)}
    </div>
    {#if i < flex}{@render separator(spec)}{/if}
  {/each}
</div>
