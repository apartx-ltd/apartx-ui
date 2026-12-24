// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import Harness, { type HarnessApi } from './panes.harness.svelte';
import type { PaneSizes, PaneSpec } from './panes';

const P: PaneSpec[] = [
  { id: 'tree', label: 'Files', size: 240, min: 160 },
  { id: 'work', flex: true, min: 300 },
  { id: 'object', size: 400, min: 200 },
];

let comp: Record<string, unknown> | null = null;
let root: HTMLElement;
let host: HarnessApi;
let calls: PaneSizes[] = [];
let observers: { cb: ResizeObserverCallback; target: Element | null }[] = [];
const capture = vi.fn();

// jsdom не знает ни ResizeObserver, ни захвата указателя: размер контейнера сообщает тест.
beforeEach(() => {
  observers = [];
  capture.mockClear();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      rec: { cb: ResizeObserverCallback; target: Element | null };
      constructor(cb: ResizeObserverCallback) {
        this.rec = { cb, target: null };
        observers.push(this.rec);
      }
      observe(target: Element) {
        this.rec.target = target;
      }
      disconnect() {
        this.rec.target = null;
      }
    },
  );
  Element.prototype.setPointerCapture = capture;
});

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  root?.remove();
  vi.unstubAllGlobals();
  delete (Element.prototype as Partial<Element>).setPointerCapture;
});

/** Место под области, без разделителей (по 1px каждый). */
function resizeContainer(space: number) {
  const size = space + seps().length;
  for (const { cb, target } of observers) {
    if (target) cb([{ target, contentRect: { width: size, height: size } } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  }
  flushSync();
}

function mountPanes(props: Partial<ComponentProps<typeof Harness>> = {}, space: number | null = 1200) {
  calls = [];
  root = document.createElement('div');
  document.body.appendChild(root);
  comp = mount(Harness, {
    target: root,
    props: {
      all: P,
      shown: P.map((p) => p.id),
      onSizesChange: (sizes: PaneSizes) => calls.push(sizes),
      ready: (api: HarnessApi) => {
        host = api;
      },
      ...props,
    },
  });
  flushSync();
  if (space !== null) resizeContainer(space);
}

const seps = () => [...root.querySelectorAll<HTMLElement>('[role=separator]')];
const sep = (i: number) => seps()[i];
const byTestId = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const basis = (id: string) => byTestId(`${id}-body`).parentElement!.style.flexBasis;
const value = (i: number) => Number(sep(i).getAttribute('aria-valuenow'));

function pointer(el: Element, type: string, at: number, init: PointerEventInit = {}) {
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      isPrimary: true,
      buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
      clientX: at,
      clientY: at,
      ...init,
    }),
  );
  flushSync();
}
function drag(el: Element, moves: number[], end = 'pointerup') {
  pointer(el, 'pointerdown', 0);
  for (const at of moves) pointer(el, 'pointermove', at);
  pointer(el, end, moves.at(-1) ?? 0);
}
function press(el: Element, key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(event);
  flushSync();
  return event;
}
function dblclick(el: Element) {
  drag(el, []);
  drag(el, []);
  el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
  flushSync();
}

