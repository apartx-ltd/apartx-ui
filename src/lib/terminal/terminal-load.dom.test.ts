// @vitest-environment jsdom
// Библиотека не загрузилась (сеть, устаревшая сборка): вывод хоста не должен повиснуть на write.
import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Harness, { type HarnessApi } from './terminal.harness.svelte';

vi.mock('@xterm/xterm', () => {
  throw new Error('chunk is gone');
});

let comp: Record<string, unknown> | null = null;

afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  vi.restoreAllMocks();
});

it('ошибка загрузки: write завершается, в консоли одна запись', async () => {
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as any;
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  let host!: HarnessApi;
  comp = mount(Harness, {
    target: document.body,
    props: { initial: { label: 'Shell', keyRow: true }, ready: (api: HarnessApi) => (host = api) },
  });
  flushSync();

  await expect(host.term.write('before')).resolves.toBeUndefined();
  await expect(host.term.write('after')).resolves.toBeUndefined();
  host.term.clear();
  host.term.focus();
  flushSync();
  const keys = [...document.querySelectorAll<HTMLButtonElement>('[data-terminal-key]')];
  expect(keys).toHaveLength(7);
  expect(keys.every((key) => key.disabled)).toBe(true);

  expect(host.term.getSize()).toBeNull();
  expect(logged).toHaveBeenCalledTimes(1);
  expect(logged.mock.calls[0][0]).toContain('Terminal');
});
