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
    /** Закрывая активную вкладку, хост меняет `items` и `value` вместе — см. `value`. */
    items: WorkTab[];
    /**
     * Активная вкладка; `null` или вкладка не из списка — ни одна не выбрана.
     *
     * Закрывая активную вкладку, хост меняет `items` и `value` вместе, в одном обновлении: фокус с
     * закрытой уходит на активную, а если новой активной ещё нет — на первую, и там остаётся.
     */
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
    /** Крестик, средняя кнопка мыши, Delete. Не передан — крестика нет. */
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

  $effect(() => {
    // Нажатую показывает `awaitSecondClick`, когда второго нажатия уже не ждут.
    if (shown !== null && shown !== pressed) reveal(shown);
  });

  // --- Окно двойного нажатия ---

  /** Обычный системный промежуток между нажатиями двойного. */
  const DOUBLE_CLICK_MS = 500;

  /** Вкладка, на которую пришлось первое нажатие: двойное считается только на ней же. */
  let pressed: string | null = null;
  /** Нажатая вкладка, которую ещё предстоит показать. */
  let toReveal: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * До конца окна полоса стоит: сдвинь её сразу — второе нажатие по вкладке, видной частично,
   * попадёт в соседнюю. После него нажатие забывается: следующее двойное могло начаться вне вкладок.
   */
  function awaitSecondClick() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      pressed = null;
      if (toReveal !== null && toReveal === shown) reveal(toReveal);
      toReveal = null;
    }, DOUBLE_CLICK_MS);
  }
  $effect(() => () => clearTimeout(timer));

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

  /**
   * Человек листает полосу сам: отложенный показ нажатой вкладки это отменил бы. Узнаём по вводу
   * (колесо, тачпад, палец), а не по `scroll`: его даёт и собственная прокрутка.
   */
  const keepScroll = () => (toReveal = null);

  /** Полосы прокрутки нет, а у обычной мыши — одно вертикальное колесо. */
  function handleWheel(event: WheelEvent) {
    if (event.ctrlKey) return;
    if (event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
      keepScroll();
      return;
    }
    const before = strip.scrollLeft;
    strip.scrollLeft += event.deltaY;
    if (strip.scrollLeft === before) return;
    event.preventDefault();
    keepScroll();
  }

  // --- Фокус: одна остановка Tab на полосу ---

  let focused = $state<string | null>(null);

  const tabStop = $derived(
    focused !== null && values.includes(focused) ? focused : (shown ?? values[0] ?? null)
  );

  function focusTab(id: string, options?: FocusOptions) {
    // Фокус ушёл дальше — показывать нажатую вкладку незачем.
    toReveal = null;
    itemElement(id)?.querySelector<HTMLElement>('[role=tab]')?.focus(options);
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
    if (tabStop !== null) focusTab(tabStop, { preventScroll: true });
  });

  // --- Действия ---

  function activate(tab: WorkTab) {
    if (tab.value !== value) onValueChange?.(tab.value);
  }

  function handleClick(event: MouseEvent, tab: WorkTab) {
    // Второе нажатие двойного: активация уже была, а под указателем могла оказаться другая вкладка.
    if (event.detail > 1) return;
    pressed = toReveal = tab.value;
    awaitSecondClick();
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
    // Второе нажатие началось в срок, но кнопку могут отпустить и позже.
    if (event.detail > 1 && timer !== undefined) awaitSecondClick();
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

{#snippet dot(place: string)}
  <span class={cn('grid place-items-center text-[8px]', place)} aria-hidden="true" data-work-tab-dirty>
    <Icon icon={faCircle} size={undefined} class="" />
  </span>
{/snippet}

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
    ontouchmove={keepScroll}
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
          aria-keyshortcuts={onClose ? 'Delete' : undefined}
          class={cn(
            'flex min-w-0 flex-1 cursor-pointer touch-manipulation items-center gap-2 ps-3 select-none',
            FOCUS,
            !onClose && !tab.dirty && 'pe-3',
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
        {#if onClose}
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
            <!-- focus-visible: после нажатия мышью фокус остаётся на вкладке, а точка должна вернуться.
                 Соседство вкладки и кнопки, а не :has(): его нет в старых WebView. -->
            <span
              class={cn(
                'grid h-5 w-5 place-items-center rounded-xs hover:bg-on-surface/8',
                tab.dirty &&
                  'opacity-0 group-hover/work-tab:opacity-100 [[role=tab]:focus-visible+button_&]:opacity-100 pointer-coarse:opacity-100'
              )}
            >
              <Icon icon={faXmark} size="sm" class="" />
            </span>
            {#if tab.dirty}
              <!-- На сенсорном экране крестик виден всегда, точка — у его угла. -->
              {@render dot(
                cn(
                  'pointer-events-none absolute inset-0',
                  'not-pointer-coarse:group-hover/work-tab:opacity-0 not-pointer-coarse:[[role=tab]:focus-visible+button_&]:opacity-0',
                  'pointer-coarse:translate-x-2.5 pointer-coarse:-translate-y-2.5'
                )
              )}
            {/if}
          </button>
        {:else if tab.dirty}
          {@render dot('w-8 shrink-0')}
        {/if}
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
