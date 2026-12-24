<script lang="ts">
  /**
   * Терминал на xterm.js 6: рисует вывод программы и отдаёт наружу ввод человека. Занимает всю
   * область родителя, у которого должна быть своя высота.
   *
   * Откуда берутся данные, компонент не знает. Хост читает поток и ждёт каждую часть:
   * `for await (part) await term.write(part)` — так быстрый вывод не копится в памяти. Поэтому
   * обещание `write` завершается всегда: и до загрузки библиотеки, и после снятия компонента, и
   * если библиотека не загрузилась (тогда вывод пропадает, а в консоли — одна ошибка).
   *
   * Вывод — недоверенный: ссылки из него не открываются, заголовок окна и буфер обмена ему
   * недоступны.
   */
  import { onMount } from 'svelte';
  import type { FitAddon } from '@xterm/addon-fit';
  import type { Terminal as XTerm } from '@xterm/xterm';
  import { cn } from '../ui/utils/cn';
  import { applyCtrl, keySequence, type TerminalKey } from './keys';
  import { readTerminalTheme } from './theme';
  import TerminalKeys from './TerminalKeys.svelte';

  interface TerminalProps {
    /** Имя терминала для скринридера. */
    label: string;
    /** Ввод не принимается, вывод остаётся. */
    disabled?: boolean;
    /** Ряд клавиш Esc, Tab, Ctrl и стрелок; `auto` — когда указатель грубый (палец). */
    keyRow?: 'auto' | boolean;
    keyLabels?: Partial<Record<TerminalKey | 'ctrl', string>>;
    /** Сколько строк хранится выше экрана. */
    scrollback?: number;
    maxCols?: number;
    maxRows?: number;
    class?: string;
    /**
     * Ввод человека и ответы терминала на запросы программы — всё, что надо отправить ей. Обычно
     * строка; байты — отчёты мыши в старом формате.
     */
    onData?: (data: string | Uint8Array) => void;
    /** Размер в символах: после первого замера и при каждой настоящей смене. */
    onResize?: (size: { cols: number; rows: number }) => void;
  }

  let {
    label,
    disabled = false,
    keyRow = 'auto',
    keyLabels = {},
    scrollback = 5000,
    maxCols = 500,
    maxRows = 200,
    class: className,
    onData,
    onResize,
  }: TerminalProps = $props();

  let host: HTMLDivElement;
  let xterm = $state.raw<XTerm | null>(null);
  let fitAddon: FitAddon | null = null;
  // Снят или не загрузился: писать больше некуда.
  let closed = false;

  let coarse = $state(false);
  let narrow = $state(false);
  let ctrl = $state(false);
  const showKeys = $derived(keyRow === 'auto' ? coarse : keyRow);
  const fontSize = $derived(narrow ? 14 : 13);

  // --- Вывод ---

  interface Part {
    data: string | Uint8Array;
    done: () => void;
    fail: (error: unknown) => void;
  }

  // Части, пришедшие до загрузки библиотеки.
  let queue: Part[] = [];
  // Незавершённые обещания: xterm после снятия может и не позвать обратно.
  const pending = new Set<() => void>();

  function send(target: XTerm, { data, done, fail }: Part) {
    try {
      target.write(data, done);
    } catch (error) {
      // Хост писал, не дожидаясь, и накопил больше 50 МБ: xterm часть отбросил.
      fail(error);
    }
  }

  function enqueue(data: string | Uint8Array, after?: () => void): Promise<void> {
    if (closed) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const settle = () => {
        pending.delete(settle);
        resolve();
      };
      pending.add(settle);
      const part: Part = {
        data,
        done: () => {
          if (!closed) after?.();
          settle();
        },
        fail: (error) => {
          pending.delete(settle);
          reject(error);
        },
      };
      if (xterm) send(xterm, part);
      else queue.push(part);
    });
  }

  function close() {
    closed = true;
    queue = [];
    for (const settle of [...pending]) settle();
  }

  /**
   * Пишет часть вывода и завершается, когда она обработана. Байты отдаются как есть: символ,
   * разрезанный между частями, терминал склеит сам.
   */
  export function write(data: string | Uint8Array): Promise<void> {
    return enqueue(data);
  }

  /** Стирает всё, что записано до вызова, кроме текущей строки. */
  export function clear(): void {
    // Через очередь записи: иначе ещё не обработанные части появились бы после очистки.
    enqueue('', () => xterm?.clear()).catch(() => {});
  }

  let focusOnReady = false;

  export function focus(): void {
    if (xterm) xterm.focus();
    else focusOnReady = true;
  }

  // --- Размер ---

  let size: { cols: number; rows: number } | null = null;
  let frame = 0;

  /** Размер в символах; `null` до первого замера. */
  export function getSize(): { cols: number; rows: number } | null {
    return size && { ...size };
  }

  function measure() {
    // Скрытая область размера не имеет: программе незачем знать об одном столбце.
    if (!xterm || !fitAddon || !host.clientWidth || !host.clientHeight) return;
    const proposed = fitAddon.proposeDimensions();
    if (!proposed || !Number.isFinite(proposed.cols) || !Number.isFinite(proposed.rows)) return;
    const cols = Math.min(proposed.cols, maxCols);
    const rows = Math.min(proposed.rows, maxRows);
    if (size?.cols === cols && size.rows === rows) return;
    size = { cols, rows };
    xterm.resize(cols, rows);
    onResize?.({ cols, rows });
  }

  function scheduleMeasure() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      measure();
    });
  }

  // --- Ввод ---

  function handleData(data: string) {
    // Залипший Ctrl достаётся одному символу. Вставка длиннее, а ответы терминала на запросы
    // программы (они приходят сюда же, и xterm их не помечает) начинаются с ESC.
    if (ctrl && !data.startsWith('\x1b') && [...data].length === 1) {
      ctrl = false;
      data = applyCtrl(data);
    }
    onData?.(data);
  }

  function handleKey(key: TerminalKey) {
    if (!xterm) return;
    const sequence = keySequence(key, { ctrl, appCursor: xterm.modes.applicationCursorKeysMode });
    ctrl = false;
    xterm.input(sequence);
  }

  // --- Жизнь компонента ---

  $effect(() => {
    const queries = [
      { query: window.matchMedia('(pointer: coarse)'), set: (v: boolean) => (coarse = v) },
      { query: window.matchMedia('(max-width: 768px)'), set: (v: boolean) => (narrow = v) },
    ];
    const stops = queries.map(({ query, set }) => {
      const onChange = (event: { matches: boolean }) => set(event.matches);
      set(query.matches);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    });
    return () => stops.forEach((stop) => stop());
  });

  $effect(() => {
    if (disabled || !showKeys) ctrl = false;
  });

  $effect(() => {
    if (!xterm) return;
    xterm.options.disableStdin = disabled;
    xterm.options.scrollback = scrollback;
  });

  $effect(() => {
    xterm?.textarea?.setAttribute('aria-label', label);
  });

  $effect(() => {
    if (!xterm) return;
    xterm.options.fontSize = fontSize;
    // Читаются здесь, чтобы замер повторился и при смене пределов.
    void maxCols;
    void maxRows;
    scheduleMeasure();
  });

  /** Создаёт терминал; возвращает его уборку. */
  function open(Terminal: typeof XTerm, Fit: typeof FitAddon): () => void {
    const term = new Terminal({
      theme: readTerminalTheme(host),
      minimumContrastRatio: 4.5,
      fontFamily: getComputedStyle(host).fontFamily,
      fontSize,
      scrollback,
      disableStdin: disabled,
      // По умолчанию xterm спрашивает и открывает окно, а ссылку прислала программа.
      linkHandler: { activate: () => {} },
    });
    const fit = new Fit();
    term.loadAddon(fit);
    term.onData(handleData);
    term.onBinary((data) => onData?.(Uint8Array.from(data, (char) => char.charCodeAt(0))));
    // Без ввода Tab программе не нужен — пусть уводит фокус дальше.
    term.attachCustomKeyEventHandler((event) => !(disabled && event.key === 'Tab'));
    term.open(host);

    let colors = JSON.stringify(term.options.theme);
    const themeObserver = new MutationObserver(() => {
      const theme = readTerminalTheme(host);
      const next = JSON.stringify(theme);
      // На <html> меняют и другое (блокировка прокрутки), а новая тема — полная перерисовка.
      if (next === colors) return;
      colors = next;
      term.options.theme = theme;
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });

    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(host);

    fitAddon = fit;
    xterm = term;
    return () => {
      resizeObserver.disconnect();
      themeObserver.disconnect();
      cancelAnimationFrame(frame);
      xterm = null;
      fitAddon = null;
      term.dispose();
    };
  }

  onMount(() => {
    let stop: (() => void) | undefined;

    // Только в браузере: на сервере именованный импорт из пакета CommonJS падает.
    Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')])
      .then(([{ Terminal }, { FitAddon: Fit }]) => {
        if (!closed) stop = open(Terminal, Fit);
      })
      .catch((error) => {
        if (closed) return;
        console.error('[apartx-ui] Terminal: xterm.js failed to start', error);
        close();
      })
      .then(() => {
        const term = xterm;
        if (!term) return;
        // Сначала размер, потом накопленное: иначе строки легли бы в 80 столбцов. Ошибка в onResize
        // хоста накопленное не задерживает.
        try {
          measure();
        } finally {
          for (const part of queue) send(term, part);
          queue = [];
          if (focusOnReady) term.focus();
        }
      });

    return () => {
      close();
      stop?.();
    };
  });
</script>

<div class={cn('k-terminal flex h-full min-h-0 min-w-0 flex-col', className)}>
  <!-- Терминал вынут из потока: своей высотой он не должен менять область, по которой его меряют. -->
  <div class="relative min-h-0 flex-1 overflow-hidden">
    <div bind:this={host} class="absolute top-0 right-0 bottom-0 left-0"></div>
  </div>
  {#if showKeys}
    <TerminalKeys
      {label}
      labels={keyLabels}
      {ctrl}
      {disabled}
      onCtrlChange={(next) => (ctrl = next)}
      onKey={handleKey}
    />
  {/if}
</div>
