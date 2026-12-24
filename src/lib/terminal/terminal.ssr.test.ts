// На сервере терминал — пустая область: xterm.js грузится только в браузере, и сам импорт компонента
// в Node не должен его тянуть (именованный импорт из пакета CommonJS там падает).
import { expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { Terminal } from './index';

const loaded = vi.hoisted(() => ({ xterm: false }));
vi.mock('@xterm/xterm', () => {
  loaded.xterm = true;
  return {};
});

it('рендерит пустую область и не трогает xterm', () => {
  const { body } = render(Terminal, { props: { label: 'Shell' } });
  const html = body.replace(/<!--.*?-->/g, '');
  expect(html).toMatch(/^<div class="k-terminal [^"]*"><div class="[^"]*"><div class="[^"]*"><\/div><\/div>\s*<\/div>$/);
  expect(loaded.xterm).toBe(false);
});
