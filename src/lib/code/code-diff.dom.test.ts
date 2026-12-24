// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { getChunks } from '@codemirror/merge';
import { EditorView } from '@codemirror/view';
import CodeDiff from './CodeDiff.svelte';
import { MAX_WRAPPED_LINE } from './setup';
import Harness, { type HarnessApi } from './code-diff.harness.svelte';

type DiffProps = ComponentProps<typeof CodeDiff>;

let comp: Record<string, unknown> | null = null;
let root: HTMLElement;
let host: HarnessApi;

// В jsdom нет matchMedia; подмена запоминает запрос и слушателей.
const media = {
  matches: false,
  query: '',
  listeners: new Set<(e: { matches: boolean }) => void>(),
  set(matches: boolean) {
    media.matches = matches;
    for (const listener of media.listeners) listener({ matches });
    flushSync();
  },
};

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  media.matches = false;
  media.listeners.clear();
  window.matchMedia = ((query: string) => {
    // Свой запрос есть и у CodeMirror: он следит за печатью.
    if (query === 'print') return { matches: false, addEventListener() {}, removeEventListener() {} };
    media.query = query;
    return {
      get matches() {
        return media.matches;
      },
      addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => media.listeners.add(fn),
      removeEventListener: (_: string, fn: (e: { matches: boolean }) => void) => media.listeners.delete(fn),
    };
  }) as unknown as typeof window.matchMedia;
});

function cleanup() {
  if (comp) unmount(comp);
  comp = null;
  root?.remove();
}

afterEach(() => {
  cleanup();
  window.matchMedia = originalMatchMedia;
});

function mountDiff(props: Partial<DiffProps> = {}) {
  cleanup();
  root = document.createElement('div');
  document.body.appendChild(root);
  comp = mount(Harness, {
    target: root,
    props: {
      initial: { original: 'a\nb', value: 'a\nc', ...props },
      ready: (api: HarnessApi) => {
        host = api;
      },
    },
  });
  flushSync();
}

const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const texts = (selector: string) => all(selector).map((el) => el.textContent);
const editors = () => all('.cm-editor').length;
const contents = () => all('.cm-content');
const views = () => all('.cm-editor').map((el) => EditorView.findFromDOM(el)!);

describe('CodeDiff: раскладка', () => {
  it('split рисует два редактора, unified — один', () => {
    mountDiff({ layout: 'split' });
    expect(editors()).toBe(2);
    mountDiff({ layout: 'unified' });
    expect(editors()).toBe(1);
  });

  it('auto следит за шириной экрана', () => {
    mountDiff();
    expect(media.query).toBe('(max-width: 768px)');
    expect(editors()).toBe(2);
    media.set(true);
    expect(editors()).toBe(1);
    media.set(false);
    expect(editors()).toBe(2);
  });

  it('auto на узком экране сразу в один столбец', () => {
    media.matches = true;
    mountDiff();
    expect(editors()).toBe(1);
  });

  it('заданная раскладка сильнее ширины экрана', () => {
    media.matches = true;
    mountDiff({ layout: 'split' });
    expect(editors()).toBe(2);
  });

  it('layout меняется на лету, прежний редактор убран', () => {
    mountDiff({ layout: 'split' });
    host.set({ layout: 'unified' });
    flushSync();
    expect(editors()).toBe(1);
    expect(root.querySelector('.cm-mergeView')).toBeNull();
    host.set({ layout: 'split' });
    flushSync();
    expect(editors()).toBe(2);
    expect(all('.cm-mergeView')).toHaveLength(1);
  });

  it('после размонтирования слушатель ширины снят', () => {
    mountDiff();
    expect(media.listeners.size).toBe(1);
    unmount(comp!);
    comp = null;
    expect(media.listeners.size).toBe(0);
    expect(document.querySelector('.cm-editor')).toBeNull();
  });
});

