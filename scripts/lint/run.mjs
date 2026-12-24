// npm run lint: the Next.js and TypeScript rules over src/. Errors that already existed are counted in baseline.json, so
// the command fails only when a change adds a new one. `npm run lint -- --all` lists everything; `--write` saves a new baseline.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(process.env.LINT_ROOT ?? path.join(here, '../..')), base = path.join(here, 'baseline.json')
if (!existsSync(path.join(here, 'node_modules'))) execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: here, stdio: 'inherit' })
const { ESLint } = await import('eslint'), load = createRequire(import.meta.url)
const rules = n => { const m = load(n); return m.default ?? m }
const lint = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: [...rules('eslint-config-next/core-web-vitals'), ...rules('eslint-config-next/typescript'), { settings: { react: { version: '19' } },
  // Plain <img> is deliberate: paintings are bundled at the sizes used, and next/image would need a paid optimizer.
  rules: { '@next/next/no-img-element': 'off' } }] })
const found = {}, lines = []
for (const f of await lint.lintFiles(['src/**/*.{ts,tsx}'])) for (const m of f.messages) {
  const file = path.relative(root, f.filePath), key = `${file} ${m.ruleId ?? 'parse'}`
  found[key] = (found[key] ?? 0) + 1
  lines.push([key, `${file}:${m.line} ${m.ruleId}: ${m.message.split('\n')[0]}`])
}
if (process.argv.includes('--write')) { writeFileSync(base, JSON.stringify(Object.fromEntries(Object.entries(found).sort()), null, 1) + '\n'); console.log(`Baseline saved: ${lines.length} known findings.`); process.exit(0) }
const known = JSON.parse(readFileSync(base, 'utf8')), worse = Object.keys(found).filter(k => found[k] > (known[k] ?? 0))
for (const [k, text] of lines) if (process.argv.includes('--all') || worse.includes(k)) console.log(text)
console.log(worse.length ? `New lint findings in: ${worse.join(', ')}` : `No new lint findings (${lines.length} known, listed in scripts/lint/baseline.json).`)
process.exit(worse.length ? 1 : 0)
