// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { undo } from '@codemirror/commands';
import { EditorView, runScopeHandlers } from '@codemirror/view';
import type CodeEditor from './CodeEditor.svelte';
import { MAX_WRAPPED_LINE } from './setup';
import Harness, { type HarnessApi } from './code-editor.harness.svelte';

let comp: Record<string, unknown> | null = null;
let root: HTMLElement;
let host: HarnessApi;
let view: EditorView;
let content: HTMLElement;
let calls: string[] = [];

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  root?.remove();
});

function mountEditor(props: ComponentProps<typeof CodeEditor> = {}) {
  calls = [];
  root = document.createElement('div');
  document.body.appendChild(root);
  comp = mount(Harness, {
    target: root,
    props: {
      initial: { onValueChange: (v: string) => calls.push(v), ...props },
      ready: (api: HarnessApi) => {
        host = api;
      },
    },
  });
  flushSync();
  content = root.querySelector<HTMLElement>('.cm-content')!;
  view = EditorView.findFromDOM(root)!;
}

/** Ввод текста в позицию курсора. */
function type(target: EditorView, text: string) {
  target.dispatch(target.state.replaceSelection(text));
}

function press(key: string, keyCode: number, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, keyCode, bubbles: true, cancelable: true, ...init });
  return runScopeHandlers(view, event, 'editor');
}

/** Svelte ставит inert свойством, а jsdom его в атрибут не отражает — смотрим свойство. */
function isInert(el: HTMLElement | null): boolean {
  for (; el; el = el.parentElement) if (el.inert) return true;
  return false;
}

const texts = (selector: string) => [...root.querySelectorAll(selector)].map((el) => el.textContent);

describe('CodeEditor: значение', () => {
  it('правка сразу отдаётся наружу', () => {
    mountEditor();
    type(view, '1');
    expect(host.value).toBe('1');
    expect(calls).toEqual(['1']);
  });

  it('своё значение, вернувшееся пропом, не сбрасывает курсор', () => {
    mountEditor();
    type(view, 'ab');
    flushSync();
    expect(view.state.selection.main.head).toBe(2);
    // История тоже цела: это всё тот же документ.
    undo(view);
    expect(view.state.doc.toString()).toBe('');
  });

  it('новый документ начинает историю заново и не считается правкой', () => {
    mountEditor();
    type(view, 'old');
    host.setValue('new');
    flushSync();
    expect(view.state.doc.toString()).toBe('new');
    calls.length = 0;
    undo(view);
    expect(view.state.doc.toString()).toBe('new');
    expect(calls).toEqual([]);
  });

  it('подстановка нового документа не зовёт onValueChange', () => {
    mountEditor({ value: 'one' });
    host.setValue('two');
    flushSync();
    expect(calls).toEqual([]);
    expect(host.value).toBe('two');
  });

  it('новый документ сохраняет текущие язык и режим', () => {
    mountEditor({ value: 'x' });
    host.setLanguage('json');
    host.setReadonly(true);
    flushSync();
    host.setValue('{"a": 1}');
    flushSync();
    expect(texts('.k-tok-key')).toEqual(['"a"']);
    expect(view.state.readOnly).toBe(true);
  });

  it.each([null, undefined])('%s — пустой текст: и сразу, и подставленный позже', (empty) => {
    mountEditor({ value: empty });
    expect(view.state.doc.toString()).toBe('');
    expect(calls).toEqual([]);
    type(view, 'a');
    expect(host.value).toBe('a');
    host.setValue(empty);
    flushSync();
    expect(view.state.doc.toString()).toBe('');
    expect(calls).toEqual(['a']);
  });

  it('хост хранит пустой текст как null — стёртый текст можно вернуть отменой', () => {
    mountEditor({ value: 'a' });
    view.dispatch({ changes: { from: 0, to: 1 } });
    host.setValue(null);
    flushSync();
    undo(view);
    expect(view.state.doc.toString()).toBe('a');
  });

  it('\\r\\n: открытие не считается правкой', () => {
    mountEditor({ value: 'a\r\nb' });
    expect(calls).toEqual([]);
    expect(host.value).toBe('a\r\nb');
    // Смена другого пропа тоже не повод ни отдать нормализованный текст, ни пересоздать документ.
    view.dispatch({ selection: { anchor: 2 } });
    host.set({ placeholder: 'x' });
    flushSync();
    expect(host.value).toBe('a\r\nb');
    expect(view.state.selection.main.head).toBe(2);
  });
});