describe('CodeDiff: разница', () => {
  it('split: удалённое слева, добавленное справа', () => {
    mountDiff({ layout: 'split' });
    expect(texts('.cm-merge-a .cm-changedLine')).toEqual(['b']);
    expect(texts('.cm-merge-b .cm-changedLine')).toEqual(['c']);
  });

  it('unified: удалённая строка над добавленной, кнопок принятия нет', () => {
    mountDiff({ layout: 'unified' });
    expect(texts('.cm-deletedLine')).toEqual(['b']);
    expect(texts('.cm-changedLine')).toEqual(['c']);
    expect(root.querySelector('button')).toBeNull();
  });

  it.each(['split', 'unified'] as const)('%s: смена value и original перерисовывает разницу', (layout) => {
    mountDiff({ original: 'a\nb', value: 'a\nb', layout });
    expect(root.querySelector('.cm-changedLine')).toBeNull();
    host.set({ value: 'a\nc' });
    flushSync();
    expect(texts('.cm-merge-b .cm-changedLine')).toEqual(['c']);
    host.set({ original: 'z\nc' });
    flushSync();
    expect(texts('.cm-merge-b .cm-changedLine')).toEqual(['a']);
    host.set({ original: 'a\nc' });
    flushSync();
    expect(editors()).toBe(0);
  });

  it.each(['split', 'unified'] as const)('%s: перевод строк \\r\\n строку изменённой не делает', (layout) => {
    mountDiff({ original: 'a\r\nb\r\nc', value: 'a\nb\nd', layout });
    expect(texts('.cm-merge-b .cm-changedLine')).toEqual(['d']);
    expect(texts(layout === 'split' ? '.cm-merge-a .cm-changedLine' : '.cm-deletedLine')).toEqual(['c']);
  });

  // Как у пустого текста: одна пустая строка в документе, но в прежнем тексте её никто не писал.
  it.each([
    ['пустой прежний текст: удалённой строки нет', '', 'none'],
    ['прежний текст из одного перевода строки: удалённая строка есть', '\n', 'block'],
  ])('unified, %s', (_name, original, display) => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = readFileSync('src/lib/styles/code.css', 'utf8');
    try {
      mountDiff({ original, value: 'a\nb', layout: 'unified' });
      expect(texts('.cm-changedLine')).toEqual(['a', 'b']);
      expect(all('.cm-deletedChunk').map((el) => getComputedStyle(el).display)).toEqual([display]);
      host.set({ original: 'x' });
      flushSync();
      expect(getComputedStyle(all('.cm-deletedChunk')[0]).display).toBe('block');
    } finally {
      style.remove();
    }
  });

  it.each(['split', 'unified'] as const)('%s: последний перевод строки добавлен или убран — это изменение', (layout) => {
    const removed = layout === 'split' ? '.cm-merge-a .cm-changedLine' : '.cm-deletedLine';
    mountDiff({ original: 'a\nb', value: 'a\nb\n', layout });
    expect(root.textContent).not.toContain('No changes');
    expect(texts(removed)).toEqual(['b']);
    expect(texts('.cm-merge-b .cm-changedLine')).toEqual(['b', '']);

    host.set({ original: 'a\nb\n', value: 'a\nb' });
    flushSync();
    expect(root.textContent).not.toContain('No changes');
    expect(texts(removed)).toEqual(['b', '']);
    expect(texts('.cm-merge-b .cm-changedLine')).toEqual(['b']);
  });

  // При малом scanLimit далёкие друг от друга правки сливаются в один кусок на весь текст.
  it.each(['split', 'unified'] as const)('%s: редкие правки в длинном тексте — изменены только их строки', (layout) => {
    const before = Array.from({ length: 3000 }, (_, i) => `line ${i} ${'word '.repeat(1 + ((i * 7) % 30))}`);
    const edited = [3, 753, 1503, 2253];
    const after = before.map((line, i) => (edited.includes(i) ? line.replace('word', 'other') : line));
    mountDiff({ original: before.join('\n'), value: after.join('\n'), layout });
    // Куски, а не строки в DOM: редактор рисует только видимую часть текста.
    const { state } = views().at(-1)!;
    const changed = getChunks(state)!.chunks.flatMap((chunk) => {
      const first = state.doc.lineAt(chunk.fromB).number;
      const last = state.doc.lineAt(chunk.endB).number;
      return Array.from({ length: last - first + 1 }, (_, i) => first + i - 1);
    });
    expect(changed).toHaveLength(edited.length);
    expect(changed).toEqual(edited);
  });

  it('длинный неизменный кусок свёрнут, подпись переводится', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n');
    mountDiff({
      original: `${lines}\nb`,
      value: `${lines}\nc`,
      layout: 'unified',
      phrases: { '$ unchanged lines': 'Без изменений: $' },
    });
    expect(texts('.cm-collapsedLines')).toEqual(['Без изменений: 17']);
    host.set({ phrases: { '$ unchanged lines': 'Unverändert: $' } });
    flushSync();
    expect(texts('.cm-collapsedLines')).toEqual(['Unverändert: 17']);
  });

  it('language подсвечивает обе стороны и меняется на лету', () => {
    mountDiff({ original: '{"a": 1}', value: '{"a": 2}', layout: 'split' });
    expect(texts('.k-tok-atom')).toEqual([]);
    host.set({ language: 'json' });
    flushSync();
    expect(texts('.k-tok-atom')).toEqual(['1', '2']);
    // В один столбец удалённая строка — виджет, а не часть документа.
    host.set({ layout: 'unified' });
    flushSync();
    expect(texts('.cm-deletedLine .k-tok-atom')).toEqual(['1']);
  });
});

