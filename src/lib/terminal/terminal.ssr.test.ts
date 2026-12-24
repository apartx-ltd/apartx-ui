// На сервере терминал — пустая область: библиотеку он грузит только в браузере.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compile } from 'svelte/compiler';

it('серверная сборка компонента не импортирует xterm статически', () => {
  const source = readFileSync('src/lib/terminal/Terminal.svelte', 'utf8');
  const { js } = compile(source, { generate: 'server', filename: 'Terminal.svelte' });
  expect(js.code).not.toMatch(/^import .*@xterm/m);
  expect(js.code).toMatch(/import\('@xterm\/xterm'\)/);
});