describe('CodeEditor: режимы', () => {
  it('readonly не редактируется, но получает фокус', () => {
    mountEditor({ value: 'x', readonly: true });
    // jsdom не знает свойства contentEditable — смотрим атрибут.
    expect(content.getAttribute('contenteditable')).toBe('false');
    expect(content.tabIndex).toBe(0);
    expect(view.state.readOnly).toBe(true);
    expect(content.getAttribute('aria-readonly')).toBe('true');
  });

  it('disabled: inert, не редактируется и вне обхода по Tab — там, где inert не работает', () => {
    mountEditor({ value: 'x', disabled: true });
    expect(isInert(content)).toBe(true);
    expect(content.getAttribute('contenteditable')).toBe('false');
    expect(content.getAttribute('tabindex')).toBe('-1');
    expect(content.getAttribute('aria-disabled')).toBe('true');
    expect(view.state.readOnly).toBe(true);
    host.focus();
    expect(document.activeElement).not.toBe(content);

    host.set({ disabled: false });
    flushSync();
    expect(isInert(content)).toBe(false);
    expect(content.getAttribute('contenteditable')).toBe('true');
    expect(content.hasAttribute('tabindex')).toBe(false);
    expect(content.hasAttribute('aria-disabled')).toBe(false);
  });

  it('disabled сильнее readonly', () => {
    mountEditor({ readonly: true, disabled: true });
    expect(content.getAttribute('tabindex')).toBe('-1');
  });

  it('смена readonly и language не пересоздаёт редактор', () => {
    mountEditor({ value: 'a: 1' });
    type(view, 'b');
    host.setReadonly(true);
    host.setLanguage('yaml');
    flushSync();
    expect(EditorView.findFromDOM(root)).toBe(view);
    expect(content.getAttribute('contenteditable')).toBe('false');
    expect(texts('.k-tok-key')).toEqual(['ba']);
    // Документ и история прежние.
    host.setReadonly(false);
    flushSync();
    undo(view);
    expect(view.state.doc.toString()).toBe('a: 1');
  });

  it('phrases меняются на лету', () => {
    mountEditor({ phrases: { Find: 'Найти' } });
    expect(view.state.phrase('Find')).toBe('Найти');
    host.set({ phrases: { Find: 'Suchen' } });
    flushSync();
    expect(view.state.phrase('Find')).toBe('Suchen');
  });

  it('placeholder виден в пустом редакторе и меняется на лету', () => {
    mountEditor({ placeholder: 'Paste JSON' });
    expect(texts('.cm-placeholder')).toEqual(['Paste JSON']);
    host.set({ placeholder: 'Paste YAML' });
    flushSync();
    expect(texts('.cm-placeholder')).toEqual(['Paste YAML']);
  });
});

// С переносом и номерами строк CodeMirror теряет место прокрутки на гигантской строке и рисует её
// почти целиком — такой документ показывается без переноса.
describe('CodeEditor: перенос длинных строк', () => {
  const giant = 'x'.repeat(MAX_WRAPPED_LINE + 1);
  const wraps = () => content.classList.contains('cm-lineWrapping');

  it('порог: ровно MAX_WRAPPED_LINE переносится, на символ больше — нет', () => {
    mountEditor({ value: `a\n${'x'.repeat(MAX_WRAPPED_LINE)}` });
    expect(wraps()).toBe(true);
    host.setValue(`a\n${giant}`);
    flushSync();
    expect(wraps()).toBe(false);
    host.setValue('a');
    flushSync();
    expect(wraps()).toBe(true);
  });

  it('длина считается построчно, в том числе с \\r\\n', () => {
    mountEditor({ value: Array(5).fill('x'.repeat(MAX_WRAPPED_LINE)).join('\r\n') });
    expect(wraps()).toBe(true);
  });

  it('вставленная гигантская строка выключает перенос, её удаление и отмена — возвращают', () => {
    mountEditor({ value: 'a\nb\nc' });
    view.dispatch({ changes: { from: 2, insert: giant } });
    expect(wraps()).toBe(false);
    undo(view);
    expect(wraps()).toBe(true);
    view.dispatch({ changes: { from: 2, insert: giant } });
    // Правка другой строки ничего не меняет.
    view.dispatch({ changes: { from: 0, insert: 'z' } });
    expect(wraps()).toBe(false);
    view.dispatch({ changes: { from: 3, to: 3 + giant.length } });
    expect(view.state.doc.toString()).toBe('za\nb\nc');
    expect(wraps()).toBe(true);
  });

  it('перенос возвращается, только когда гигантских строк не осталось', () => {
    mountEditor({ value: `${giant}\n${giant}` });
    view.dispatch({ changes: { from: 10 + 1, insert: '\n' } });
    expect(wraps()).toBe(false);
    view.dispatch({ changes: { from: view.state.doc.length - 5, to: view.state.doc.length } });
    expect(wraps()).toBe(true);
  });

  it('несколько правок одной строки в одной транзакции считают её один раз', () => {
    mountEditor({ value: `${giant}\n${giant}` });
    // Первая строка остаётся гигантской, вторая разбита на две короткие.
    const second = giant.length + 1;
    view.dispatch({
      changes: [
        { from: 1, insert: 'a' },
        { from: 5, insert: 'b' },
        { from: second + 1, insert: 'c' },
        { from: second + 5000, insert: '\n' },
      ],
    });
    expect(wraps()).toBe(false);
    view.dispatch({ changes: { from: 0, to: 100 } });
    expect(wraps()).toBe(true);
  });
});

