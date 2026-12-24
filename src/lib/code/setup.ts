// Сборка расширений CodeMirror: языки, подсветка и набор для каждого размера редактора.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { bracketMatching, codeFolding, foldGutter, foldKeymap, syntaxHighlighting } from '@codemirror/language';
import { search, searchKeymap } from '@codemirror/search';
import type { Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { tagHighlighter, tags } from '@lezer/highlight';

export type CodeLanguage = 'json' | 'yaml' | 'text';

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

/** Общее для обоих размеров. */
export const baseExtensions: Extension = [
  history(),
  bracketMatching(),
  EditorView.lineWrapping,
  codeHighlight,
  keymap.of([...defaultKeymap, ...historyKeymap]),
];

/**
 * Только «на всю область». `Tab` здесь делает отступ; уйти с клавиатуры можно через `Esc`, затем
 * `Tab` — это встроено в CodeMirror. В поле формы `Tab` не занят и ведёт к следующему полю.
 */
export const fillExtensions: Extension = [
  lineNumbers(),
  codeFolding(),
  foldGutter(),
  search(),
  keymap.of([...searchKeymap, ...foldKeymap, indentWithTab]),
];
