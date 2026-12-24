// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import Harness, { type HarnessApi } from './work-tabs.harness.svelte';
import type { WorkTab } from './work-tabs';

type HarnessProps = ComponentProps<typeof Harness>;

let comp: Record<string, unknown> | null = null;
let root: HTMLElement;
let host: HarnessApi;
let log: string[] = [];

const A: WorkTab = { value: 'a', label: 'Alpha', pinned: true };
const B: WorkTab = { value: 'b', label: 'Beta' };
const C: WorkTab = { value: 'c', label: 'Gamma', pinned: true, dirty: true };

function mountTabs(initial: Partial<HarnessProps['initial']> = {}, extra: Partial<HarnessProps> = {}) {
  unmountTabs();
  log = [];
  root = document.createElement('div');
  document.body.appendChild(root);
  comp = mount(Harness, {
    target: root,
    props: {
      initial: {
        items: [A, B, C],
        value: 'a',
        onValueChange: (v: string) => log.push(`value:${v}`),
        onPin: (v: string) => log.push(`pin:${v}`),
        onClose: (v: string) => log.push(`close:${v}`),
        ...initial,
      },
      ready: (api: HarnessApi) => {
        host = api;
      },
      ...extra,
    },
  });
  flushSync();
}
function unmountTabs() {
  if (comp) unmount(comp);
  comp = null;
  root?.remove();
}

beforeEach(() => mountTabs());
afterEach(unmountTabs);

const list = () => root.querySelector<HTMLElement>('[role=tablist]')!;
const tabs = () => [...root.querySelectorAll<HTMLElement>('[role=tab]')];
const tab = (value: string) => tabs().find((t) => t.dataset.tabValue === value)!;
const close = (value: string) => tab(value).parentElement!.querySelector<HTMLButtonElement>('button')!;
const stops = () => tabs().filter((t) => t.tabIndex === 0).map((t) => t.dataset.tabValue);

function mouse(el: Element, type: string, init: MouseEventInit = {}) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1, ...init });
  el.dispatchEvent(event);
  flushSync();
  return event;
}
const click = (el: Element, detail = 1) => mouse(el, 'click', { detail });
const auxclick = (el: Element, button = 1, detail = 1) => mouse(el, 'auxclick', { button, detail });
function dblclick(el: Element) {
  click(el, 1);
  click(el, 2);
  mouse(el, 'dblclick', { detail: 2 });
}
function key(el: HTMLElement, name: string, init: KeyboardEventInit = {}) {
  focus(el);
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
  el.dispatchEvent(event);
  flushSync();
  return event;
}
function focus(el: HTMLElement) {
  el.focus();
  flushSync();
}

describe('WorkTabs: вид', () => {
  it('временная — курсивом, закреплённая — прямым', () => {
    expect(tab('b').className).toContain('italic');
    expect(tab('a').className).not.toContain('italic');
  });

  it('список назван, выбрана одна вкладка', () => {
    expect(list().getAttribute('aria-label')).toBe('Open files');
    expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
  });

  it('dirty слышен скринридеру', () => {
    expect(tab('c').textContent).toContain('Unsaved changes');
    expect(tab('a').textContent).not.toContain('Unsaved changes');
  });

  it('тексты заменяются', () => {
    mountTabs({ unsavedLabel: 'Not saved', closeLabel: (t) => `Remove ${t.value}` });
    expect(tab('c').textContent).toContain('Not saved');
    expect(close('b').getAttribute('aria-label')).toBe('Remove b');
  });

  it('крестик — отдельная кнопка вне порядка Tab, не внутри вкладки', () => {
    expect(close('a').getAttribute('aria-label')).toBe('Close Alpha');
    expect(close('a').tabIndex).toBe(-1);
    expect(tab('a').contains(close('a'))).toBe(false);
  });

  it('полная подпись — в title', () => {
    expect(tab('a').querySelector('[title="Alpha"]')).not.toBeNull();
  });

  it('end стоит вне tablist', () => {
    mountTabs({}, { withEnd: true });
    const end = root.querySelector('[data-testid=end]')!;
    expect(end).not.toBeNull();
    expect(list().contains(end)).toBe(false);
  });
});

