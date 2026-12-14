// Sprint 16: family-report PDFs keep student writing exactly (fictional text only).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { writePdf, wrapLines, lineText, unsupportedCharacters } from '../src/lib/sheets/pdf-write.ts'
import { reportBlocks, type StudentReport } from '../src/lib/grading/reports.ts'
import { pdfPages, pdfText } from './helpers-pdf.ts'

const SAMPLES = {
  english: 'An algorithm is a list of steps that solves a problem.',
  spanish: '¿Qué es un algoritmo? Es una secuencia de pasos: añadir, comparar y repetir. ¡Pingüino!',
  traditional: '演算法是一組有順序的步驟，用來解決問題。我們學習資訊科學。',
  simplified: '算法是一组有顺序的步骤，用来解决问题。我们学习计算机科学。',
  accents: 'Crème brûlée, naïve façade, São Paulo, Ångström, Dvořák, Łódź, Tiếng Việt',
  math: '∑ᵢ xᵢ² ≤ ∞, √2 ≈ 1.414, ∀x ∈ ℝ, f(x) = x³ − 2x ≠ 0, θ = π/4, A ⊂ B, 3 × 4 ÷ 2 ± 1 → ⇒',
  code: 'if (score >= 10 && !done) { print("Level up!"); arr[i] = x % 2 == 0 ? `even` : \'odd\'; } // ~^|\\$#@',
  other: 'Ελληνικά, Русский, 日本語のひらがな, 한국어 문장, emoji 😀🎉 ★ ✓',
}

function report(name: string, original: string, revised: string | null = null): StudentReport {
  const now = '2026-12-14T15:00:00.000Z'
  return { studentId: name, name, grade: '8th', rangeLabel: 'Week 5', generatedAt: now,
    totals: { required: 1, submitted: 1, onTime: 1, late: 0, missing: 0, excused: 0, points: 2, maxPoints: 2, completionPct: 100 },
    weeks: [{ seasonId: 's', week: 5, world: 'World 2', classroom: '8th · Period 1', required: 1, submitted: 1, onTime: 1, late: 0, missing: 0, excused: 0, open: 0, completionPct: 100, summary: '1/1',
      grade: { points: 2, maxPoints: 2, comment: 'Très bien — 很好' },
      days: [{ date: '2026-12-14', lesson: 'Algorithms · 算法', question: 'What is an algorithm? ¿Qué es?', original, revised, submittedAt: now, revisedAt: revised ? now : null, deadline: now, status: 'on time', points: 2, maxPoints: 2, comment: 'Gracias — 謝謝' }] }] } as StudentReport
}

const flat = (s: string) => s.replace(/\s+/g, '')

test('every sample language survives a detailed report PDF exactly', () => {
  const all = Object.values(SAMPLES).join('\n')
  const pdf = writePdf(reportBlocks(report('Robin Fictionale', all, SAMPLES.traditional + ' ' + SAMPLES.math), 'combined'), { title: 'Informe — 报告', footer: 'Robin Fictionale · 第5周' })
  const text = pdfText(pdf)
  for (const [k, s] of Object.entries(SAMPLES)) assert.ok(flat(text).includes(flat(s)), `${k} sample not preserved`)
  for (const s of ['Très bien — 很好', 'Gracias — 謝謝', 'Algorithms · 算法', '第5周'])
    assert.ok(text.includes(s), `missing ${s}`)
  assert.ok(!text.includes('�'), 'unmapped glyph')
  assert.ok(!/\?\?/.test(text), 'question-mark replacement')
  assert.equal(unsupportedCharacters(all).length, 0)
  assert.ok(!text.includes('cannot draw'), 'no unsupported-character note when everything is drawable')
  const raw = pdf.toString('latin1')
  assert.match(raw, /\/FontFile2/)
  assert.ok(pdf.length < 600_000, `fonts are subset (got ${pdf.length} bytes)`)
})

