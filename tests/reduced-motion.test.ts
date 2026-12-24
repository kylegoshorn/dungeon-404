import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

test('Reduce Motion turns transitions off instead of making them very short, which crashes Safari 18.4 when the fonts load', () => {
  const css = readdirSync('src', { recursive: true }).map(String).filter(f => f.endsWith('.css')).map(f => [f, readFileSync('src/' + f, 'utf8')] as const)
  const globals = css.find(([f]) => f === 'app/globals.css')![1]
  assert.equal(globals.match(/transition-duration: 0s !important/g)?.length, 2, 'the device setting and the in-app setting')
  for (const [f, text] of css) for (const [, value] of text.matchAll(/transition-duration:\s*([\d.e-]+)m?s\s*!important/g)) assert.equal(Number(value), 0, f)
})

test('H.A.L.L., keycards and loot crates carry no filter, because a filtered SVG with moving parts crashes Safari 18.4', () => {
  const rules = readdirSync('src', { recursive: true }).map(String).filter(f => f.endsWith('.css')).flatMap(f => [...readFileSync('src/' + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [f, m[1].trim(), m[2]] as const))
  assert.ok(rules.some(([, selector]) => selector === '.hall-avatar'))
  for (const [f, selector, body] of rules) if (/hall-avatar|\.ha-|\.keycard|\.lootcrate/.test(selector)) assert.doesNotMatch(body, /(^|[;\s])(-webkit-)?filter:\s*(?!none)/, `${f}: ${selector}`)
})
