import type { ITheme } from '@xterm/xterm';

// Поле темы xterm → CSS-переменная. Каждая переменная обязана встречаться в styles/terminal.css:
// Tailwind оставляет в таблице только те токены, на которые есть ссылка.
const VARIABLES = {
  background: '--color-surface',
  foreground: '--color-on-surface',
  cursor: '--color-on-surface',
  // Символ под курсором-блоком.
  cursorAccent: '--color-surface',
  selectionBackground: '--color-primary-container',

  black: '--k-terminal-black',
  red: '--k-terminal-red',
  green: '--k-terminal-green',
  yellow: '--k-terminal-yellow',
  blue: '--k-terminal-blue',
  magenta: '--k-terminal-magenta',
  cyan: '--k-terminal-cyan',
  white: '--k-terminal-white',
  brightBlack: '--k-terminal-bright-black',
  brightRed: '--k-terminal-bright-red',
  brightGreen: '--k-terminal-bright-green',
  brightYellow: '--k-terminal-bright-yellow',
  brightBlue: '--k-terminal-bright-blue',
  brightMagenta: '--k-terminal-bright-magenta',
  brightCyan: '--k-terminal-bright-cyan',
  brightWhite: '--k-terminal-bright-white',
} satisfies Partial<Record<keyof ITheme, string>>;

/** Цвета терминала из вычисленных CSS-переменных элемента. Пустая переменная — цвет xterm. */
export function readTerminalTheme(el: Element): ITheme {
  const style = getComputedStyle(el);
  const theme: ITheme = {};
  for (const [field, variable] of Object.entries(VARIABLES) as [keyof typeof VARIABLES, string][]) {
    const value = style.getPropertyValue(variable).trim();
    if (value) theme[field] = value;
  }
  return theme;
}
