// Имитация оболочки для демо: никакого сервера, всё внутри страницы. Пишет в терминал так, как это
// делает настоящий хост, — следующая часть только после того, как обработана предыдущая.

export interface ShellTerminal {
  write(data: string | Uint8Array): Promise<void>;
  clear(): void;
  getSize(): { cols: number; rows: number } | null;
}

const PROMPT = '\x1b[32mdemo\x1b[0m $ ';
const FLOOD_TOTAL = 5 * 1024 * 1024;
const FLOOD_PART = 32 * 1024;

const HELP = [
  'help    this list',
  'colors  16 ANSI colours, bold, underline',
  'size    size of the terminal in characters',
  'flood   5 MiB of output in parts of 32 KiB (Ctrl+C stops it)',
  'link    a link sent by the program: it does not open',
  'pager   full-screen program: arrows, wheel or a finger scroll, q quits',
  'mouse   the same, but it asks for mouse reports',
  'clear   clear the screen',
  'exit    end the session: output stays, input is off',
];

const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];

function colors(): string {
  const rows = NAMES.map((name, i) => {
    const cell = name.padEnd(9);
    return `\x1b[3${i}m${cell}\x1b[0m\x1b[9${i}m${cell}\x1b[0m\x1b[4${i}m${cell}\x1b[0m\x1b[10${i}m${cell}\x1b[0m`;
  });
  return [...rows, '\x1b[1mbold\x1b[0m \x1b[4munderline\x1b[0m \x1b[7minverse\x1b[0m \x1b[2mdim\x1b[0m'].join('\r\n');
}

export function createFakeShell(terminal: ShellTerminal, onExit: () => void) {
  let line = '';
  // Набранное, пока команда работает: разбирается после неё, как в настоящей оболочке.
  let ahead = '';
  let running = false;
  let stopped = false;
  // Полноэкранная программа забирает весь ввод себе.
  let program: ((data: string) => void) | null = null;

  /** Второй экран, как у less: прежний вывод возвращается после выхода. */
  async function pager(mouse: boolean) {
    const last = 200;
    let top = 1;
    const draw = (received: string) => {
      const rows = terminal.getSize()?.rows ?? 24;
      const body = Array.from({ length: rows - 1 }, (_, i) => `line ${top + i}\x1b[K`).join('\r\n');
      return terminal.write(`\x1b[H${body}\r\n\x1b[7m${received} q quits\x1b[0m\x1b[K`);
    };
    await terminal.write(`\x1b[?1049h\x1b[?25l${mouse ? '\x1b[?1000h\x1b[?1006h' : ''}`);
    await draw('');
    await new Promise<void>((quit) => {
      program = (data) => {
        if (data === 'q' || data === '\x03') return quit();
        // Стрелки и отчёты колеса: 64 — вверх, 65 — вниз.
        if (/^\x1b(\[A|\[<64;)/.test(data)) top = Math.max(1, top - 1);
        else if (/^\x1b(\[B|\[<65;)/.test(data)) top = Math.min(last, top + 1);
        void draw(data.replace(/\x1b/g, '^['));
      };
    });
    program = null;
    await terminal.write('\x1b[?1000l\x1b[?1006l\x1b[?25h\x1b[?1049l');
  }

  async function flood() {
    const row = `${'0123456789abcdef'.repeat(4)}\r\n`;
    const part = new TextEncoder().encode(row.repeat(Math.ceil(FLOOD_PART / row.length)).slice(0, FLOOD_PART));
    const started = performance.now();
    let sent = 0;
    while (sent < FLOOD_TOTAL && !stopped) {
      await terminal.write(part);
      sent += part.length;
    }
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    await terminal.write(`\r\n${(sent / 1024 / 1024).toFixed(1)} MiB in ${seconds} s\r\n`);
  }

  async function run(command: string) {
    switch (command) {
      case '':
        break;
      case 'help':
        await terminal.write(`${HELP.join('\r\n')}\r\n`);
        break;
      case 'colors':
        await terminal.write(`${colors()}\r\n`);
        break;
      case 'size': {
        const size = terminal.getSize();
        await terminal.write(size ? `${size.cols} x ${size.rows}\r\n` : 'not measured yet\r\n');
        break;
      }
      case 'flood':
        await flood();
        break;
      case 'link':
        await terminal.write('\x1b]8;;https://example.com\x1b\\example.com\x1b]8;;\x1b\\\r\n');
        break;
      case 'pager':
      case 'mouse':
        await pager(command === 'mouse');
        break;
      case 'clear':
        terminal.clear();
        break;
      case 'exit':
        await terminal.write('Session ended\r\n');
        onExit();
        return;
      default:
        await terminal.write(`unknown command: ${command}\r\n`);
    }
    await terminal.write(PROMPT);
  }

  async function start() {
    line = '';
    await terminal.write(`Type \x1b[1mhelp\x1b[0m and press Enter\r\n${PROMPT}`);
  }

  function input(data: string | Uint8Array) {
    if (typeof data !== 'string') return;
    if (program) {
      program(data);
      return;
    }
    if (running) {
      if (data === '\x03') stopped = true;
      else ahead += data;
      return;
    }
    // Клавиши с кодом из нескольких символов (стрелки) показываются как есть: ^[[A.
    if (data.startsWith('\x1b')) {
      void terminal.write(data.replace(/\x1b/g, '^['));
      return;
    }
    const chars = [...data];
    for (const [i, char] of chars.entries()) {
      if (char === '\r') {
        const command = line.trim();
        line = '';
        running = true;
        stopped = false;
        ahead = chars.slice(i + 1).join('');
        void terminal
          .write('\r\n')
          .then(() => run(command))
          .finally(() => {
            running = false;
            const rest = ahead;
            ahead = '';
            input(rest);
          });
        return;
      }
      if (char === '\x7f') {
        if (!line) continue;
        line = [...line].slice(0, -1).join('');
        void terminal.write('\b \b');
      } else if (char === '\x03') {
        line = '';
        void terminal.write(`^C\r\n${PROMPT}`);
      } else if (char >= ' ') {
        line += char;
        void terminal.write(char);
      } else {
        void terminal.write(`^${String.fromCharCode(char.charCodeAt(0) + 64)}`);
      }
    }
  }

  return { start, input };
}
