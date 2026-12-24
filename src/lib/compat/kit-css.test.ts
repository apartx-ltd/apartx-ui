// Хост сканирует исходники кита целиком, поэтому класс любого компонента попадает в CSS каждого
// приложения, даже если компонент там не используется, — и роняет его compat:check.
import tailwindcss from '@tailwindcss/vite';
import { build } from 'vite';
import { expect, it } from 'vitest';
import { collectCssProblems } from './check.js';
import { compatCss } from './compat-css.js';

async function buildKitCss(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [tailwindcss()],
    build: { write: false, rollupOptions: { input: 'src/lib/compat/__fixtures__/kit.css' } },
  });
  const outputs = [result].flat().flatMap((r) => ('output' in r ? r.output : []));
  const css = outputs.find((file) => file.type === 'asset' && file.fileName.endsWith('.css'));
  if (css?.type !== 'asset') throw new Error('в сборке нет CSS');
  return css.source.toString();
}

it('CSS кита после компат-слоя проходит compat:check', { timeout: 60_000 }, async () => {
  const css = await buildKitCss();
  // Просканировано всё: класс из компонента и правило из таблицы кита на месте.
  expect(css).toContain('.group\\/work-tab');
  expect(css).toContain('.k-terminal');
  expect(collectCssProblems('kit.css', compatCss(css))).toEqual([]);
});
