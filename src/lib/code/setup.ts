// Сборка расширений CodeMirror: языки, подсветка и набор для каждого размера редактора.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { bracketMatching, codeFolding, foldGutter, foldKeymap, syntaxHighlighting } from '@codemirror/language';
import { search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, StateField, Text, type ChangeDesc, type Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { tagHighlighter, tags } from '@lezer/highlight';

export type CodeLanguage = 'json' | 'yaml' | 'text';

/** Документ CodeMirror: `\r\n` и `\r` становятся `\n`, отсутствующий текст — пустым. */
export function toDoc(text: string | null | undefined): Text {
  return Text.of((text ?? '').split(/\r\n?|\n/));
}

export function languageExtension(language: CodeLanguage): Extension {
  if (language === 'json') return json();
  if (language === 'yaml') return yaml();
  return [];
}

/**
 * Подсветка постоянными классами `k-tok-*`, а не темой CodeMirror: цвета лежат в
 * `styles/code.css` токенами и следуют за светлой и тёмной темой сами.
 */
export const codeHighlight: Extension = syntaxHighlighting(
  tagHighlighter([
    { tag: tags.propertyName, class: 'k-tok-key' },
    { tag: tags.string, class: 'k-tok-string' },
    { tag: [tags.number, tags.bool, tags.null], class: 'k-tok-atom' },
    { tag: tags.comment, class: 'k-tok-comment' },
  ]),
);

/**
 * Документ со строкой длиннее этого показывается без переноса, с горизонтальной прокруткой. С
 * переносом и колонкой номеров CodeMirror ошибается в высоте гигантской строки: прокрутка
 * попадает не туда, а строка рисуется почти целиком (мегабайт JSON — больше ста тысяч элементов).
 *
 * Предел библиотеки остаётся и без переноса: скрытую часть строки она рисует пустотой не шире
 * 2 000 000 пикселей. В строке длиннее примерно 200 000 символов прыжок полосой прокрутки может
 * попасть не туда или показать пустое место. Сжатый JSON хост форматирует перед показом.
 */
export const MAX_WRAPPED_LINE = 10_000;

/** Сколько строк длиннее `MAX_WRAPPED_LINE` в документе или в его строках `first`…`last`. */
export function countGiantLines(doc: Text, first = 1, last = doc.lines): number {
  let count = 0;
  for (const line of doc.iterLines(first, last + 1)) if (line.length > MAX_WRAPPED_LINE) count++;
  return count;
}

/** Новое число гигантских строк после правки: смотрит только на затронутые строки. */
function updateGiantLines(count: number, before: Text, after: Text, changes: ChangeDesc): number {
  let next = count;
  // Правки одной транзакции могут попасть в одну строку — каждая строка считается один раз.
  let seenBefore = 0;
  let seenAfter = 0;
  const touched = (doc: Text, from: number, to: number, seen: number) => {
    const first = Math.max(seen + 1, doc.lineAt(from).number);
    const last = doc.lineAt(to).number;
    return { count: first <= last ? countGiantLines(doc, first, last) : 0, last };
  };
  changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    const old = touched(before, fromA, toA, seenBefore);
    const now = touched(after, fromB, toB, seenAfter);
    next += now.count - old.count;
    seenBefore = old.last;
    seenAfter = now.last;
  });
  return next;
}

const wrapCompartment = new Compartment();
const wrapFor = (giantLines: number): Extension => (giantLines > 0 ? [] : EditorView.lineWrapping);

const giantLinesField = StateField.define<number>({
  create: (state) => countGiantLines(state.doc),
  update: (count, tr) =>
    tr.docChanged ? updateGiantLines(count, tr.startState.doc, tr.newDoc, tr.changes) : count,
});

/** Перенос длинных строк, который сам выключается, пока в документе есть гигантская строка. */
export function softWrap(doc: Text): Extension {
  const initial = countGiantLines(doc);
  return [
    giantLinesField.init(() => initial),
    wrapCompartment.of(wrapFor(initial)),
    // Эффект едет в самой правке: гигантская строка ни на один кадр не рисуется с переносом.
    EditorState.transactionExtender.of((tr) => {
      if (!tr.docChanged) return null;
      const before = tr.startState.field(giantLinesField);
      const after = updateGiantLines(before, tr.startState.doc, tr.newDoc, tr.changes);
      return before > 0 === after > 0 ? null : { effects: wrapCompartment.reconfigure(wrapFor(after)) };
    }),
  ];
}

/** Общее для обоих размеров; перенос строк зависит от документа и стоит отдельно, см. `softWrap`. */
export const baseExtensions: Extension = [
  history(),
  bracketMatching(),
  codeHighlight,
  keymap.of([...defaultKeymap, ...historyKeymap]),
];

/**
 * Только «на всю область». `Tab` здесь делает отступ; уйти с клавиатуры можно через `Esc`, затем
 * `Tab` — это встроено в CodeMirror; что из этого видит хост — `contain-keys.ts`. В поле формы `Tab` не занят и ведёт к следующему полю.
 */
export const fillExtensions: Extension = [
  lineNumbers(),
  codeFolding(),
  foldGutter(),
  search(),
  keymap.of([...searchKeymap, ...foldKeymap, indentWithTab]),
];
