// Prints `widgetFixtures` (src/lib/chat/widget/fixtures.ts) as JSON to stdout.
// fixtures.ts only has type imports, so node's built-in type stripping loads it with no TS runner.
// Usage: npm run widget:fixtures > kit-widget-fixtures.json
import { widgetFixtures } from '../src/lib/chat/widget/fixtures.ts'

process.stdout.write(`${JSON.stringify(widgetFixtures, null, 2)}\n`)