describe('CodeEditor: подсветка', () => {
  it('json: ключ, строка и число получают классы', () => {
    mountEditor({ value: '{"a": 1, "b": "x"}', language: 'json' });
    expect(texts('.k-tok-key')).toEqual(['"a"', '"b"']);
    expect(texts('.k-tok-atom')).toEqual(['1']);
    expect(texts('.k-tok-string')).toEqual(['"x"']);
  });

  it('yaml: ключ, строка, значения и комментарий получают классы', () => {
    mountEditor({ value: 'a: "x"\nb: true # why', language: 'yaml' });
    expect(texts('.k-tok-key')).toEqual(['a', 'b']);
    expect(texts('.k-tok-string')).toEqual(['"x"']);
    expect(texts('.k-tok-atom')).toEqual(['true']);
    expect(texts('.k-tok-comment')).toEqual(['# why']);
  });

  it('text: без подсветки', () => {
    mountEditor({ value: '{"a": 1}' });
    expect(root.querySelector('[class*="k-tok-"]')).toBeNull();
  });
});

describe('CodeEditor: подпись и ошибка', () => {
  it('ошибка связана с полем', () => {
    mountEditor({ error: 'Bad JSON' });
    expect(content.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(content.getAttribute('aria-describedby')!)!.textContent).toBe('Bad JSON');
    host.set({ error: '' });
    flushSync();
    expect(content.hasAttribute('aria-invalid')).toBe(false);
    expect(content.hasAttribute('aria-describedby')).toBe(false);
  });

  it('подпись связана с полем, нажатие на неё ставит фокус', () => {
    mountEditor({ id: 'config', label: 'Config', required: true });
    const label = document.getElementById(content.getAttribute('aria-labelledby')!)!;
    expect(content.id).toBe('config');
    expect(label.textContent!.trim()).toBe('Config *');
    expect(content.getAttribute('aria-required')).toBe('true');
    label.click();
    expect(document.activeElement).toBe(content);
  });

  it('fill: подпись не рисуется, но имя у редактора есть', () => {
    mountEditor({ size: 'fill', label: 'Config' });
    expect(content.getAttribute('aria-label')).toBe('Config');
    expect(content.hasAttribute('aria-labelledby')).toBe(false);
    expect(root.textContent).not.toContain('Config');
  });
});