describe('ResizablePanes: перетаскивание', () => {
  it('onSizesChange один раз — в конце перетаскивания', () => {
    mountPanes();
    drag(sep(0), [10, 20, 30]);
    expect(calls).toHaveLength(1);
    expect(calls).toEqual([{ tree: 270 }]);
    expect(host.sizes).toEqual({ tree: 270 });
  });

  it('область следует за указателем до отпускания', () => {
    mountPanes();
    pointer(sep(0), 'pointerdown', 100);
    expect(capture).toHaveBeenCalledWith(1);
    pointer(sep(0), 'pointermove', 125);
    expect(basis('tree')).toBe('265px');
    expect(calls).toEqual([]);
    pointer(sep(0), 'pointermove', 90);
    expect(basis('tree')).toBe('230px');
  });

  it('за упором указатель не «накапливает» сдвиг', () => {
    mountPanes();
    drag(sep(0), [-500, -30]);
    expect(host.sizes).toEqual({ tree: 210 });
  });

  it('pointercancel заканчивает перетаскивание так же', () => {
    mountPanes();
    drag(sep(1), [-40], 'pointercancel');
    expect(calls).toEqual([{ object: 440 }]);
    pointer(sep(1), 'pointermove', 200);
    expect(basis('object')).toBe('440px');
  });

  it('потеря захвата после отпускания второй раз не сообщает', () => {
    mountPanes();
    drag(sep(0), [10]);
    pointer(sep(0), 'lostpointercapture', 10);
    expect(calls).toHaveLength(1);
  });

  it('ничего не изменилось — молчит', () => {
    mountPanes();
    drag(sep(0), []);
    drag(sep(0), [30, 0]);
    expect(calls).toEqual([]);
    expect(host.sizes).toBeUndefined();
  });

  it('другая кнопка и второй палец не тянут', () => {
    mountPanes();
    pointer(sep(0), 'pointerdown', 0, { button: 2 });
    pointer(sep(0), 'pointermove', 50);
    expect(basis('tree')).toBe('240px');
    pointer(sep(0), 'pointerdown', 0);
    pointer(sep(1), 'pointerdown', 0, { pointerId: 2, isPrimary: false });
    pointer(sep(1), 'pointermove', 50, { pointerId: 2 });
    pointer(sep(1), 'pointerup', 50, { pointerId: 2 });
    expect(basis('object')).toBe('400px');
    pointer(sep(0), 'pointerup', 20);
    expect(calls).toEqual([]);
  });

  it('по вертикали — по оси Y', () => {
    mountPanes({ direction: 'vertical' });
    pointer(sep(0), 'pointerdown', 0);
    pointer(sep(0), 'pointermove', 0, { clientX: 70, clientY: 25 });
    expect(basis('tree')).toBe('265px');
    expect(sep(0).getAttribute('aria-orientation')).toBe('horizontal');
  });

  it('текст не выделяется, пока тянут', () => {
    mountPanes();
    const box = sep(0).parentElement!;
    pointer(sep(0), 'pointerdown', 0);
    expect(box.className).toContain('select-none');
    pointer(sep(0), 'pointerup', 0);
    expect(box.className).not.toContain('select-none');
  });

  it('область исчезла посреди перетаскивания — оно закончено', () => {
    mountPanes();
    pointer(sep(1), 'pointerdown', 0);
    pointer(sep(1), 'pointermove', -50);
    host.removePane('object');
    flushSync();
    expect(calls).toEqual([{ object: 450 }]);
    host.addPane('object');
    flushSync();
    pointer(sep(1), 'pointermove', 100);
    expect(basis('object')).toBe('450px');
  });

  const [tree, work, object] = P;
  const noFlex = { ...work, flex: false };
  it.each<[string, PaneSpec[], PaneSizes[]]>([
    ['область перешла через flex', [work, tree, object], [{ tree: 290 }]],
    ['отметка flex ушла на соседнюю область слева', [{ id: 'first', flex: true }, tree, noFlex, object], [{ tree: 290 }]],
    ['область сама стала flex', [{ ...tree, flex: true }, noFlex, object], []],
  ])('%s посреди перетаскивания — оно закончено, разделители живы', (_name, next, committed) => {
    mountPanes({ shown: ['first', 'tree', 'work', 'object'] });
    const box = sep(0).parentElement!;
    pointer(sep(0), 'pointerdown', 0);
    pointer(sep(0), 'pointermove', 50);
    host.setPanes(next);
    flushSync();
    resizeContainer(2000);
    expect(calls).toEqual(committed);
    expect(box.className).not.toContain('select-none');

    press(sep(0), 'ArrowLeft');
    expect(calls).toHaveLength(committed.length + 1);
    drag(sep(0), [-20]);
    expect(calls).toHaveLength(committed.length + 2);
    expect(box.className).not.toContain('select-none');
  });

  it('захват потерян без события разделителю — сообщает документ', () => {
    mountPanes();
    pointer(sep(0), 'pointerdown', 0);
    pointer(sep(0), 'pointermove', 50);
    pointer(document.documentElement, 'lostpointercapture', 50);
    expect(calls).toEqual([{ tree: 290 }]);
  });

  it('движение без нажатой кнопки заканчивает перетаскивание', () => {
    mountPanes();
    pointer(sep(0), 'pointerdown', 0);
    pointer(sep(0), 'pointermove', 50);
    pointer(sep(0), 'pointermove', 90, { buttons: 0 });
    expect(calls).toEqual([{ tree: 290 }]);
    expect(basis('tree')).toBe('290px');
  });

  it('размеры, изменённые хостом во время перетаскивания, не теряются', () => {
    mountPanes({ sizes: { work: 10, object: 400 } });
    pointer(sep(0), 'pointerdown', 0);
    pointer(sep(0), 'pointermove', 50);
    host.setSizes({ work: 10, object: 450, hidden: 200 });
    flushSync();
    expect(basis('object')).toBe('450px');
    expect(basis('tree')).toBe('290px');
    pointer(sep(0), 'pointerup', 50);
    expect(calls).toEqual([{ object: 450, hidden: 200, tree: 290 }]);
    expect(host.sizes).toEqual({ object: 450, hidden: 200, tree: 290 });
  });

  it.each([
    ['нажатие без движения', []],
    ['нажатие с движением на месте', [0]],
  ])('%s не затирает размер, который за это время сменил хост', (_name, moves) => {
    mountPanes({ sizes: { tree: 300 } });
    pointer(sep(0), 'pointerdown', 0);
    for (const at of moves) pointer(sep(0), 'pointermove', at);
    host.setSizes({ tree: 200 });
    flushSync();
    expect(basis('tree')).toBe('200px');
    pointer(sep(0), 'pointerup', 0);
    expect(calls).toEqual([]);
    expect(host.sizes).toEqual({ tree: 200 });
  });

  it('aria-valuemax во время перетаскивания не плывёт', () => {
    mountPanes({}, 800);
    expect(sep(0).getAttribute('aria-valuemax')).toBe('240');
    pointer(sep(0), 'pointerdown', 0);
    pointer(sep(0), 'pointermove', -50);
    expect(value(0)).toBe(190);
    expect(sep(0).getAttribute('aria-valuemax')).toBe('240');
  });

  it('размонтирование посреди перетаскивания: наблюдатель отключён, хост не уведомлён', () => {
    mountPanes();
    const el = sep(0);
    pointer(el, 'pointerdown', 0);
    pointer(el, 'pointermove', 50);
    unmount(comp!);
    comp = null;
    flushSync();
    expect(observers.map((o) => o.target)).toEqual([null]);
    pointer(el, 'pointerup', 50);
    pointer(document.documentElement, 'lostpointercapture', 50);
    expect(calls).toEqual([]);
  });

  it('двойное нажатие не возвращает в размеры запись для flex', () => {
    mountPanes({ sizes: { tree: 300, work: 10 } });
    dblclick(sep(0));
    expect(calls).toEqual([{}]);
  });

  it('двойное нажатие возвращает size', () => {
    mountPanes({ sizes: { tree: 300, object: 500 } });
    dblclick(sep(0));
    expect(calls).toEqual([{ object: 500 }]);
    expect(basis('tree')).toBe('240px');
    dblclick(sep(0));
    expect(calls).toHaveLength(1);
  });
});

