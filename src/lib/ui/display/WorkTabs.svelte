<script lang="ts">
  import type { Snippet } from 'svelte';
  import { faCircle, faXmark } from '@fortawesome/free-solid-svg-icons';
  import { cn } from '../utils/cn';
  import Icon from './Icon.svelte';
  import type { WorkTab } from './work-tabs';

  /**
   * Полоса рабочих вкладок, как в редакторах кода: временные (курсивом) и закреплённые.
   *
   * Полоса только рисует и сообщает о нажатиях: список и активную вкладку меняет хост, правила
   * (одна временная, предел, вопрос перед закрытием) — тоже его. Панель вкладки рисует хост,
   * поэтому `aria-controls` здесь нет.
   */
  interface WorkTabsProps {
    items: WorkTab[];
    /** Активная вкладка; `null` или вкладка не из списка — ни одна не выбрана. */
    value: string | null;
    /** Имя полосы для вспомогательных технологий. */
    label: string;
    closeLabel?: (tab: WorkTab) => string;
    unsavedLabel?: string;
    /** Справа от вкладок, вне прокрутки. */
    end?: Snippet;
    class?: string;
    /** Нажатие, Enter, Space — на неактивной вкладке. */
    onValueChange?: (value: string) => void;
    /** Двойное нажатие по временной (после одного `onValueChange`), Enter на активной временной. */
    onPin?: (value: string) => void;
    /** Крестик, средняя кнопка мыши, Delete. */
    onClose?: (value: string) => void;
  }

  let {
    items,
    value,
    label,
    closeLabel = (tab) => `Close ${tab.label}`,
    unsavedLabel = 'Unsaved changes',
    end,
    class: className,
    onValueChange,
    onPin,
    onClose,
  }: WorkTabsProps = $props();

  let strip: HTMLElement;

  const values = $derived(items.map((t) => t.value));
  /** Активная вкладка, если она есть в списке. */
  const shown = $derived(value !== null && values.includes(value) ? value : null);

  const itemElement = (id: string) =>
    [...strip.children].find((el): el is HTMLElement => (el as HTMLElement).dataset.workTab === id);

  // --- Прокрутка ---

  /** Своя, а не `scrollIntoView`: тот двигает и страницу. */
  function reveal(id: string) {
    const item = itemElement(id)?.getBoundingClientRect();
    if (!item) return;
    const box = strip.getBoundingClientRect();
    if (item.left < box.left) strip.scrollLeft += item.left - box.left;
    else if (item.right > box.right) strip.scrollLeft += item.right - box.right;
  }

  /** Дольше системного промежутка между нажатиями двойного. */
  const DOUBLE_CLICK_MS = 500;

  $effect(() => {
    if (shown === null) return;
    const id = shown;
    if (pressed !== id) {
      reveal(id);
      return;
    }
    // Нажали на вкладку, видную частично: сдвинь её сразу — второе нажатие попадёт в соседнюю.
    const timer = setTimeout(() => reveal(id), DOUBLE_CLICK_MS);
    return () => clearTimeout(timer);
  });

  // Полоса сузилась: активная, которая была видна, остаётся видимой. Если её уже увели
  // прокруткой, полоса не прыгает. Без ResizeObserver (старые тестовые среды) — молча.
  $effect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    let width = 0;
    const observer = new ResizeObserver(() => {
      const box = strip.getBoundingClientRect();
      const item = shown === null ? undefined : itemElement(shown)?.getBoundingClientRect();
      const wasVisible = item && item.left >= box.left - 1 && item.right <= box.left + width + 1;
      width = box.right - box.left;
      if (wasVisible) reveal(shown!);
    });
    observer.observe(strip);
    return () => observer.disconnect();
  });

  /** Полосы прокрутки нет, а у обычной мыши — одно вертикальное колесо. */
  function handleWheel(event: WheelEvent) {
    if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const before = strip.scrollLeft;
    strip.scrollLeft += event.deltaY;
    if (strip.scrollLeft !== before) event.preventDefault();
  }

  // --- Фокус: одна остановка Tab на полосу ---

  let focused = $state<string | null>(null);

  const tabStop = $derived(
    focused !== null && values.includes(focused) ? focused : (shown ?? values[0] ?? null)
  );

  function focusTab(id: string) {
    itemElement(id)?.querySelector<HTMLElement>('[role=tab]')?.focus();
    reveal(id);
  }

  function handleFocusout(event: FocusEvent) {
    if (!strip.contains(event.relatedTarget as Node | null)) focused = null;
  }

  // Вкладка с фокусом может уйти из DOM вместе с ним: запоминаем до обновления, возвращаем после.
  let hadFocus = false;
  $effect.pre(() => {
    void values;
    hadFocus = !!strip?.contains(document.activeElement);
  });
  $effect(() => {
    void values;
    // Фокус, который хост сам увёл в другое место, не отбираем.
    const lost = hadFocus && (!document.activeElement || document.activeElement === document.body);
    hadFocus = false;
    if (!lost) return;
    focused = null;
    if (tabStop !== null) focusTab(tabStop);
  });

  // --- Действия ---

  /** Вкладка, на которую пришлось первое нажатие: двойное считается только на ней же. */
  let pressed: string | null = null;

  function activate(tab: WorkTab) {
    if (tab.value !== value) onValueChange?.(tab.value);
  }

  function handleClick(event: MouseEvent, tab: WorkTab) {
    // Второе нажатие двойного: активация уже была, а под указателем могла оказаться другая вкладка.
    if (event.detail > 1) return;
    pressed = tab.value;
    activate(tab);
  }

  function handleDblclick(tab: WorkTab) {
    const own = pressed === tab.value;
    // Четыре быстрых нажатия дают второй dblclick — закрепление всё равно одно.
    pressed = null;
    if (own && !tab.pinned) onPin?.(tab.value);
  }

  function close(event: MouseEvent, tab: WorkTab) {
    // Под второе нажатие двойного приезжает соседняя вкладка: её не закрываем.
    if (event.detail > 1) return;
    pressed = null;
    onClose?.(tab.value);
  }

  function handleMousedown(event: MouseEvent) {
    // Иначе средняя кнопка включит автопрокрутку.
    if (event.button === 1) event.preventDefault();
  }

  function handleAuxclick(event: MouseEvent, tab: WorkTab) {
    if (event.button !== 1) return;
    event.preventDefault();
    close(event, tab);
  }

  function handleKeydown(event: KeyboardEvent, tab: WorkTab) {
    // Сочетания — браузера и хоста.
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const index = values.indexOf(tab.value);
    const last = values.length - 1;
    const target = {
      ArrowLeft: index > 0 ? index - 1 : last,
      ArrowRight: index < last ? index + 1 : 0,
      Home: 0,
      End: last,
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      focusTab(values[target]);
      return;
    }

    if (!['Enter', ' ', 'Delete'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.key === 'Delete') onClose?.(tab.value);
    else if (tab.value !== value) activate(tab);
    else if (event.key === 'Enter' && !tab.pinned) onPin?.(tab.value);
  }

  const FOCUS = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
</script>

<div
  class={cn('flex h-9 w-full min-w-0 border-b border-outline-variant text-body-md pointer-coarse:h-11', className)}
>
  <!-- tabindex: иначе прокручиваемый блок сам становится остановкой Tab (Firefox). -->
  <div
    bind:this={strip}
    role="tablist"
    aria-label={label}
    tabindex="-1"
    class="flex min-w-0 flex-1 scrollbar-none overflow-x-auto overflow-y-hidden outline-none"
    onwheel={handleWheel}
    onfocusout={handleFocusout}
  >
    {#each items as tab (tab.value)}
      {@const active = tab.value === value}
      <div
        role="presentation"
        data-work-tab={tab.value}
        class={cn(
          'group/work-tab relative flex max-w-55 shrink-0 border-e border-outline-variant',
          active ? 'text-on-surface' : 'text-on-surface-variant hover:bg-on-surface/8 hover:text-on-surface'
        )}
        onmousedown={handleMousedown}
        onauxclick={(event) => handleAuxclick(event, tab)}
        onfocusin={() => (focused = tab.value)}
      >
        <div
          role="tab"
          data-tab-value={tab.value}
          tabindex={tabStop === tab.value ? 0 : -1}
          aria-selected={active}
          class={cn(
            'flex min-w-0 flex-1 cursor-pointer touch-manipulation items-center gap-2 ps-3 select-none',
            FOCUS,
            !tab.pinned && 'italic'
          )}
          onclick={(event) => handleClick(event, tab)}
          ondblclick={() => handleDblclick(tab)}
          onkeydown={(event) => handleKeydown(event, tab)}
        >
          {#if tab.icon}
            <Icon icon={tab.icon} size="sm" class="shrink-0" aria-hidden="true" />
          {/if}
          <span class="min-w-0 truncate" title={tab.label}>{tab.label}</span>
          {#if tab.dirty}<span class="sr-only">{` ${unsavedLabel}`}</span>{/if}
        </div>
        <!-- С клавиатуры закрывает Delete. Нажатие мышью фокус не забирает: он остаётся в работе. -->
        <button
          type="button"
          tabindex="-1"
          aria-label={closeLabel(tab)}
          class={cn(
            'relative grid w-8 shrink-0 cursor-pointer touch-manipulation place-items-center pointer-coarse:w-11',
            FOCUS
          )}
          onmousedown={(event) => event.preventDefault()}
          onclick={(event) => close(event, tab)}
        >
          <!-- focus-visible: после нажатия мышью фокус остаётся на вкладке, а точка должна вернуться. -->
          <span
            class={cn(
              'grid h-5 w-5 place-items-center rounded-xs hover:bg-on-surface/8',
              tab.dirty &&
                'opacity-0 group-hover/work-tab:opacity-100 group-has-focus-visible/work-tab:opacity-100 pointer-coarse:opacity-100'
            )}
          >
            <Icon icon={faXmark} size="sm" class="" />
          </span>
          {#if tab.dirty}
            <!-- На сенсорном экране крестик виден всегда, точка — у его угла. -->
            <span
              class={cn(
                'pointer-events-none absolute inset-0 grid place-items-center text-[8px]',
                'not-pointer-coarse:group-hover/work-tab:opacity-0 not-pointer-coarse:group-has-focus-visible/work-tab:opacity-0',
                'pointer-coarse:translate-x-2.5 pointer-coarse:-translate-y-2.5'
              )}
              aria-hidden="true"
              data-work-tab-dirty
            >
              <Icon icon={faCircle} size={undefined} class="" />
            </span>
          {/if}
        </button>
        {#if active}
          <span class="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-primary"></span>
        {/if}
      </div>
    {/each}
  </div>
  {#if end}
    <!-- -ms-px: граница ложится на границу последней вкладки, а не рядом с ней. -->
    <div class="relative -ms-px flex shrink-0 items-center border-s border-outline-variant">{@render end()}</div>
  {/if}
</div>