test('characters no bundled font can draw are printed as codes with a visible note, never "?"', () => {
  const hindi = 'नमस्ते', arabic = 'مرحبا'
  assert.deepEqual(unsupportedCharacters(`ok ${hindi}`).sort(), [...new Set([...hindi].map(c => c.codePointAt(0)!))].sort())
  assert.ok(unsupportedCharacters(arabic).length > 0, 'right-to-left text is reported, not drawn backwards')
  const text = pdfText(writePdf(reportBlocks(report('Avery Yarrowby', `Answer: ${hindi} and ${arabic} and 你好`), 'detailed'), { title: 'T' }))
  assert.match(text, /Note: this PDF cannot draw \d+ characters/)
  assert.match(text, /\[U\+0928\]/)
  assert.match(text, /\[U\+0645\]/)
  assert.ok(text.includes('你好'))
  assert.ok(!/Answer: \?/.test(text))
})

test('long answers wrap inside the page, keep indentation and break pages', () => {
  const longCjk = SAMPLES.simplified.repeat(60), longLatin = `${SAMPLES.spanish} `.repeat(80)
  const url = 'https://example.invalid/' + 'segment/'.repeat(40)
  for (const [t, size] of [[longCjk, 10], [longLatin, 10], [url, 10], [SAMPLES.code.repeat(5), 8.5]] as const) {
    const lines = wrapLines(t, 300, size)
    assert.ok(lines.length > 1)
    for (const l of lines) assert.ok(l.width * size / 1000 <= 300 + 0.01, `line too wide: ${l.width * size / 1000}`)
    assert.equal(flat(lines.map(lineText).join('')), flat(t), 'wrapping loses no characters')
  }
  // Chinese punctuation stays with the preceding character.
  for (const l of wrapLines(longCjk, 300, 10).map(lineText)) assert.ok(!/^[，。]/.test(l), `line starts with punctuation: ${l.slice(0, 5)}`)
  const code = wrapLines('def f(x):\n    return x * 2', 400, 10).map(lineText)
  assert.deepEqual(code, ['def f(x):', '    return x * 2'])

  const pages = pdfPages(writePdf(reportBlocks(report('Robin Fictionale', longCjk + '\n' + longLatin), 'detailed'), { title: 'T', footer: 'Robin Fictionale' }))
  assert.ok(pages.length >= 2, `expected page breaks, got ${pages.length}`)
  pages.forEach((p, i) => assert.ok(p.includes(`page ${i + 1} of ${pages.length}`)))
  assert.ok(flat(pages.join('')).includes(flat(longCjk)))
})

test('combined and per-student downloads keep each student’s own text', () => {
  const a = report('Robin Fictionale', SAMPLES.traditional), b = report('Avery Yarrowby', SAMPLES.spanish, SAMPLES.math)
  const pa = pdfText(writePdf(reportBlocks(a, 'combined'), { title: 'A', footer: a.name }))
  const pb = pdfText(writePdf(reportBlocks(b, 'combined'), { title: 'B', footer: b.name }))
  assert.ok(pa.includes(SAMPLES.traditional) && !flat(pa).includes(flat(SAMPLES.spanish)))
  assert.ok(flat(pb).includes(flat(SAMPLES.spanish)) && flat(pb).includes(flat(SAMPLES.math)) && !pb.includes(SAMPLES.traditional))
  assert.match(pa, /Summary and Detailed Record/)
})

test('a real PDF reader extracts the same text (poppler, when installed)', (t) => {
  if (!['/usr/bin/pdftotext', '/usr/local/bin/pdftotext'].some(existsSync)) return t.skip('pdftotext not installed')
  const dir = mkdtempSync(path.join(tmpdir(), 'd404pdf-')), file = path.join(dir, 'r.pdf')
  writeFileSync(file, writePdf(reportBlocks(report('Robin Fictionale', Object.values(SAMPLES).join('\n')), 'detailed'), { title: 'T' }))
  const out = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })
  for (const k of ['traditional', 'simplified', 'spanish', 'accents'] as const) assert.ok(flat(out).includes(flat(SAMPLES[k])), `pdftotext lost ${k}`)
  assert.ok(out.includes('√2 ≈ 1.414'))
})
