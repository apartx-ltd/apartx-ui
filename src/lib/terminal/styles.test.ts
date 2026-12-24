// Хост может держать на странице и свой xterm.js: правила кита его не трогают.
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { expect, it } from 'vitest';

it('каждое правило terminal.css стоит под .k-terminal', () => {
  const root = postcss.parse(readFileSync('src/lib/styles/terminal.css', 'utf8'));
  const selectors: string[] = [];
  root.walkRules((rule) => {
    selectors.push(...rule.selectors);
  });
  expect(selectors.length).toBeGreaterThan(40);
  expect(selectors.filter((selector) => !/^\.k-terminal(?![\w-])/.test(selector))).toEqual([]);
});
