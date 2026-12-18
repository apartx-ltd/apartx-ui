// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import TextField from './TextField.svelte';
import Harness from './text-field.harness.svelte';

let comp: any = null;
let host: HTMLElement;

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  host?.remove();
});

function render(props: Record<string, unknown>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  comp = mount(TextField, { target: host, props });
  flushSync();
  return host.querySelector('input') as HTMLInputElement;
}

// Скринридер читает ошибку поля, только если input на неё ссылается: у текста ошибки есть id,
// input получает aria-describedby на него и aria-invalid.
describe('TextField: ошибка', () => {
  it('input ссылается на текст ошибки', () => {
    const input = render({ label: 'Email', error: 'Неверный адрес' });
    const ref = input.getAttribute('aria-describedby');
    expect(ref).toBeTruthy();
    expect(document.getElementById(ref!)?.textContent).toBe('Неверный адрес');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('id ошибки строится от id поля', () => {
    const input = render({ id: 'email', error: 'Неверный адрес' });
    expect(input.getAttribute('aria-describedby')).toBe('email-error');
  });

  it('без ошибки ни ссылки, ни aria-invalid', () => {
    const input = render({ label: 'Email' });
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('свои aria-атрибуты консьюмера сильнее', () => {
    const input = render({ error: 'Ошибка', 'aria-describedby': 'hint', 'aria-invalid': 'false' });
    expect(input.getAttribute('aria-describedby')).toBe('hint');
    expect(input.getAttribute('aria-invalid')).toBe('false');
  });
});

// Многострочный режим. Хост держит bind:value, как настоящий консьюмер, и умеет поменять
// значение снаружи — так кабинет заполняет поле из подписки.
function renderHarness(props: Record<string, unknown>) {
  host = document.createElement('div');
  document.body.appendChild(host);
  let get: () => string = () => '';
  let set: (v: string) => void = () => {};
  comp = mount(Harness, {
    target: host,
    props: { ...props, read: (g: () => string) => { get = g; }, write: (s: (v: string) => void) => { set = s; } },
  });
  flushSync();
  return {
    ta: host.querySelector('textarea') as HTMLTextAreaElement,
    get: () => get(),
    set: (v: string) => { set(v); flushSync(); },
  };
}

function type(ta: HTMLTextAreaElement, text: string) {
  ta.value = text;
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

describe('TextField: multiline', () => {
  it('без multiline рисует input, textarea нет', () => {
    render({ label: 'Name' });
    expect(host.querySelector('input')).not.toBeNull();
    expect(host.querySelector('textarea')).toBeNull();
  });

  it('без multiline пропы multiline/rows/maxRows не утекают атрибутами на input', () => {
    const input = render({ rows: 4, maxRows: 8 });
    expect(input.hasAttribute('rows')).toBe(false);
    expect(input.hasAttribute('maxrows')).toBe(false);
    expect(input.hasAttribute('multiline')).toBe(false);
  });

  it('multiline рисует textarea с rows, input нет', () => {
    render({ multiline: true });
    expect(host.querySelector('input')).toBeNull();
    expect(host.querySelector('textarea')!.getAttribute('rows')).toBe('3');
    comp && unmount(comp);
    comp = null;
    host.remove();
    render({ multiline: true, rows: 5 });
    const ta = host.querySelector('textarea')!;
    expect(ta.getAttribute('rows')).toBe('5');
    expect(ta.hasAttribute('maxrows')).toBe(false);
    expect(ta.hasAttribute('type')).toBe(false);
  });

  it('ввод в textarea обновляет bind:value и зовёт oninput', () => {
    const oninput = vi.fn();
    const { ta, get } = renderHarness({ multiline: true, oninput });
    type(ta, 'hello');
    expect(get()).toBe('hello');
    expect(oninput).toHaveBeenCalledTimes(1);
  });

  it('label связан с textarea через for/id', () => {
    render({ multiline: true, label: 'Notes' });
    const ta = host.querySelector('textarea')!;
    const label = host.querySelector('label')!;
    expect(ta.id).toBeTruthy();
    expect(label.getAttribute('for')).toBe(ta.id);
  });

  it('maxlength и data-testid из restProps попадают на textarea', () => {
    render({ multiline: true, maxlength: 2000, 'data-testid': 'notes' });
    const ta = host.querySelector('textarea')!;
    expect(ta.getAttribute('maxlength')).toBe('2000');
    expect(ta.getAttribute('data-testid')).toBe('notes');
  });

  it('error показывает текст и красит рамку', () => {
    render({ multiline: true, id: 'notes', error: 'Слишком длинно' });
    const ta = host.querySelector('textarea')!;
    expect(document.getElementById('notes-error')?.textContent).toBe('Слишком длинно');
    expect(ta.getAttribute('aria-describedby')).toBe('notes-error');
    expect(ta.getAttribute('aria-invalid')).toBe('true');
    expect(ta.parentElement!.classList.contains('border-error')).toBe(true);
  });

  it('значение с переводами строк отдаётся в textarea как есть', () => {
    const { ta } = renderHarness({ multiline: true, initial: 'a\nb' });
    expect(ta.value).toBe('a\nb');
  });
});

// Рост. jsdom не считает вёрстку: высота строки и поля задаются стилем (getComputedStyle их
// читает), scrollHeight подменяется — строки содержимого, но не меньше атрибута rows, как у
// браузера при height: auto.
const LINE = 20;
const PAD = 0;

describe('TextField: multiline — рост по содержимому', () => {
  let style: HTMLStyleElement;
  let restore: () => void;

  beforeEach(() => {
    style = document.createElement('style');
    style.textContent = `textarea { line-height: ${LINE}px; padding-top: ${PAD}px; padding-bottom: ${PAD}px; }`;
    document.head.appendChild(style);
    const proto = HTMLTextAreaElement.prototype;
    const prev = Object.getOwnPropertyDescriptor(proto, 'scrollHeight');
    Object.defineProperty(proto, 'scrollHeight', {
      configurable: true,
      get(this: HTMLTextAreaElement) {
        const lines = this.value ? this.value.split('\n').length : 0;
        return Math.max(lines, this.rows) * LINE + PAD * 2;
      },
    });
    restore = () => {
      if (prev) Object.defineProperty(proto, 'scrollHeight', prev);
      if (!prev) delete (proto as any).scrollHeight;
    };
  });

  afterEach(() => {
    style.remove();
    restore();
  });

  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`).join('\n');

  it('пустое поле имеет высоту rows строк', () => {
    const { ta } = renderHarness({ multiline: true, rows: 4 });
    expect(ta.style.height).toBe(`${4 * LINE}px`);
    expect(ta.style.overflowY).toBe('hidden');
  });

  it('ввод текста выше rows строк увеличивает высоту до содержимого', () => {
    const { ta } = renderHarness({ multiline: true, rows: 3, maxRows: 10 });
    type(ta, lines(6));
    expect(ta.style.height).toBe(`${6 * LINE}px`);
    expect(ta.style.overflowY).toBe('hidden');
  });

  it('высота не превышает maxRows строк, дальше overflow-y: auto', () => {
    const { ta } = renderHarness({ multiline: true, rows: 3, maxRows: 5 });
    type(ta, lines(9));
    expect(ta.style.height).toBe(`${5 * LINE}px`);
    expect(ta.style.overflowY).toBe('auto');
  });

  it('значение, пришедшее снаружи после монтирования, пересчитывает высоту', () => {
    const { ta, set } = renderHarness({ multiline: true, rows: 3, maxRows: 10 });
    expect(ta.style.height).toBe(`${3 * LINE}px`);
    set(lines(7));
    expect(ta.value).toBe(lines(7));
    expect(ta.style.height).toBe(`${7 * LINE}px`);
  });

  it('стирание текста возвращает высоту к rows строкам', () => {
    const { ta } = renderHarness({ multiline: true, rows: 3, maxRows: 10 });
    type(ta, lines(8));
    expect(ta.style.height).toBe(`${8 * LINE}px`);
    type(ta, '');
    expect(ta.style.height).toBe(`${3 * LINE}px`);
    expect(ta.style.overflowY).toBe('hidden');
  });
});
