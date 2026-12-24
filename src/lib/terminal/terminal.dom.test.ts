// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import type { Terminal as XTerm } from '@xterm/xterm';
import Harness, { type HarnessApi, type TerminalProps } from './terminal.harness.svelte';

type Size = { cols: number; rows: number };

// Экземпляры xterm, созданные компонентом: содержимое экрана читается из буфера.
const created = vi.hoisted(() => ({ terms: [] as unknown[], proposed: undefined as unknown }));

vi.mock('@xterm/xterm', async (importOriginal) => {
  const real = await importOriginal<any>();
  const Base = (real.Terminal ?? real.default.Terminal) as new (options: unknown) => object;
  return {
    Terminal: class extends Base {
      constructor(options: unknown) {
        super(options);
        created.terms.push(this);
      }
    },
  };
});

// jsdom размеров не знает: предложенный размер задаёт тест.
vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class {
    activate() {}
    dispose() {}
    proposeDimensions() {
      return created.proposed;
    }
  },
}));

let comp: Record<string, unknown> | null = null;
let root: HTMLElement;
let host: HarnessApi;
let term: HarnessApi['term'];
let xterm: XTerm;
let data: (string | Uint8Array)[] = [];
let sizes: Size[] = [];

const media = new Map<string, { matches: boolean; listeners: Set<(e: { matches: boolean }) => void> }>();
function mediaOf(query: string) {
  let entry = media.get(query);
  if (!entry) media.set(query, (entry = { matches: false, listeners: new Set() }));
  return entry;
}
function setMedia(query: string, matches: boolean) {
  const entry = mediaOf(query);
  entry.matches = matches;
  for (const listener of entry.listeners) listener({ matches });
  flushSync();
}
const COARSE = '(pointer: coarse)';
const NARROW = '(max-width: 768px)';

const observers = new Set<{ cb: () => void }>();
let box: { width: number; height: number };

const globals = globalThis as any;
const originals = { matchMedia: window.matchMedia, ResizeObserver: globals.ResizeObserver };

beforeEach(() => {
  media.clear();
  observers.clear();
  created.terms.length = 0;
  created.proposed = undefined;
  box = { width: 800, height: 400 };
  data = [];
  sizes = [];
  window.matchMedia = ((query: string) => {
    const entry = mediaOf(query);
    return {
      get matches() {
        return entry.matches;
      },
      addEventListener: (_: string, fn: any) => entry.listeners.add(fn),
      removeEventListener: (_: string, fn: any) => entry.listeners.delete(fn),
      // xterm следит за плотностью пикселей старыми именами.
      addListener() {},
      removeListener() {},
    };
  }) as unknown as typeof window.matchMedia;
  globals.ResizeObserver = class {
    entry: { cb: () => void };
    constructor(cb: () => void) {
      this.entry = { cb };
    }
    observe() {
      observers.add(this.entry);
    }
    unobserve() {}
    disconnect() {
      observers.delete(this.entry);
    }
  };
  // jsdom пишет в консоль «getContext not implemented»; xterm без canvas обходится.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => box.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => box.height);
});

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  root?.remove();
  document.documentElement.removeAttribute('style');
  document.documentElement.removeAttribute('class');
  vi.restoreAllMocks();
  window.matchMedia = originals.matchMedia;
  globals.ResizeObserver = originals.ResizeObserver;
});

/** Монтирует, не дожидаясь библиотеки. */
function mountCold(props: Partial<TerminalProps> = {}) {
  root = document.createElement('div');
  document.body.appendChild(root);
  comp = mount(Harness, {
    target: root,
    props: {
      initial: {
        label: 'Shell',
        keyRow: true,
        onData: (d: string | Uint8Array) => data.push(d),
        onResize: (s: Size) => sizes.push(s),
        ...props,
      },
      ready: (api: HarnessApi) => {
        host = api;
      },
    },
  });
  flushSync();
  term = host.term;
}