describe('WorkTabs: мышь', () => {
  it('нажатие активирует, повторное по активной молчит', () => {
    click(tab('b'));
    click(tab('b'));
    expect(log).toEqual(['value:b']);
    expect(tab('b').getAttribute('aria-selected')).toBe('true');
  });

  it('хост не принял смену — активная прежняя', () => {
    mountTabs({}, { follow: false });
    click(tab('b'));
    expect(log).toEqual(['value:b']);
    expect(tab('a').getAttribute('aria-selected')).toBe('true');
  });

  it('двойное нажатие: одна активация и одно закрепление', () => {
    dblclick(tab('b'));
    expect(log).toEqual(['value:b', 'pin:b']);
  });

  it('хост не принял смену — активация двойного нажатия всё равно одна', () => {
    mountTabs({}, { follow: false });
    dblclick(tab('b'));
    expect(log).toEqual(['value:b', 'pin:b']);
  });

  it('двойное нажатие по активной временной — только закрепление', () => {
    mountTabs({ value: 'b' });
    dblclick(tab('b'));
    expect(log).toEqual(['pin:b']);
  });

  it('двойное нажатие по закреплённой не закрепляет', () => {
    dblclick(tab('a'));
    expect(log).not.toContain('pin:a');
  });

  it('четыре быстрых нажатия — одно закрепление', () => {
    dblclick(tab('b'));
    click(tab('b'), 3);
    click(tab('b'), 4);
    mouse(tab('b'), 'dblclick', { detail: 4 });
    expect(log).toEqual(['value:b', 'pin:b']);
  });

  it('под указателем оказалась другая вкладка — она не закрепляется', () => {
    click(tab('a'), 1);
    click(tab('b'), 2);
    mouse(tab('b'), 'dblclick', { detail: 2 });
    expect(log).toEqual([]);
  });

  it('крестик и средняя кнопка только закрывают', () => {
    click(close('b'));
    auxclick(tab('a'));
    expect(log).toEqual(['close:b', 'close:a']);
  });

  it('второе нажатие не трогает вкладку, приехавшую на место закрытой', () => {
    const D: WorkTab = { value: 'd', label: 'Delta' };
    for (const second of [() => tab('d'), () => close('d')]) {
      mountTabs({ items: [A, B, D] }, { closing: true });
      click(close('b'));
      expect(tab('b')).toBeUndefined();
      click(second(), 2);
      mouse(second(), 'dblclick', { detail: 2 });
      expect(log).toEqual(['close:b']);
    }
    mountTabs({ items: [A, B, D] }, { closing: true });
    auxclick(tab('b'));
    auxclick(tab('d'), 1, 2);
    expect(log).toEqual(['close:b']);
  });

  it('средняя кнопка: автопрокрутка не включается; правая ничего не закрывает', () => {
    expect(mouse(tab('a'), 'mousedown', { button: 1 }).defaultPrevented).toBe(true);
    expect(mouse(tab('a'), 'mousedown', { button: 0 }).defaultPrevented).toBe(false);
    auxclick(tab('a'), 2);
    expect(log).toEqual([]);
  });

  it('нажатие на крестик не забирает фокус', () => {
    expect(mouse(close('a'), 'mousedown', { button: 0 }).defaultPrevented).toBe(true);
  });
});