describe('ResizablePanes: клавиши', () => {
  it('стрелки — 16, со Shift 64', () => {
    mountPanes();
    expect(press(sep(0), 'ArrowRight').defaultPrevented).toBe(true);
    press(sep(0), 'ArrowRight', { shiftKey: true });
    press(sep(0), 'ArrowLeft');
    expect(calls).toEqual([{ tree: 256 }, { tree: 320 }, { tree: 304 }]);
  });

  it('стрелка двигает разделитель: область справа от flex растёт влево', () => {
    mountPanes();
    press(sep(1), 'ArrowLeft');
    expect(host.sizes).toEqual({ object: 416 });
  });

  it('Home и End — границы области', () => {
    mountPanes();
    press(sep(0), 'End');
    expect(host.sizes).toEqual({ tree: 500 });
    press(sep(0), 'Home');
    expect(host.sizes).toEqual({ tree: 160 });
    press(sep(1), 'End');
    expect(host.sizes).toEqual({ tree: 160, object: 740 });
    press(sep(1), 'Home');
    expect(host.sizes).toEqual({ tree: 160, object: 200 });
    press(sep(1), 'Home');
    expect(calls).toHaveLength(4);
  });

  it('чужие клавиши и сочетания не трогает', () => {
    mountPanes();
    expect(press(sep(0), 'ArrowUp').defaultPrevented).toBe(false);
    expect(press(sep(0), 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);
    expect(press(sep(0), 'Tab').defaultPrevented).toBe(false);
    expect(calls).toEqual([]);
  });

  it('по вертикали — вверх и вниз', () => {
    mountPanes({ direction: 'vertical' });
    press(sep(0), 'ArrowDown');
    expect(host.sizes).toEqual({ tree: 256 });
    press(sep(0), 'ArrowUp');
    expect(host.sizes).toEqual({ tree: 240 });
  });
});

describe('ResizablePanes: размеры', () => {
  it('сужение контейнера не меняет желаемые размеры', () => {
    mountPanes({ sizes: { object: 400 } });
    resizeContainer(800);
    expect(basis('object')).toBe('260px');
    expect(calls).toEqual([]);
    expect(host.sizes).toEqual({ object: 400 });
    resizeContainer(1200);
    expect(basis('object')).toBe('400px');
  });

  it('до первого измерения — желаемые размеры', () => {
    mountPanes({ sizes: { tree: 300 } }, null);
    expect(basis('tree')).toBe('300px');
    expect(basis('object')).toBe('400px');
    expect(byTestId('work-body').parentElement!.style.flexGrow).toBe('1');
    expect(calls).toEqual([]);
  });

  it('скрытый контейнер (нулевой размер) области не ужимает', () => {
    mountPanes();
    resizeContainer(-seps().length);
    expect(basis('object')).toBe('400px');
  });

  it('размеры, заменённые хостом, применяются молча', () => {
    mountPanes();
    host.setSizes({ tree: 333 });
    flushSync();
    expect(basis('tree')).toBe('333px');
    expect(calls).toEqual([]);
  });

  it('появление соседней области не пересоздаёт содержимое', () => {
    mountPanes({ shown: ['tree', 'work'] });
    const el = byTestId('work-body');
    host.addPane('object');
    flushSync();
    expect(byTestId('work-body')).toBe(el);
    expect(seps()).toHaveLength(2);
    host.removePane('object');
    host.removePane('tree');
    flushSync();
    expect(byTestId('work-body')).toBe(el);
    expect(seps()).toHaveLength(0);
  });

  it('скрытая область помнит свой размер', () => {
    mountPanes();
    press(sep(1), 'ArrowLeft');
    host.removePane('object');
    flushSync();
    press(sep(0), 'ArrowRight');
    host.addPane('object');
    flushSync();
    expect(basis('object')).toBe('416px');
  });
});

describe('ResizablePanes: доступность', () => {
  it('разделитель сообщает размер своей области и границы', () => {
    mountPanes();
    const s = sep(0);
    expect(s.tabIndex).toBe(0);
    expect(s.getAttribute('aria-orientation')).toBe('vertical');
    expect(['now', 'min', 'max'].map((k) => s.getAttribute(`aria-value${k}`))).toEqual(['240', '160', '500']);
    expect(value(1)).toBe(400);
  });

  it('название — resizeLabel и подпись области', () => {
    mountPanes({ resizeLabel: 'Adjust' });
    expect(sep(0).getAttribute('aria-label')).toBe('Adjust Files');
    expect(sep(1).getAttribute('aria-label')).toBe('Adjust');
  });

  it('до измерения aria-valuemax не меньше текущего', () => {
    mountPanes({}, null);
    expect(sep(0).getAttribute('aria-valuemax')).toBe('240');
  });
});