async function mountTerminal(props: Partial<TerminalProps> = {}) {
  mountCold(props);
  await term.write('');
  flushSync();
  xterm = created.terms[0] as XTerm;
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
async function settle() {
  await nextFrame();
  await nextFrame();
  flushSync();
}

const line = (y: number, of = created.terms[0] as XTerm) => of.buffer.active.getLine(y)!.translateToString(true);
const type = (text: string) => {
  xterm.input(text);
  flushSync();
};
const key = (name: string) => root.querySelector<HTMLButtonElement>(`[data-terminal-key="${name}"]`)!;
const press = (name: string) => {
  key(name).click();
  flushSync();
};
const isPressed = () => key('ctrl').getAttribute('aria-pressed');

/** Новый размер области: наблюдатель сообщил, кадр прошёл. */
async function fit(proposed: Size | undefined) {
  created.proposed = proposed;
  for (const { cb } of observers) cb();
  await settle();
}

describe('Terminal: вывод', () => {
  it('write до готовности не теряется и сохраняет порядок', async () => {
    mountCold();
    expect(created.terms).toHaveLength(0);
    const a = term.write('a');
    const b = term.write('b');
    await Promise.all([a, b]);
    expect(line(0)).toBe('ab');
  });

  it('write завершается только после обработки части', async () => {
    await mountTerminal();
    const done = term.write('later');
    expect(line(0)).toBe('');
    await done;
    expect(line(0)).toBe('later');
  });

  it('символ, разрезанный между частями', async () => {
    await mountTerminal();
    const s = new TextEncoder().encode('привет');
    await term.write(s.slice(0, 3));
    await term.write(s.slice(3));
    expect(line(0)).toBe('привет');
  });

  it('разрезанный символ в очереди до готовности', async () => {
    mountCold();
    const s = new TextEncoder().encode('привет');
    await Promise.all([term.write(s.slice(0, 3)), term.write(s.slice(3))]);
    expect(line(0)).toBe('привет');
  });

  it('после снятия компонента write завершается', async () => {
    await mountTerminal();
    const p = term.write('x');
    unmount(comp!);
    comp = null;
    await expect(p).resolves.toBeUndefined();
    await expect(term.write('y')).resolves.toBeUndefined();
  });

  it('снятие до загрузки: write завершается, терминал не создаётся', async () => {
    mountCold();
    const p = term.write('x');
    unmount(comp!);
    comp = null;
    await expect(p).resolves.toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(created.terms).toHaveLength(0);
  });

  it('снятие не оставляет наблюдателей', async () => {
    await mountTerminal();
    expect(observers.size).toBe(1);
    unmount(comp!);
    comp = null;
    expect(observers.size).toBe(0);
    expect(mediaOf(COARSE).listeners.size + mediaOf(NARROW).listeners.size).toBe(0);
  });

  it('снятие отключает наблюдателя темы', async () => {
    // Ошибка из чужого колбэка тест не роняет, поэтому считаются сами наблюдатели за <html>.
    const watching = new Set<MutationObserver>();
    const { observe, disconnect } = MutationObserver.prototype;
    vi.spyOn(MutationObserver.prototype, 'observe').mockImplementation(function (this: MutationObserver, node, init) {
      if (node === document.documentElement) watching.add(this);
      observe.call(this, node, init);
    });
    vi.spyOn(MutationObserver.prototype, 'disconnect').mockImplementation(function (this: MutationObserver) {
      watching.delete(this);
      disconnect.call(this);
    });
    await mountTerminal();
    expect(watching.size).toBe(1);
    unmount(comp!);
    comp = null;
    expect(watching.size).toBe(0);
  });

  it('отброшенная xterm часть (больше 50 МБ без ожидания) — отказ write', async () => {
    await mountTerminal();
    const discarded = new Error('write data discarded');
    vi.spyOn(xterm, 'write').mockImplementation(() => {
      throw discarded;
    });
    await expect(term.write('x')).rejects.toBe(discarded);
    expect(() => term.clear()).not.toThrow();
  });

  it('clear убирает то, что записано до него, и не трогает записанное после', async () => {
    await mountTerminal();
    void term.write('one\r\ntwo\r\n');
    term.clear();
    await term.write('three');
    expect(line(0)).toBe('three');
    expect(line(1)).toBe('');
  });

  it('ссылка из вывода не открывается', async () => {
    await mountTerminal();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true);
    xterm.options.linkHandler!.activate(new MouseEvent('click'), 'https://example.com', {
      start: { x: 1, y: 1 },
      end: { x: 2, y: 1 },
    });
    expect(open).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('Terminal: размер', () => {
  it('предел, без повторов, скрытый блок пропущен', async () => {
    await mountTerminal();
    expect(term.getSize()).toBeNull();
    await fit({ cols: 900, rows: 300 });
    await fit({ cols: 900, rows: 300 });
    await fit(undefined);
    expect(sizes).toEqual([{ cols: 500, rows: 200 }]);
    expect(term.getSize()).toEqual({ cols: 500, rows: 200 });
    expect([xterm.cols, xterm.rows]).toEqual([500, 200]);
  });

  it('первый замер сообщается, даже если совпал с размером по умолчанию', async () => {
    await mountTerminal();
    await fit({ cols: 80, rows: 24 });
    expect(sizes).toEqual([{ cols: 80, rows: 24 }]);
  });

  it('область нулевого размера и NaN не меняют размер', async () => {
    await mountTerminal();
    await fit({ cols: 100, rows: 30 });
    box = { width: 0, height: 0 };
    await fit({ cols: 2, rows: 1 });
    box = { width: 800, height: 400 };
    await fit({ cols: NaN, rows: NaN });
    expect(sizes).toEqual([{ cols: 100, rows: 30 }]);
  });

  it('несколько сообщений за кадр — один замер', async () => {
    await mountTerminal();
    await settle();
    created.proposed = { cols: 10, rows: 5 };
    for (const { cb } of observers) cb();
    created.proposed = { cols: 20, rows: 6 };
    for (const { cb } of observers) cb();
    await settle();
    expect(sizes).toEqual([{ cols: 20, rows: 6 }]);
  });

  it('размер известен раньше, чем пишется накопленное', async () => {
    created.proposed = { cols: 10, rows: 5 };
    mountCold();
    await term.write('0123456789ab');
    expect(line(0)).toBe('0123456789');
    expect(line(1)).toBe('ab');
  });

  it('write из первого onResize идёт после накопленного', async () => {
    created.proposed = { cols: 40, rows: 5 };
    let inside!: Promise<void>;
    mountCold({ onResize: () => (inside = term.write('c')) });
    void term.write('a');
    await term.write('b');
    await inside;
    expect(line(0)).toBe('abc');
  });

  it('clear из первого onResize стирает накопленное', async () => {
    created.proposed = { cols: 40, rows: 5 };
    mountCold({ onResize: () => term.clear() });
    await term.write('one\r\ntwo\r\n');
    await term.write('three');
    expect(line(0)).toBe('three');
    expect(line(1)).toBe('');
  });

  it('шрифт 13px, на узком экране 14px', async () => {
    await mountTerminal();
    expect(xterm.options.fontSize).toBe(13);
    setMedia(NARROW, true);
    expect(xterm.options.fontSize).toBe(14);
  });
});

describe('Terminal: ввод', () => {
  it('ввод человека отдаётся наружу, двоичный — байтами', async () => {
    await mountTerminal();
    type('ls');
    (xterm as any)._core.coreService.triggerBinaryEvent('\x1b[M\xff');
    expect(data).toEqual(['ls', new Uint8Array([0x1b, 0x5b, 0x4d, 0xff])]);
  });

  it('Ctrl залипает на одно нажатие', async () => {
    await mountTerminal();
    press('ctrl');
    expect(isPressed()).toBe('true');
    type('c');
    expect(isPressed()).toBe('false');
    type('c');
    expect(data).toEqual(['\x03', 'c']);
  });

  it('повторное нажатие снимает Ctrl', async () => {
    await mountTerminal();
    press('ctrl');
    press('ctrl');
    expect(isPressed()).toBe('false');
    type('c');
    expect(data).toEqual(['c']);
  });

  it('Ctrl действует на стрелку ряда и снимается', async () => {
    await mountTerminal();
    press('ctrl');
    press('left');
    press('left');
    expect(data).toEqual(['\x1b[1;5D', '\x1b[D']);
    expect(isPressed()).toBe('false');
  });

  it('вставка проходит без изменений и Ctrl не снимает', async () => {
    await mountTerminal();
    press('ctrl');
    xterm.paste('ls');
    await term.write('\x1b[?2004h');
    xterm.paste('c');
    expect(data).toEqual(['ls', '\x1b[200~c\x1b[201~']);
    flushSync();
    expect(isPressed()).toBe('true');
  });

  it('вставка одного символа — не нажатие: Ctrl не снимает', async () => {
    await mountTerminal();
    press('ctrl');
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { getData: () => 'c' } });
    xterm.textarea!.dispatchEvent(event);
    flushSync();
    expect(data).toEqual(['c']);
    expect(isPressed()).toBe('true');
    await new Promise((resolve) => setTimeout(resolve));
    type('c');
    expect(data).toEqual(['c', '\x03']);
  });

  it('ответ xterm на запрос программы проходит и Ctrl не снимает', async () => {
    await mountTerminal();
    press('ctrl');
    await term.write('\x1b[6n');
    flushSync();
    expect(data).toEqual(['\x1b[1;1R']);
    expect(isPressed()).toBe('true');
  });

  it('стрелка следует режиму программы', async () => {
    await mountTerminal();
    await term.write('\x1b[?1h');
    press('up');
    expect(data).toEqual(['\x1bOA']);
  });

  it('клавиша ряда не забирает фокус', async () => {
    await mountTerminal();
    for (const name of ['pointerdown', 'mousedown']) {
      const event = new MouseEvent(name, { bubbles: true, cancelable: true });
      key('esc').dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('disabled: ввода нет, вывод есть', async () => {
    await mountTerminal();
    press('ctrl');
    host.set({ disabled: true });
    flushSync();
    type('a');
    press('esc');
    expect(data).toEqual([]);
    expect(key('esc').disabled).toBe(true);
    expect(isPressed()).toBe('false');
    await term.write('bye');
    expect(line(0)).toBe('bye');
    host.set({ disabled: false });
    flushSync();
    type('a');
    expect(data).toEqual(['a']);
  });

  it('disabled: Tab уходит браузеру, фокус не заперт', async () => {
    await mountTerminal();
    const tab = () => {
      const event = new KeyboardEvent('keydown', { key: 'Tab', keyCode: 9, bubbles: true, cancelable: true });
      xterm.textarea!.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(tab()).toBe(true);
    host.set({ disabled: true });
    flushSync();
    expect(tab()).toBe(false);
  });

  it('focus до готовности исполняется после загрузки', async () => {
    mountCold();
    term.focus();
    await term.write('');
    expect(document.activeElement).toBe((created.terms[0] as XTerm).textarea);
  });

  it('имя поля ввода следует за label', async () => {
    await mountTerminal();
    expect(xterm.textarea!.getAttribute('aria-label')).toBe('Shell');
    host.set({ label: 'Console' });
    flushSync();
    expect(xterm.textarea!.getAttribute('aria-label')).toBe('Console');
  });
});

describe('Terminal: ряд клавиш', () => {
  it('auto — только при грубом указателе', async () => {
    await mountTerminal({ keyRow: 'auto' });
    expect(key('esc')).toBeNull();
    setMedia(COARSE, true);
    expect(key('esc')).not.toBeNull();
    host.set({ keyRow: false });
    flushSync();
    expect(key('esc')).toBeNull();
  });

  it('порядок клавиш и подписи', async () => {
    await mountTerminal({ keyLabels: { up: 'Вверх', ctrl: 'Control' } });
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-terminal-key]')];
    expect(buttons.map((b) => b.dataset.terminalKey)).toEqual(['esc', 'tab', 'ctrl', 'left', 'up', 'down', 'right']);
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent!.trim())).toEqual([
      'Esc',
      'Tab',
      'Control',
      'Left',
      'Вверх',
      'Down',
      'Right',
    ]);
  });

  it('исчезнувший ряд не оставляет залипший Ctrl', async () => {
    await mountTerminal();
    press('ctrl');
    host.set({ keyRow: false });
    flushSync();
    type('c');
    expect(data).toEqual(['c']);
  });
});

describe('Terminal: прокрутка пальцем', () => {
  type Point = [x: number, y: number];

  function touch(name: string, ...points: Point[]) {
    const event = new Event(name, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', { value: points.map(([clientX, clientY]) => ({ clientX, clientY })) });
    root.querySelector('.xterm-screen')!.dispatchEvent(event);
    return event.defaultPrevented;
  }
  /** Ведёт палец по точкам; ответ — забрал ли терминал каждое движение у страницы. */
  function swipe(...points: Point[]) {
    touch('touchstart', points[0]);
    const taken = points.slice(1).map((point) => touch('touchmove', point));
    touch('touchend');
    return taken;
  }

  // Область 400px на 24 строки: строка — 400 / 24 ≈ 16.7px.
  let scrolled: ReturnType<typeof vi.spyOn>;
  async function mountLong(props: Partial<TerminalProps> = {}) {
    await mountTerminal(props);
    await term.write('row\r\n'.repeat(60));
    data.length = 0;
    // Ячейка в jsdom нулевая, и сам xterm с места не сдвинется.
    scrolled = vi.spyOn(xterm, 'scrollLines').mockImplementation(() => {});
  }
  const lines = () => scrolled.mock.calls.reduce((sum: number, [n]: any) => sum + n, 0);

  it('палец вниз показывает прежние строки, страница стоит', async () => {
    await mountLong();
    expect(swipe([50, 100], [50, 110], [50, 135])).toEqual([true, true]);
    expect(lines()).toBe(-2);
    expect(data).toEqual([]);
  });

  it('внизу палец вверх остаётся странице', async () => {
    await mountLong();
    expect(swipe([50, 200], [50, 180], [50, 100])).toEqual([false, false]);
    expect(lines()).toBe(0);
  });

  it('первое же мелкое движение не отдаёт жест странице', async () => {
    await mountLong();
    expect(swipe([50, 100], [50, 102], [50, 120])).toEqual([true, true]);
    expect(lines()).toBe(-1);
    // Прокручивать некуда — страница получает жест сразу.
    expect(swipe([50, 100], [50, 98], [50, 80])).toEqual([false, false]);
  });

  it('нажатие с дрожанием ставит фокус и ничего не прокручивает, прокрутка фокуса не ставит', async () => {
    await mountLong();
    swipe([50, 100], [50, 150]);
    expect(document.activeElement).not.toBe(xterm.textarea);
    scrolled.mockClear();
    swipe([50, 100], [51, 102]);
    expect(document.activeElement).toBe(xterm.textarea);
    expect(lines()).toBe(0);
  });

  it('горизонтальное движение и два пальца — браузеру', async () => {
    await mountLong();
    expect(swipe([50, 100], [80, 110], [80, 200])).toEqual([false, false]);
    touch('touchstart', [50, 100]);
    touch('touchstart', [50, 100], [90, 100]);
    expect(touch('touchmove', [50, 150], [90, 150])).toBe(false);
    expect(touch('touchmove', [50, 200])).toBe(false);
    expect(lines()).toBe(0);
  });

  it('второй палец лёг вне терминала — жест брошен, даже когда его убрали', async () => {
    await mountLong();
    touch('touchstart', [50, 100]);
    // Свой touchstart второй палец присылает другому элементу, а в touches виден и здесь.
    expect(touch('touchmove', [50, 150], [300, 700])).toBe(false);
    expect(touch('touchmove', [50, 200])).toBe(false);
    touch('touchend');
    expect(lines()).toBe(0);
    expect(document.activeElement).not.toBe(xterm.textarea);
  });

  it('движение короче строки — нажатие: фокус ставится', async () => {
    await mountLong();
    expect(swipe([50, 100], [50, 110])).toEqual([true]);
    expect(lines()).toBe(0);
    expect(document.activeElement).toBe(xterm.textarea);
  });

  it('прокрутил и вернулся — не нажатие', async () => {
    await mountLong();
    swipe([50, 100], [50, 120], [50, 100]);
    expect(scrolled).toHaveBeenCalledTimes(2);
    expect(document.activeElement).not.toBe(xterm.textarea);
  });

  it('полноэкранной программе уходят стрелки её режима', async () => {
    await mountLong();
    await term.write('\x1b[?1049h');
    expect(swipe([50, 200], [50, 180], [50, 165])).toEqual([true, true]);
    await term.write('\x1b[?1h');
    swipe([50, 100], [50, 120]);
    expect(data).toEqual(['\x1b[B', '\x1b[B', '\x1bOA']);
  });

  it('программа просила мышь — уходит отчёт колеса, а не прокрутка', async () => {
    await mountLong();
    await term.write('\x1b[?1000h\x1b[?1006h');
    const wheel = vi.fn();
    root.addEventListener('wheel', wheel);
    xterm.element!.addEventListener('wheel', wheel);
    expect(swipe([50, 100], [50, 120])).toEqual([true]);
    expect(wheel.mock.calls[0][0]).toMatchObject({ deltaY: -1, deltaMode: 1, clientX: 50, clientY: 120 });
    expect(lines()).toBe(0);
  });

  it('disabled: история читается, даже если программа не вернула мышь; полный экран — странице', async () => {
    await mountLong();
    await term.write('\x1b[?1000h');
    host.set({ disabled: true });
    flushSync();
    expect(swipe([50, 100], [50, 120])).toEqual([true]);
    expect(lines()).toBe(-1);
    await term.write('\x1b[?1049h');
    expect(swipe([50, 100], [50, 120])).toEqual([false]);
    expect(data).toEqual([]);
  });

  it('после снятия касания не слушаются', async () => {
    await mountLong();
    const box = xterm.element!.parentElement!;
    const removed = vi.spyOn(box, 'removeEventListener');
    unmount(comp!);
    comp = null;
    expect(removed.mock.calls.map(([name]) => name)).toEqual(
      expect.arrayContaining(['touchstart', 'touchmove', 'touchend', 'touchcancel', 'paste']),
    );
  });
});

describe('Terminal: тема', () => {
  it('смена темы меняет цвета, не трогая содержимое', async () => {
    await mountTerminal();
    await term.write('keep');
    const html = document.documentElement.style;
    html.setProperty('--color-surface', '#101010');
    html.setProperty('--color-on-surface', '#eeeeee');
    html.setProperty('--color-primary-container', '#204060');
    html.setProperty('--k-terminal-bright-red', '#ff5555');
    await settle();
    expect(xterm.options.theme).toMatchObject({
      background: '#101010',
      foreground: '#eeeeee',
      cursor: '#eeeeee',
      cursorAccent: '#101010',
      selectionBackground: '#204060',
      brightRed: '#ff5555',
    });
    expect(line(0)).toBe('keep');
  });

  it('изменение html без смены цветов тему не переставляет', async () => {
    await mountTerminal();
    const before = xterm.options.theme;
    document.documentElement.style.setProperty('overflow', 'hidden');
    await settle();
    expect(xterm.options.theme).toBe(before);
  });
});