describe('WorkTabs: клавиатура', () => {
  it('стрелка двигает фокус, не активируя', () => {
    key(tab('a'), 'ArrowRight');
    expect(document.activeElement).toBe(tab('b'));
    expect(log).toEqual([]);
  });

  it('← → по кругу, Home и End', () => {
    key(tab('a'), 'ArrowLeft');
    expect(document.activeElement).toBe(tab('c'));
    key(tab('c'), 'ArrowRight');
    expect(document.activeElement).toBe(tab('a'));
    key(tab('a'), 'End');
    expect(document.activeElement).toBe(tab('c'));
    expect(key(tab('c'), 'Home').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tab('a'));
  });

  it('Enter и Space активируют', () => {
    key(tab('b'), 'Enter');
    key(tab('c'), ' ');
    expect(log).toEqual(['value:b', 'value:c']);
  });

  it('Enter на активной временной закрепляет, Space и Enter на закреплённой — нет', () => {
    key(tab('a'), 'Enter');
    expect(log).toEqual([]);
    mountTabs({ value: 'b' });
    key(tab('b'), ' ');
    expect(log).toEqual([]);
    key(tab('b'), 'Enter');
    expect(log).toEqual(['pin:b']);
  });

  it('Delete закрывает; удержание и сочетания клавиш не действуют', () => {
    key(tab('b'), 'Delete');
    key(tab('b'), 'Delete', { repeat: true });
    key(tab('b'), 'Enter', { repeat: true });
    key(tab('b'), 'Delete', { ctrlKey: true });
    expect(key(tab('b'), 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);
    expect(log).toEqual(['close:b']);
  });
});

describe('WorkTabs: фокус', () => {
  it('одна остановка Tab: с фокусом, иначе активная', () => {
    expect(stops()).toEqual(['a']);
    focus(tab('c'));
    expect(stops()).toEqual(['c']);
    focus(root.querySelector<HTMLElement>('[data-testid=outside]')!);
    expect(stops()).toEqual(['a']);
  });

  it('value пуст или не из списка — остановка на первой, ничего не выбрано', () => {
    for (const value of [null, 'gone']) {
      mountTabs({ items: [B, C], value });
      expect(stops()).toEqual(['b']);
      expect(root.querySelector('[aria-selected=true]')).toBeNull();
    }
  });

  it('после закрытия вкладки с фокусом он на активной', () => {
    focus(tab('b'));
    host.setItems([A]);
    flushSync();
    expect(document.activeElement).toBe(tab('a'));
  });

  it('то же, когда хост правит список на месте', () => {
    mountTabs({}, { closing: true });
    key(tab('b'), 'Delete');
    expect(document.activeElement).toBe(tab('a'));
    expect(stops()).toEqual(['a']);
  });

  it('закрыта активная: фокус на той, что стала активной', () => {
    focus(tab('a'));
    host.setItems([B, C]);
    host.setValue('c');
    flushSync();
    expect(document.activeElement).toBe(tab('c'));
  });

  it('фокус вне полосы не отбирается', () => {
    const outside = root.querySelector<HTMLElement>('[data-testid=outside]')!;
    focus(outside);
    host.remove('b');
    host.setValue('c');
    flushSync();
    expect(document.activeElement).toBe(outside);
  });

  it('последняя вкладка закрыта — пустая полоса', () => {
    focus(tab('a'));
    host.setItems([]);
    host.setValue(null);
    flushSync();
    expect(tabs()).toEqual([]);
  });
});

describe('WorkTabs: прокрутка', () => {
  /** jsdom не верстает: вкладки по 100px в полосе шириной 150px. */
  function layout() {
    let left = 0;
    const strip = list();
    const end = tabs().length * 100 - 150;
    Object.defineProperty(strip, 'scrollLeft', {
      get: () => left,
      set: (v: number) => (left = Math.min(Math.max(v, 0), end)),
    });
    const rect = (x: number, width: number) => ({ left: x, right: x + width }) as DOMRect;
    strip.getBoundingClientRect = () => rect(0, 150);
    tabs().forEach((t, i) => {
      t.parentElement!.getBoundingClientRect = () => rect(i * 100 - left, 100);
    });
    return strip;
  }

  it('активная прокручивается в видимую часть', () => {
    const strip = layout();
    host.setValue('c');
    flushSync();
    expect(strip.scrollLeft).toBe(150);
    host.setValue('a');
    flushSync();
    expect(strip.scrollLeft).toBe(0);
  });

  it('правка списка без смены активной прокрутку не трогает', () => {
    const strip = layout();
    strip.scrollLeft = 150;
    host.setItems([A, B, { ...C, dirty: false }]);
    flushSync();
    expect(strip.scrollLeft).toBe(150);
  });

  it('полоса сузилась: видимая активная остаётся видимой, уведённая прокруткой — не возвращается', () => {
    const original = globalThis.ResizeObserver;
    let resized = () => {};
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    try {
      mountTabs({ value: 'b' });
      const strip = layout();
      const narrow = (width: number) => {
        strip.getBoundingClientRect = () => ({ left: 0, right: width }) as DOMRect;
        resized();
      };
      narrow(200);
      expect(strip.scrollLeft).toBe(0);
      narrow(160);
      expect(strip.scrollLeft).toBe(40);
      strip.scrollLeft = 150;
      narrow(120);
      expect(strip.scrollLeft).toBe(150);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });

  it('от нажатия полоса не едет, пока возможно второе', async () => {
    const strip = layout();
    click(tab('b'));
    expect(strip.scrollLeft).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(strip.scrollLeft).toBe(50);
  });

  it('колесо листает полосу, а на её краю — страницу', () => {
    const strip = layout();
    const wheel = (init: WheelEventInit) => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
      strip.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(wheel({ deltaY: 40 })).toBe(true);
    expect(strip.scrollLeft).toBe(40);
    expect(wheel({ deltaY: 40, ctrlKey: true })).toBe(false);
    expect(wheel({ deltaX: 40, deltaY: 1 })).toBe(false);
    expect(wheel({ deltaY: 400 })).toBe(true);
    expect(strip.scrollLeft).toBe(150);
    expect(wheel({ deltaY: 40 })).toBe(false);
  });
});
