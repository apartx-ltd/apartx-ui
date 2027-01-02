import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Most clients draw no charts: chart.js reaches a bundle only through the `apartx-ui/chat/widget-chart` entry.

const LIB = fileURLToPath(new URL('../../..', import.meta.url))
const IMPORT = /(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g

/** Every kit file and package reachable from `entry` through value imports, dynamic ones included. */
function reachable(entry: string): Set<string> {
  const seen = new Set<string>()
  const queue = [resolve(LIB, entry)]
  while (queue.length > 0) {
    const file = queue.pop() as string
    if (seen.has(file)) continue
    seen.add(file)
    if (!file.startsWith(LIB) || !/\.(ts|js|svelte)$/.test(file)) continue
    // Comments carry usage examples with imports of their own.
    const code = readFileSync(file, 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '')
    for (const [, fixed, dynamic] of code.matchAll(IMPORT)) {
      const spec = fixed ?? dynamic
      // The walk follows relative paths only: a kit file behind an alias would pass for a package.
      if (/^(\$|#|\/|@\/|~|src\/|apartx-ui)/.test(spec)) throw new Error(`${file}: ${spec} is not a relative import`)
      const base = resolve(dirname(file), spec)
      const local = [base, `${base}.ts`, `${base}.js`, `${base}/index.ts`].find((path) => /\.\w+$/.test(path) && existsSync(path))
      if (spec.startsWith('.') && !local) throw new Error(`${file}: cannot resolve ${spec}`)
      queue.push(spec.startsWith('.') ? (local as string) : spec)
    }
  }
  return seen
}

describe('chart.js stays out of the chat entry', () => {
  const chart = resolve(LIB, 'chart/Chart.svelte')

  it.each(['chat/index.ts', 'index.ts'])('%s does not reach it', (entry) => {
    const files = reachable(entry)
    // The walk did go through the cards.
    expect(files).toContain(resolve(LIB, 'chat/widget/BlockList.svelte'))
    expect(files).not.toContain(chart)
    // `chart.js/auto` and other subpaths too.
    expect([...files].filter((file) => /^chart\.js(\/|$)/.test(file))).toEqual([])
  })

  it('the separate entry does', () => {
    const files = reachable('chat/widget/chart/index.ts')
    expect(files).toContain(chart)
    expect(files).toContain('chart.js')
  })
})
