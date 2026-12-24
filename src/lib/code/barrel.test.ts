// Тяжёлые сторонние библиотеки живут на отдельных путях: кто путь не импортирует, тот библиотеку в
// сборку не получает. Импорт из любого модуля, до которого дотягивается корневая бочка, сломал бы
// это молча.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const HEAVY = ['code', 'terminal'];
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

/** Статические импорты и реэкспорты; `import()` не в счёт — он грузится отдельно. */
function staticImports(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, '');
  const statements = /\b(?:import|export)\s+(?:[\w$*{][^'"`;()]*?\bfrom\s*)?(['"])([^'"\n]+)\1/g;
  return [...code.matchAll(statements)].map((match) => match[2]);
}

function resolve(from: string, specifier: string): string {
  const base = join(dirname(from), specifier.replace(/\?.*$/, ''));
  const candidates = [base, `${base}.ts`, `${base}.js`, `${base}.svelte`, `${base}.svelte.ts`, `${base}/index.ts`];
  const file = candidates.find((path) => existsSync(path) && statSync(path).isFile());
  if (!file) throw new Error(`${from}: не найден ${specifier}`);
  return file;
}

/** Все модули кита и пакеты, которые тянет за собой `entry`. */
function reach(entry: string) {
  const files = new Set([entry]);
  const packages = new Set<string>();
  // Множество растёт во время обхода — цикл дойдёт и до добавленного.
  for (const file of files) {
    if (!/\.(ts|js|svelte)$/.test(file)) continue;
    for (const specifier of staticImports(readFileSync(file, 'utf8'))) {
      if (specifier.startsWith('.')) files.add(resolve(file, specifier));
      else packages.add(specifier);
    }
  }
  return { files: [...files], packages: [...packages] };
}

const heavyFiles = (files: string[]) =>
  files.filter((file) => HEAVY.some((name) => file.startsWith(join('src/lib', name, '/'))));
const heavyPackages = (packages: string[]) => packages.filter((name) => /^@(codemirror|lezer|xterm)\//.test(name));

describe('пути apartx-ui/code и apartx-ui/terminal', () => {
  it('разбор импортов: обе кавычки, несколько строк, реэкспорт, голый импорт', () => {
    const source = `
      import a, { b } from './a';
      import type { T } from "./b";
      import {
        c,
      } from './c';
      export * from "./d";
      export { default as E } from './E.svelte';
      import './f.css';
      export const g = 1; // from './no'
      // import h from './no';
      const i = import('./no');
      export function j(text = 'from') { return text; }
    `;
    expect(staticImports(source)).toEqual(['./a', './b', './c', './d', './E.svelte', './f.css']);
  });

  it('корневая бочка до них не дотягивается', () => {
    const root = reach('src/lib/index.ts');
    // Обход дошёл до компонентов, а не остановился на бочке.
    expect(root.files).toContain('src/lib/ui/display/WorkTabs.svelte');
    expect(root.files.length).toBeGreaterThan(100);
    expect(heavyFiles(root.files)).toEqual([]);
    expect(heavyPackages(root.packages)).toEqual([]);
  });

  it.each(HEAVY)('%s: сам путь обход находит, он объявлен в exports', (name) => {
    const own = reach(`src/lib/${name}/index.ts`);
    expect(heavyFiles(own.files).length).toBeGreaterThan(2);
    expect(pkg.exports[`./${name}`]).toEqual({
      svelte: `./src/lib/${name}/index.ts`,
      types: `./src/lib/${name}/index.ts`,
    });
  });
});
