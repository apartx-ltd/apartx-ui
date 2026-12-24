/** Клавиши ряда под терминалом — те, которых нет на экранной клавиатуре. */
export type TerminalKey = 'esc' | 'tab' | 'up' | 'down' | 'left' | 'right';

const ARROWS = { up: 'A', down: 'B', right: 'C', left: 'D' } as const;

/**
 * Что клавиша отправляет программе. `appCursor` — режим DECCKM: его включают vim, less и другие
 * полноэкранные программы, и стрелки в нём другие. С Ctrl режим ничего не меняет.
 */
export function keySequence(key: TerminalKey, mode: { ctrl: boolean; appCursor: boolean }): string {
  if (key === 'esc') return '\x1b';
  if (key === 'tab') return '\t';
  if (mode.ctrl) return `\x1b[1;5${ARROWS[key]}`;
  return `\x1b${mode.appCursor ? 'O' : '['}${ARROWS[key]}`;
}

/** Символ с зажатым Ctrl: `c` → `\x03`. Не один символ или символ без пары — без изменений. */
export function applyCtrl(data: string): string {
  if (data === ' ') return '\x00';
  if (data === '?') return '\x7f';
  // @ A–Z [ \ ] ^ _ и строчные буквы: управляющий код — младшие пять бит.
  return /^[@-_a-z]$/.test(data) ? String.fromCharCode(data.charCodeAt(0) & 0x1f) : data;
}