// Диалог слушает Tab и Escape выше редактора и на preventDefault не смотрит.
describe('CodeEditor: Tab и Escape внутри диалога', () => {
  const CODES: Record<string, number> = { Tab: 9, Escape: 27, f: 70, x: 88, Shift: 16 };

  afterEach(() => vi.useRealTimers());

  /** Дошла ли клавиша до блока, в котором стоит редактор. */
  function reaches(key: string, init: KeyboardEventInit = {}, target: Element = content) {
    const outer = vi.fn();
    root.addEventListener('keydown', outer);
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, keyCode: CODES[key], bubbles: true, cancelable: true, ...init }),
    );
    root.removeEventListener('keydown', outer);
    return outer.mock.calls.length > 0;
  }

  it('fill: Tab с отступом остаётся в редакторе, после Escape — уходит наружу', () => {
    mountEditor({ value: 'a', size: 'fill' });
    expect(reaches('Tab')).toBe(false);
    expect(host.value).toBe('  a');
    expect(reaches('Escape')).toBe(false);
    expect(reaches('Tab')).toBe(true);
    expect(host.value).toBe('  a');
  });

  it('fill: Escape закрывает поиск и наружу не выходит', () => {
    mountEditor({ value: 'a', size: 'fill' });
    reaches('f', { ctrlKey: true });
    const search = root.querySelector('.cm-search [name=search]')!;
    expect(reaches('Escape', {}, search)).toBe(false);
    expect(root.querySelector('.cm-search')).toBeNull();
  });

  it('fill: первый Escape остаётся, второй подряд выходит', () => {
    mountEditor({ value: 'a', size: 'fill' });
    expect(reaches('Escape')).toBe(false);
    reaches('Shift');
    expect(reaches('Escape')).toBe(true);
  });

  it('fill: другая клавиша и две секунды начинают счёт заново', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    mountEditor({ value: 'a', size: 'fill' });
    expect(reaches('Escape')).toBe(false);
    reaches('x');
    expect(reaches('Escape')).toBe(false);
    vi.setSystemTime(Date.now() + 2001);
    expect(reaches('Escape')).toBe(false);
    // Режим «Tab уводит» у CodeMirror живёт столько же.
    vi.setSystemTime(Date.now() + 2001);
    expect(reaches('Tab')).toBe(false);
  });

  it('field: Escape и Tab — хосту, а Escape, снявший выделение, — редактору', () => {
    mountEditor({ value: 'abc' });
    expect(reaches('Escape')).toBe(true);
    expect(reaches('Tab')).toBe(true);
    view.dispatch({ selection: { anchor: 0, head: 2 } });
    expect(reaches('Escape')).toBe(false);
    expect(view.state.selection.main.empty).toBe(true);
  });

  it('остальные клавиши проходят, даже обработанные', () => {
    mountEditor({ value: 'a', size: 'fill' });
    expect(reaches('f', { ctrlKey: true })).toBe(true);
    expect(reaches('x')).toBe(true);
  });

  it('снимается вместе с редактором', () => {
    mountEditor({ value: 'a', size: 'fill' });
    const box = root.querySelector('.k-code')!;
    const removed = vi.spyOn(box, 'removeEventListener');
    unmount(comp!);
    comp = null;
    expect(removed.mock.calls.map(([name]) => name)).toContain('keydown');
  });
});

describe('CodeEditor: размеры', () => {
  it('field: без номеров строк, Tab уводит дальше, поиска нет', () => {
    mountEditor({ value: 'a' });
    expect(root.querySelector('.cm-gutters')).toBeNull();
    expect(press('Tab', 9)).toBe(false);
    expect(press('f', 70, { ctrlKey: true })).toBe(false);
    expect(view.state.doc.toString()).toBe('a');
  });

  it('fill: номера строк, сворачивание, Tab делает отступ', () => {
    mountEditor({ value: 'a', size: 'fill' });
    expect(root.querySelector('.cm-lineNumbers')).not.toBeNull();
    expect(root.querySelector('.cm-foldGutter')).not.toBeNull();
    expect(press('Tab', 9)).toBe(true);
    expect(host.value).toBe('  a');
  });

  it('смена size переносит текст в новый блок', () => {
    mountEditor({ value: 'a' });
    type(view, 'b');
    host.set({ size: 'fill' });
    flushSync();
    const next = EditorView.findFromDOM(root)!;
    expect(root.querySelectorAll('.cm-editor')).toHaveLength(1);
    expect(next.state.doc.toString()).toBe('ba');
    expect(root.querySelector('.cm-lineNumbers')).not.toBeNull();
    type(next, 'c');
    expect(host.value).toBe('cba');
  });

  it('fill readonly: поиск открывается без замены, Tab не меняет текст', () => {
    mountEditor({ value: 'a', size: 'fill', readonly: true });
    expect(press('f', 70, { ctrlKey: true })).toBe(true);
    expect(root.querySelector('.cm-search [name=search]')).not.toBeNull();
    expect(root.querySelector('.cm-search [name=replace]')).toBeNull();
    expect(press('Tab', 9)).toBe(false);
    expect(view.state.doc.toString()).toBe('a');
  });
});
