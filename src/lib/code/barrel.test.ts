// Тяжёлые сторонние библиотеки живут на отдельных путях: кто путь не импортирует, тот библиотеку в
// сборку не получает. Реэкспорт из корневой бочки сломал бы это молча.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = readFileSync('src/lib/index.ts', 'utf8');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

describe('путь apartx-ui/code', () => {
  it('корневая бочка не тянет code', () => {
    expect(root).not.toMatch(/from '\.\/code/);
  });

  it('объявлен в exports', () => {
    expect(pkg.exports['./code']).toEqual({
      svelte: './src/lib/code/index.ts',
      types: './src/lib/code/index.ts',
    });
  });
});