describe('CodeDiff: изменений нет', () => {
  it('разница только в \\r\\n — изменений нет', () => {
    mountDiff({ original: 'a\r\nb', value: 'a\nb' });
    expect(root.textContent).toContain('No changes');
    expect(editors()).toBe(0);
  });

  it('emptyText переводится', () => {
    mountDiff({ original: 'a', value: 'a', emptyText: 'Изменений нет' });
    expect(root.textContent!.trim()).toBe('Изменений нет');
  });

  it('null и undefined — пустой текст', () => {
    mountDiff({ original: null as unknown as string, value: undefined as unknown as string });
    expect(root.textContent).toContain('No changes');
    host.set({ value: 'a' });
    flushSync();
    expect(texts('.cm-merge-b .cm-changedLine')).toEqual(['a']);
  });
});

describe('CodeDiff: только чтение и подписи', () => {
  it.each(['split', 'unified'] as const)('%s: не редактируется, но получает фокус', (layout) => {
    mountDiff({ layout });
    expect(contents()).toHaveLength(layout === 'split' ? 2 : 1);
    // jsdom не знает свойства contentEditable — смотрим атрибут.
    for (const content of contents()) {
      expect(content.getAttribute('contenteditable')).toBe('false');
      expect(content.tabIndex).toBe(0);
    }
    for (const view of views()) expect(view.state.readOnly).toBe(true);
  });

  it('подписи видны и служат именами редакторов', () => {
    mountDiff({ layout: 'split' });
    expect(contents().map((c) => c.getAttribute('aria-label'))).toEqual(['Before', 'After']);
    expect(root.textContent).toContain('Before');
    expect(root.textContent).toContain('After');
    host.set({ originalLabel: 'Saved', valueLabel: 'Draft', layout: 'unified' });
    flushSync();
    expect(contents().map((c) => c.getAttribute('aria-label'))).toEqual(['Saved / Draft']);
    expect(root.textContent).toContain('Saved');
    expect(root.textContent).toContain('Draft');
  });
});

describe('CodeDiff: перенос длинных строк', () => {
  const giant = 'x'.repeat(MAX_WRAPPED_LINE + 1);
  const wraps = () => contents().map((c) => c.classList.contains('cm-lineWrapping'));

  it('split: без переноса только сторона с гигантской строкой', () => {
    mountDiff({ layout: 'split' });
    expect(wraps()).toEqual([true, true]);
    host.set({ original: giant });
    flushSync();
    expect(wraps()).toEqual([false, true]);
    host.set({ original: 'a', value: giant });
    flushSync();
    expect(wraps()).toEqual([true, false]);
  });

  it('unified: гигантская строка в любом из текстов выключает перенос', () => {
    mountDiff({ layout: 'unified' });
    expect(wraps()).toEqual([true]);
    host.set({ original: giant });
    flushSync();
    expect(wraps()).toEqual([false]);
    host.set({ original: 'a', value: giant });
    flushSync();
    expect(wraps()).toEqual([false]);
  });
});
