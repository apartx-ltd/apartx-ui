// Тяжёлые сторонние библиотеки живут на отдельных путях: кто путь не импортирует, тот библиотеку в
// сборку не получает. Реэкспорт из корневой бочки сломал бы это молча.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = readFileSync('src/lib/index.ts', 'utf8');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

describe.each(['code', 'terminal'])('путь apartx-ui/%s', (name) => {
  it('корневая бочка его не тянет', () => {
    expect(root).not.toContain(`from './${name}`);
  });

  it('объявлен в exports', () => {
    expect(pkg.exports[`./${name}`]).toEqual({
      svelte: `./src/lib/${name}/index.ts`,
      types: `./src/lib/${name}/index.ts`,
    });
  });
});
