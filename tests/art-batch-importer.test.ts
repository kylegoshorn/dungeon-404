// The importer for collectibles, portraits and auras (scripts/premium/integrate-collectibles.py): a step is in the game completely, or not at all.
// Every test works in its own throwaway git project with the approved pictures. The project itself is only read.
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

type Row = { group: string; path: string; before: string | null; after: string; bytes: number }
type Json = Record<string, any>
const ROOT = path.resolve(import.meta.dirname, '..'), TOOL = 'scripts/premium/integrate-collectibles.py', CRAWL = 'public/art/crawl', LIST = 'src/lib/art/thumbs.ts', P = 'art-production/'
const FROG = 'race-frogfolk-girl', LIZARD = 'race-lizardfolk-girl', LAST_A = 'item-wizard-hat-of-questionable-origin'
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex'), json = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Json
const REAL = json(path.join(ROOT, P, 'integration-plan.json')).files as Row[], rowsOf = (g: string) => REAL.filter(r => r.group === g)
const stock = json(path.join(ROOT, P, 'inventory.json')).rows as { id: string; state: string; files: { file: string; sha256: string }[] }[], UNFINISHED = stock.filter(r => r.state === 'unfinished').map(r => r.id)
const top = realpathSync(mkdtempSync(path.join(tmpdir(), 'art-batch-'))), base = path.join(top, 'base'); after(() => rmSync(top, { recursive: true, force: true }))

/** Loads the importer as `m`; `root` is the copy. For the tests that have to disturb it from the inside. */
const LOAD = `import importlib.util, os, signal, sys, time
root = sys.argv[1]; s = importlib.util.spec_from_file_location('m', root + '/${TOOL}'); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
def go(*a): sys.argv = ['importer', *a]; m.main()
`
const run = (args: string[], cwd: string) => new Promise<{ code: number | null; signal: string | null; out: string }>(done => { execFile('python3', args, { cwd, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, maxBuffer: 1 << 24 }, (e, a, b) => done({ code: e ? (typeof e.code === 'number' ? e.code : null) : 0, signal: e?.signal ?? null, out: a + b })) })
const git = (dir: string, ...a: string[]) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
/** The small copies have to be the approved ones byte for byte. Another version of Pillow writes other bytes, and then the importer rightly refuses to install. */
const skip = (() => {
  try { execFileSync('python3', ['-c', 'import PIL'], { stdio: 'ignore' }) } catch { return 'Python with Pillow is not installed here' }
  const f = path.join(top, 'try.webp'); execFileSync('python3', ['-c', LOAD + `m.small_copy(root + '/${P}proposals/${FROG}.webp', sys.argv[2])`, ROOT, f], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } })
  return sha(readFileSync(f)) === REAL.find(r => r.path === `${CRAWL}/t/${FROG}.webp`)!.after ? false : 'This version of Pillow does not write the approved small copies'
})()

/** The files of the plan as they were before the steps, also when a step is in the game already; and a few pictures that no step may touch. */
function build() {
  const plan = json(path.join(ROOT, P, 'integration-plan.json')); mkdirSync(path.join(base, CRAWL, 't'), { recursive: true }); mkdirSync(path.join(base, path.dirname(LIST)), { recursive: true }); mkdirSync(path.join(base, 'scripts/premium'), { recursive: true }); mkdirSync(path.join(base, P))
  for (const f of ['audit.json', 'decisions.json', 'inventory.json']) cpSync(path.join(ROOT, P, f), path.join(base, P, f)); cpSync(path.join(ROOT, P, 'proposals'), path.join(base, P, 'proposals'), { recursive: true }); cpSync(path.join(ROOT, TOOL), path.join(base, TOOL))
  const fresh = plan.files.filter((r: Row) => 'AC'.includes(r.group) && r.path.includes('/t/') && r.before === null).map((r: Row) => path.basename(r.path, '.webp')) as string[]
  for (const r of plan.files as Row[]) {
    if (!'AC'.includes(r.group) || r.before === null) continue
    let data = readFileSync(path.join(ROOT, r.path)); if (r.path === LIST && sha(data) !== r.before) data = Buffer.from(data.toString().split('\n').filter(l => !fresh.some(i => l === `  '${i}',`)).join('\n'))
    if (sha(data) !== r.before) { data = Buffer.from('the picture before ' + r.path); r.before = sha(data) }   // the step is in the game already: any other original does
    writeFileSync(path.join(base, r.path), data)
  }
  for (const i of [...UNFINISHED, 'season-first-gear', 'season-rackmount-helm']) for (const f of [`${CRAWL}/${i}.webp`, `${CRAWL}/t/${i}.webp`]) if (existsSync(path.join(ROOT, f))) cpSync(path.join(ROOT, f), path.join(base, f))
  writeFileSync(path.join(base, P, 'integration-plan.json'), JSON.stringify(plan, null, 1)); git(base, 'init', '-q', '-b', 'rehearsal'); for (const [k, v] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['gc.auto', '0']]) git(base, 'config', k, v); git(base, 'add', '-A'); git(base, 'commit', '-qm', 'copy')
}
if (!skip) build()
let n = 0
/** A copy of its own. What `spoil` does is committed, so that the reason for a refusal is the damage and not an unsaved change. */
function copy(spoil?: (dir: string) => void) { const dir = path.join(top, 'c' + ++n); cpSync(base, dir, { recursive: true }); if (spoil) { spoil(dir); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'spoiled', '--allow-empty') } return dir }
/** Every file with its checksum and rights, every folder and link; without the inside of .git. */
const all = (dir: string) => Object.fromEntries(readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => !/^\.git(\/|$)/.test(f)).sort().map(f => { const s = lstatSync(path.join(dir, f)); return [f, s.isFile() ? sha(readFileSync(path.join(dir, f))) + ' ' + (s.mode & 0o777).toString(8) : s.isDirectory() ? 'folder' : 'link'] }))
const edit = (dir: string, file: string, how: (d: Json) => void) => { const f = path.join(dir, P, file), d = json(f); how(d); writeFileSync(f, JSON.stringify(d, null, 1)) }
const plan = (dir: string, how: (files: Row[]) => Row[] | void) => edit(dir, 'integration-plan.json', d => { d.files = how(d.files) ?? d.files })
const proposal = (dir: string, i: string) => path.join(dir, P, 'proposals', i + '.webp'), row = (files: Row[], end: string) => files.find(r => r.path.endsWith(`/${end}.webp`) && !r.path.includes('/t/'))!
/** Refused with this reason, as a dry run and with --write, and not one byte is different afterwards. */
async function refused(why: string, group: 'A' | 'C', word: RegExp, spoil: (dir: string) => void) {
  const dir = copy(spoil), before = all(dir)
  try { for (const args of [[group], [group, '--write']]) { const r = await run([TOOL, ...args], dir); assert.notEqual(r.code, 0, why); assert.match(r.out, word, why); assert.doesNotMatch(r.out, /Traceback/, why); assert.deepEqual(all(dir), before, why + ': nothing may change') } } finally { rmSync(dir, { recursive: true }) }
}
/** The approved files of these steps are in the game, exactly, and everything else is as before. */
function complete(dir: string, before: Json, groups: string) {
  const want = { ...before }, files = json(path.join(dir, P, 'integration-plan.json')).files as Row[]; for (const r of files) if (groups.includes(r.group)) want[r.path] = r.after + ' ' + (before[r.path]?.split(' ')[1] ?? '644'); assert.deepEqual(all(dir), want)
}

describe('batch importer for collectibles, portraits and auras', { concurrency: 4, skip }, () => {
test('the whole step is installed with exactly the approved checksums, in both orders, and doing it again changes nothing', async () => {
  assert.deepEqual([rowsOf('C').length, rowsOf('A').length], [9, 75])
  for (const order of ['CA', 'AC']) {
    const dir = copy(), before = all(dir)
    for (const [k, g] of [...order].entries()) {
      const r = await run([TOOL, g, '--write'], dir); assert.equal(r.code, 0, r.out); assert.match(r.out, g === 'C' ? /7 pictures, 0 new small copies\.\n$/ : /38 pictures, 19 new small copies\.\n$/); complete(dir, before, order.slice(0, k + 1))
      for (const args of [[g, '--write'], [g]]) { const again = await run([TOOL, ...args], dir); assert.equal(again.code, 0, again.out); assert.match(again.out, /in the game already, every file is right\. Nothing was changed/); complete(dir, before, order.slice(0, k + 1)) }
      git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'step ' + g)
    }
    // What is in the game is what the inventory calls approved, and the list of small copies names every small copy.
    for (const r of stock) if (r.state === 'approved' && /^(item|comp|frame|race|aura)-[a-z0-9-]+$/.test(r.id) && !r.id.includes('__')) assert.equal(sha(readFileSync(path.join(dir, CRAWL, r.id + '.webp'))), r.files[0].sha256, r.id)
    const ids = [...readFileSync(path.join(dir, LIST), 'utf8').matchAll(/^ {2}'(.+)',$/gm)].map(m => m[1]); assert.equal(new Set(ids).size, ids.length); for (const r of rowsOf('A')) if (r.path.includes('/t/')) assert.ok(ids.includes(path.basename(r.path, '.webp')))
    assert.equal(UNFINISHED.length, 22); for (const i of UNFINISHED) assert.equal(all(dir)[`${CRAWL}/${i}.webp`], before[`${CRAWL}/${i}.webp`], i + ' is not finished and stays as it is')
  }
})
test('without --write nothing is written, not even a new time on a file', async () => {
  const dir = copy(), times = () => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => !/^\.git(\/|$)/.test(f)).map(f => [f, lstatSync(path.join(dir, f)).mtimeMs, lstatSync(path.join(dir, f)).ino]), before = [all(dir), times()]
  for (const g of ['A', 'C']) { const r = await run([TOOL, g], dir); assert.equal(r.code, 0, r.out); assert.match(r.out, /Nothing was changed \(no --write\)/) } assert.deepEqual([all(dir), times()], before)
})
test('a missing, damaged or incomplete plan is refused', async () => {
  const f = (d: string) => path.join(d, P, 'integration-plan.json')
  await Promise.all([
    refused('missing, step C', 'C', /integration-plan\.json is missing/, d => rmSync(f(d))), refused('missing, step A', 'A', /integration-plan\.json is missing/, d => rmSync(f(d))),
    refused('empty', 'C', /damaged/, d => writeFileSync(f(d), '')), refused('cut off', 'A', /damaged/, d => writeFileSync(f(d), readFileSync(f(d), 'utf8').slice(0, 9000))), refused('a list', 'C', /damaged/, d => writeFileSync(f(d), '[]')),
    refused('the same name twice', 'C', /stands in it twice/, d => writeFileSync(f(d), readFileSync(f(d), 'utf8').replace('"files":', '"files": [], "files":'))),
    refused('no files', 'C', /damaged or incomplete/, d => plan(d, () => [])), refused('a whole step is gone', 'C', /a whole step are missing/, d => plan(d, r => r.filter(x => x.group !== 'E'))),
    refused('a picture is gone', 'C', new RegExp(`${LIZARD} is approved, but`), d => plan(d, r => r.filter(x => x !== row(r, LIZARD)))), refused('a small copy is gone', 'C', new RegExp(`t/${FROG}\\.webp is missing in it`), d => plan(d, r => r.filter(x => x.path !== `${CRAWL}/t/${FROG}.webp`))),
    refused('the list of small copies is gone', 'A', /thumbs\.ts is missing in it/, d => plan(d, r => r.filter(x => x.path !== LIST))), refused('no checksum', 'C', /only partly described/, d => plan(d, r => { delete (row(r, FROG) as Partial<Row>).after })),
    refused('a short checksum', 'C', /checksums or the size/, d => plan(d, r => { row(r, FROG).after = 'abc' })), refused('damage in a step that was not asked for', 'C', /checksums or the size/, d => plan(d, r => { r.find(x => x.group === 'B')!.after = 'abc' })),
  ])
})
test('without a complete yes from Kyle, or when the records disagree, nothing is installed', async () => {
  const said = (d: string, how: (x: Json) => void) => edit(d, 'decisions.json', how)
  await Promise.all([
    refused('no decisions', 'C', /decisions\.json is missing/, d => rmSync(path.join(d, P, 'decisions.json'))), refused('no inventory', 'C', /inventory\.json is missing/, d => rmSync(path.join(d, P, 'inventory.json'))), refused('no audit', 'A', /audit\.json is missing/, d => rmSync(path.join(d, P, 'audit.json'))),
    refused('one yes is gone', 'C', new RegExp(`${LIZARD}: there is no complete record`), d => said(d, x => { delete x[LIZARD] })), refused('a no', 'A', new RegExp(`${LAST_A}: there is no complete record`), d => said(d, x => { x[LAST_A].choice = 'no' })),
    refused('somebody else said yes', 'C', /no complete record/, d => said(d, x => { x[FROG].by = 'Somebody' })), refused('not in the inventory', 'C', /not listed as approved/, d => edit(d, 'inventory.json', x => { x.rows.find((r: Json) => r.id === FROG).state = 'pending' })),
    refused('gone from every record, but still in the plan', 'C', /does not fit the approved pictures/, d => { said(d, x => { delete x[FROG] }); edit(d, 'inventory.json', x => { x.rows = x.rows.filter((r: Json) => r.id !== FROG) }) }),
  ])
})
test('changed or exchanged paintings are refused, also when the plan is changed with them', async () => {
  const swap = (d: string) => cpSync(proposal(d, FROG), proposal(d, LIZARD))
  await Promise.all([
    refused('the frogfolk girl as the lizardfolk girl', 'C', new RegExp(`${LIZARD}\\.webp is not the picture that was approved\\. It is the picture of ${FROG}`), swap),
    refused('the same without a plan', 'C', /integration-plan\.json is missing/, d => { swap(d); rmSync(path.join(d, P, 'integration-plan.json')) }),
    refused('the same with a changed plan', 'C', /name different approved pictures/, d => { swap(d); plan(d, r => { row(r, LIZARD).after = row(r, FROG).after; row(r, LIZARD).bytes = row(r, FROG).bytes }) }),
    refused('the same with a changed plan and inventory', 'C', /gives two pictures the same painting/, d => { swap(d); plan(d, r => { row(r, LIZARD).after = row(r, FROG).after; row(r, LIZARD).bytes = row(r, FROG).bytes }); edit(d, 'inventory.json', x => { const q = (i: string) => x.rows.find((r: Json) => r.id === i).files[0]; q(LIZARD).sha256 = q(FROG).sha256 }) }),
    refused('one byte more', 'A', new RegExp(`${LAST_A}\\.webp is not the picture`), d => writeFileSync(proposal(d, LAST_A), Buffer.concat([readFileSync(proposal(d, LAST_A)), Buffer.from('x')]))),
    refused('not there', 'A', /proposals\/comp-tiny-ufo\.webp is missing/, d => rmSync(proposal(d, 'comp-tiny-ufo'))), refused('a link', 'C', /is a link/, d => { renameSync(proposal(d, LIZARD), path.join(d, 'elsewhere.webp')); symlinkSync('../../elsewhere.webp', proposal(d, LIZARD)) }),
  ])
})
test('a wrong format, size, weight or background is refused, even if every checksum was changed to fit', async () => {
  /** Puts another picture in place and writes its checksum into the plan and the inventory. */
  const force = (d: string, code: string) => {
    execFileSync('python3', ['-c', `import sys, os\nfrom PIL import Image\nf=sys.argv[1]; i=Image.open(f).convert('RGBA')\n${code}`, proposal(d, LIZARD)]); const b = readFileSync(proposal(d, LIZARD))
    plan(d, r => { Object.assign(row(r, LIZARD), { after: sha(b), bytes: b.length }) }); edit(d, 'inventory.json', x => { x.rows.find((r: Json) => r.id === LIZARD).files[0].sha256 = sha(b) })
  }
  await Promise.all([
    refused('PNG with another name', 'C', /not a normal WebP/, d => force(d, `i.resize((200,200)).save(f,'PNG')`)), refused('too small', 'C', /another size/, d => force(d, `i.resize((400,400)).save(f,'WEBP')`)), refused('no transparency', 'C', /no transparent background/, d => force(d, `i.convert('RGB').save(f,'WEBP',quality=60)`)),
    refused('too heavy', 'C', /larger than 200 KB/, d => force(d, `import random\nn=Image.frombytes('L',i.size,random.Random(1).randbytes(i.width*i.height)); b=i.split(); Image.merge('RGBA',(n,b[1],n,b[3])).save(f,'WEBP',lossless=True)`)), refused('not a picture', 'C', /cannot be opened/, d => force(d, `open(f,'w').write('text')`)),
  ])
})
test('a file in the game that nobody reviewed is never replaced, also when only a later one is wrong', async () => {
  await Promise.all([
    refused('another portrait in the game', 'C', new RegExp(`${LIZARD}\\.webp in the game is not the file that was reviewed`), d => writeFileSync(path.join(d, CRAWL, LIZARD + '.webp'), 'something else')), refused('another small copy', 'C', /in the game is not the file/, d => writeFileSync(path.join(d, CRAWL, 't', LIZARD + '.webp'), 'something else')),
    refused('no picture in the game', 'A', /in the game is not the file/, d => rmSync(path.join(d, CRAWL, LAST_A + '.webp'))), refused('another list', 'A', /thumbs\.ts in the game is not the file/, d => writeFileSync(path.join(d, LIST), 'broken\n')),
    refused('half of a step, without a journal, as the older importer could leave it', 'C', /only partly in the game \(1 of 9 files\)/, d => cpSync(proposal(d, FROG), path.join(d, CRAWL, FROG + '.webp'))),
    refused('a new small copy is in the way', 'A', /in the game is not the file/, d => writeFileSync(path.join(d, rowsOf('A').find(r => r.before === null)!.path), 'in the way')),
  ])
})
test('double or wrong names, foreign paths and links are refused', async () => {
  const add = (d: string, x: Partial<Row>) => plan(d, r => [...r, { ...row(r, FROG), ...x }])
  await Promise.all([
    refused('one path twice', 'C', /stands in it twice/, d => add(d, {})), refused('one picture twice in the audit', 'C', /stands in .*audit\.json twice/, d => edit(d, 'audit.json', x => { x.portraits.push(x.portraits.find((r: Json) => r.id === FROG)) })), refused('and in the inventory', 'C', /stands in .*inventory\.json twice/, d => edit(d, 'inventory.json', x => { x.rows.push(x.rows.find((r: Json) => r.id === FROG)) })),
    ...['public/art/crawl/../../../package.json', '../outside.webp', '/etc/passwd', 'public/art/crawl/race-x/../../y.webp', 'src/lib/content/items.ts', 'public/art/crawl/item-chef-hat-of-flavor-text.webp', 'public/art/crawl/race-frogfolk-girl.webp\n', 'public/art/crawl/season-first-gear.webp', LIST].map(p => refused('path ' + JSON.stringify(p), 'C', /does not belong to step 'C'/, d => add(d, { path: p }))),
    refused('a picture that nobody approved', 'C', /race-robot-boy\.webp is not approved/, d => add(d, { path: `${CRAWL}/race-robot-boy.webp` })), refused('an unfinished collectible', 'A', /item-chef-hat-of-flavor-text\.webp is not approved/, d => add(d, { group: 'A', path: `${CRAWL}/item-chef-hat-of-flavor-text.webp` })),
    refused('a proposal that points elsewhere', 'C', /has a wrong name/, d => edit(d, 'audit.json', x => { x.portraits.find((r: Json) => r.id === FROG).proposal.file = '../../secret.webp' })), refused('a proposal for another picture', 'C', /has a wrong name/, d => edit(d, 'audit.json', x => { x.portraits.find((r: Json) => r.id === LIZARD).proposal.file = FROG + '.webp' })),
    refused('the picture in the game is a link', 'C', /is a link/, d => { const f = path.join(d, CRAWL, LIZARD + '.webp'); renameSync(f, path.join(d, 'moved.webp')); symlinkSync('../../../moved.webp', f) }),
    refused('the folder of small copies is a link', 'C', /crawl\/t is a link/, d => { renameSync(path.join(d, CRAWL, 't'), path.join(d, 'small')); symlinkSync('../../../small', path.join(d, CRAWL, 't')) }), refused('the picture folder is a link', 'C', /art is a link/, d => { renameSync(path.join(d, 'public/art'), path.join(d, 'art')); symlinkSync('../art', path.join(d, 'public/art')) }),
  ])
})
test('seasons, wide backgrounds and fitted equipment cannot come in this way', async () => {
  const dir = copy(), before = all(dir); for (const g of ['B', 'D', 'E', 'season-first-gear', '../A']) { const r = await run([TOOL, g, '--write'], dir); assert.notEqual(r.code, 0); assert.match(r.out, /invalid choice/) } assert.deepEqual(all(dir), before)
  await Promise.all([
    refused('a season in step A of the plan', 'A', /does not belong to step 'A'/, d => plan(d, r => { r.find(x => x.group === 'E')!.group = 'A' })), refused('a background in step A', 'A', /does not belong to step 'A'/, d => plan(d, r => { r.find(x => x.group === 'D')!.group = 'A' })),
    refused('a season as a proposal', 'A', /has a wrong name/, d => edit(d, 'audit.json', x => { x.items.push({ id: 'season-first-gear', proposal: { kind: 'repaint', file: 'season-first-gear.webp', size: 768 } }) })),
  ])
})
test('main, unsaved changes and folders without git are refused as before', async () => {
  const no = async (dir: string, word: RegExp) => { const before = all(dir), r = await run([TOOL, 'C', '--write'], dir); assert.notEqual(r.code, 0); assert.match(r.out, word); assert.deepEqual(all(dir), before) }
  for (const b of ['main', 'master']) { const d = copy(); git(d, 'checkout', '-qb', b); await no(d, /Not on the main branch/) }
  for (const f of [`${CRAWL}/new.webp`, LIST, P + 'note.json']) { const d = copy(); if (f === LIST) { writeFileSync(path.join(d, LIST), readFileSync(path.join(d, LIST), 'utf8') + '\n') } else writeFileSync(path.join(d, f), 'x'); await no(d, /other unsaved changes/) }
  const d = copy(); rmSync(path.join(d, '.git'), { recursive: true }); await no(d, /not a git project of its own/)
})
test('a small copy that fails or comes out different stops everything before the first file', async () => {
  for (const [why, code, word] of [['fails at the last one', `real = m.small_copy; n = [18]
def f(a, b):
    n[0] -= 1
    if n[0] < 0: raise OSError('no space left on device')
    real(a, b)
m.small_copy = f`, /could not be made \(no space left/], ['is missing', 'm.small_copy = lambda a, b: None', /was not made|folder of .* is missing/], ['has other bytes', `real = m.small_copy
def f(a, b): real(a, b); m.Image.open(b).convert('RGBA').save(b, quality=60)
m.small_copy = f`, /is not the one in the plan.*Pillow/], ['has a wrong size', `m.small_copy = lambda a, b: (os.makedirs(os.path.dirname(b), exist_ok=True), m.Image.open(a).resize((100, 100)).save(b))`, /wrong size/]] as const) {
    const dir = copy(), before = all(dir), r = await run(['-c', LOAD + code + "\ngo('A', '--write')", dir], dir); assert.notEqual(r.code, 0, why); assert.match(r.out, word, why); assert.doesNotMatch(r.out, /Traceback/, why); assert.deepEqual(all(dir), before, why)
  }
})
test('an error at any moment of the installation takes everything back at once', async () => {
  // Every call that writes, moves or settles something fails once: 1st, 2nd, 3rd ... until a run gets through.
  const dir = copy(), before = all(dir), r = await run(['-c', LOAD + `
import subprocess
def snap(): return {f: (open(os.path.join(d, f), 'rb').read(), os.stat(os.path.join(d, f)).st_mode) for d, _, fs in os.walk(root) if '.git' not in d.split('/') for f in fs}
first, k, tries = snap(), 0, 0; real = (m.save, os.replace, m.settle)
while True:
    left = [k]
    def failing(f):
        def g(*a):
            left[0] -= 1
            if left[0] == -1: raise OSError('the disk is full')
            return f(*a)
        return g
    m.save, os.replace, m.settle = map(failing, real)
    try: m.put(root, 'C'); break
    except m.Refused as x: text = str(x)
    finally: m.save, os.replace, m.settle = real
    if 'completely installed' in text: assert os.path.isdir(root + '/.art-import'), text; print(m.recover(root)); break   # only tidying up failed
    assert 'Everything was put back as it was' in text, (k, text); assert snap() == first, k; assert not os.path.lexists(root + '/.art-import'), k; k += 1
print('failed at', k, 'moments')`, dir], dir)
  assert.equal(r.code, 0, r.out); const k = Number(/failed at (\d+) moments/.exec(r.out)![1]); assert.ok(k >= 50, r.out); complete(dir, before, 'C')
})
test('killed at every single step on the disk, and killed again while recovering: --recover always brings back the originals or the finished step', { timeout: 170_000 }, async () => {
  const dir = copy(), before = all(dir), r = await run(['-c', LOAD + `
KILLS = ['save', 'settle']; rows = [r for r in m.read_plan(root) if r['group'] == 'C']; now = lambda: [m.state(root, r['path']) for r in rows]; old, new = [r['before'] for r in rows], [r['after'] for r in rows]
def child(k, work):
    """Runs work() in its own process and kills it with SIGKILL before its k-th change on the disk. True: it was killed."""
    pid = os.fork()
    if pid == 0:
        left = [k]
        def deadly(f):
            def g(*a, **q):
                if left[0] == 0: os.kill(os.getpid(), signal.SIGKILL)
                left[0] -= 1; return f(*a, **q)
            return g
        for n in KILLS: setattr(m, n, deadly(getattr(m, n)))
        for n in ('replace', 'remove', 'mkdir', 'unlink', 'rmdir'): setattr(os, n, deadly(getattr(os, n)))
        try: work()
        except BaseException as x: print('unexpected', repr(x), x, flush=True); os._exit(3)
        os._exit(0)
    s = os.waitpid(pid, 0)[1]; assert os.WIFSIGNALED(s) or os.WEXITSTATUS(s) == 0, (k, s); return os.WIFSIGNALED(s)
real_log = m.preflight(root, 'C'); made = {}
import tempfile
with tempfile.TemporaryDirectory() as t: made = m.prepare(root, *real_log[:3], real_log[3], os.path.realpath(t))
put = lambda: m.install(root, 'C', {r['path']: r for r in rows}, made, m.commit(root)); half = back = done = again = k = 0
while child(k, put):
    s = now(); mixed = s not in (old, new); half += mixed
    if os.path.lexists(root + '/.art-import'):
        try: m.put(root, 'C'); raise AssertionError('a second start has to be refused')
        except m.Refused as x: assert '--recover first' in str(x), x
        if mixed and half in (1, 5, 8):   # the recovery is killed as well, at each of its steps
            j = 0
            while child(j, lambda: m.recover(root)): j += 1; again += 1; assert all(a in (b, c) for a, b, c in zip(now(), old, new))
        print(k, m.recover(root)) if k % 10 == 0 else m.recover(root)
    s = now(); assert s in (old, new), k; assert not os.path.lexists(root + '/.art-import'), k
    if s == new:   # finished before it was killed: start again from the originals
        done += 1; import subprocess; subprocess.run(['git', '-C', root, 'checkout', '-q', '--', 'public'], check=True); assert now() == old
    else: back += 1
    k += 1
print(f'killed at {k} moments: {half} half installed, {back} taken back, {done} finished; recovery killed {again} times')`, dir], dir)
  assert.equal(r.code, 0, r.out); const [, k, half, back, done, again] = /killed at (\d+) moments: (\d+) half installed, (\d+) taken back, (\d+) finished; recovery killed (\d+) times/.exec(r.out)!.map(Number); assert.ok(k >= 80 && half >= 8 && back + done === k && done > 0 && again > 20, r.out); complete(dir, before, 'C')
})
test('step A, killed in the middle: a new start is refused, --recover puts all 75 files back, then it can be installed', async () => {
  const dir = copy(), before = all(dir), r = await run(['-c', LOAD + `real = os.replace; n = [40]
def f(a, b):
    if '/public/' in b or b.endswith('thumbs.ts'):
        if n[0] == 0: os.kill(os.getpid(), signal.SIGKILL)
        n[0] -= 1
    real(a, b)
os.replace = f; go('A', '--write')`, dir], dir); assert.equal(r.signal, 'SIGKILL')
  const half = all(dir); assert.equal(Object.keys({ ...before, ...half }).filter(f => !f.startsWith('.art-import') && before[f] !== half[f]).length, 40)
  for (const args of [['A', '--write'], ['A'], ['C', '--write']]) { const x = await run([TOOL, ...args], dir); assert.notEqual(x.code, 0); assert.match(x.out, /interrupted.*--recover first/); assert.deepEqual(all(dir), half) }
  assert.equal(git(dir, 'status', '--porcelain', '--', '.art-import'), '', 'the saved originals cannot be committed by accident')
  const back = await run([TOOL, '--recover'], dir); assert.equal(back.code, 0, back.out); assert.match(back.out, /40 files were put back, and all 75 files are as they were/); assert.deepEqual(all(dir), before)
  assert.match((await run([TOOL, '--recover'], dir)).out, /nothing to recover/); assert.equal((await run([TOOL, 'A', '--write'], dir)).code, 0); complete(dir, before, 'A')
})
/** Stops a step with SIGKILL after `files` files, or when it writes the mark "finished" (files = 'mark'), or while it tidies up after that ('tidy'). */
async function killed(group: 'A' | 'C', files: number | 'mark' | 'tidy', dir = copy()) {
  const r = await run(['-c', LOAD + `n = [${typeof files === 'number' ? files : 999}]; marks = [0]; how = ${JSON.stringify(files)}; real, gone = os.replace, os.remove
def die(): os.kill(os.getpid(), signal.SIGKILL)
def f(a, b):
    if '/public/' in b or b.endswith('thumbs.ts'):
        if n[0] == 0: die()
        n[0] -= 1
    if b.endswith('/journal.json'):
        marks[0] += 1
        if how == 'mark' and marks[0] == 2: die()
    real(a, b)
def g(p, *a, **k):
    if how == 'tidy' and str(p).endswith('/journal.json'): die()
    return gone(p, *a, **k)
os.replace, os.remove = f, g; go('${group}', '--write')`, dir], dir); assert.equal(r.signal, 'SIGKILL', r.out); return dir
}
const JOURNAL = '.art-import/journal.json', journal = (how: (j: Json, d: string) => void) => (d: string) => { const f = path.join(d, JOURNAL), j = json(f); how(j, d); writeFileSync(f, JSON.stringify(j, null, 1)) }
const old = (d: string, i: number | string) => path.join(d, '.art-import/old', String(i)), OTHER = `${CRAWL}/item-chef-hat-of-flavor-text.webp`   // a real picture of the game that is in no step
/** --recover refuses with this reason, twice, and a new start as well. Not one byte of the game or of the journal folder changes. With the undamaged folder everything comes back. */
async function kept(why: string, from: string, first: Json, word: RegExp, spoil: (d: string) => void, end = first) {
  const d = path.join(top, 'c' + ++n); cpSync(from, d, { recursive: true }); spoil(d); const s = all(d)
  for (const args of [['--recover'], ['--recover'], ['C', '--write'], ['A', '--write']]) { const x = await run([TOOL, ...args], d); assert.notEqual(x.code, 0, why); assert.match(x.out, args[0] === '--recover' ? word : /interrupted.*--recover first|Not on the main branch/, why); assert.doesNotMatch(x.out, /Traceback/, why); assert.deepEqual(all(d), s, why + ': nothing may change') }
  rmSync(d, { recursive: true }); cpSync(from, d, { recursive: true }); const x = await run([TOOL, '--recover'], d); assert.equal(x.code, 0, why + x.out); assert.deepEqual(all(d), end, why); rmSync(d, { recursive: true })
}
for (const g of ['C', 'A'] as const) {
  const size = g === 'C' ? 9 : 75, some = g === 'C' ? 4 : 40, last = size - 1, group = async (cases: Promise<void>[]) => { await Promise.all(cases) }
  test(`step ${g}: a journal with missing, added, double, exchanged or reordered entries is refused, and everything stays for a later recovery`, async () => {
    const clean = copy(), first = all(clean), half = await killed(g, some), whole = await killed(g, 'mark'); assert.equal(json(path.join(half, JOURNAL)).files.length, size)
    const no = (why: string, word: RegExp, how: (j: Json, d: string) => void, from = half) => kept(`${g}: ${why}`, from, first, word, journal(how)), fits = (i: number) => new RegExp(`entry ${i + 1} of the journal is not the one`)
    await group([[0, 'first'], [size >> 1, 'middle'], [last, 'last']].map(([i, w]) => no(`${w} entry removed`, /journal is not complete/, j => { j.files.splice(i as number, 1) }, whole)))   // every file is replaced: the old version put back the others and forgot this one
    await group([[0, 'first'], [size >> 1, 'middle'], [last, 'last']].map(([i, w]) => no(`${w} entry removed, count corrected`, /journal is not complete/, j => { j.files.splice(i as number, 1); j.count-- }, half)))
    const outside = (d: string, i: number) => { writeFileSync(old(d, i), 'another picture'); return { path: OTHER, before: sha('another picture'), after: sha(readFileSync(path.join(d, OTHER))), mode: 0o644 } }
    await group([
      no('a picture outside the plan added', /journal is not complete/, (j, d) => { j.files.push(outside(d, size)) }), no('the same, count corrected', /journal is not complete/, (j, d) => { j.files.push(outside(d, size)); j.count++ }),
      no('a picture outside the plan in place of the last one', fits(last), (j, d) => { j.files[last] = outside(d, last) }), no('one entry twice', /journal is not complete/, j => { j.files.push(j.files[0]) }), no('one entry in place of another', fits(1), j => { j.files[1] = j.files[0] }),
      no('another target', fits(0), j => { j.files[0].path = OTHER }), no('a target outside the project', fits(0), j => { j.files[0].path = '../../outside' }), no('a target of the program', fits(0), j => { j.files[0].path = 'src/lib/content/items.ts' }),
    ])
    await group([
      no('another original, with a fitting checksum', fits(0), (j, d) => { writeFileSync(old(d, 0), 'x'); j.files[0].before = sha('x') }), no('another replacement checksum', fits(0), j => { j.files[0].after = sha('x') }), no('original and replacement exchanged', fits(0), j => { const r = j.files[0]; [r.before, r.after] = [r.after, r.before] }),
      no('called a new picture, so that it would be deleted', fits(0), j => { j.files[0].before = null }), no('two entries in another order', fits(0), j => { j.files.unshift(j.files.splice(1, 1)[0]) }),
      no('another order, originals renamed to fit', fits(0), (j, d) => { j.files.unshift(j.files.splice(1, 1)[0]); renameSync(old(d, 0), old(d, 'x')); renameSync(old(d, 1), old(d, 0)); renameSync(old(d, 'x'), old(d, 1)) }),
      no('other rights', /rights of .* are different/, j => { j.files[0].mode = 0o600 }), no('impossible rights', fits(0), j => { j.files[0].mode = 0o4755 }), no('one more word in an entry', fits(0), j => { j.files[0].note = 'x' }),
    ])
  })
  test(`step ${g}: a journal of another commit, step or plan, and damaged saved originals are refused`, async () => {
    const clean = copy(), first = all(clean), half = await killed(g, some), other = g === 'C' ? 'A' : 'C'
    const no = (why: string, word: RegExp, how: (j: Json, d: string) => void) => kept(`${g}: ${why}`, half, first, word, journal(how)), raw = (why: string, word: RegExp, how: (d: string) => void) => kept(`${g}: ${why}`, half, first, word, how)
    await group([
      no('another commit', /at another commit/, j => { j.head = '0'.repeat(40) }), no('no commit', /at another commit/, j => { delete j.head }), no('the other step', /journal is not complete/, j => { j.group = other }), no('an unknown step', /journal is damaged/, j => { j.group = 'E' }),
      no('another plan', /belongs to another plan/, j => { j.plan = sha('x') }), no('no plan', /belongs to another plan/, j => { delete j.plan }), no('one more word', /entries that do not belong there/, j => { j.note = 'x' }), no('an older version', /journal is damaged, or another version/, j => { delete j.version }),
      raw('the plan was changed too', /is not the one of the saved commit/, d => { plan(d, r => { r.find(x => x.group === g)!.before = sha('x') }) }), raw('the plan is gone', /is not the one of the saved commit/, d => rmSync(path.join(d, P, 'integration-plan.json'))),
      raw('a later commit', /at another commit/, d => { git(d, 'commit', '-qm', 'later', '--allow-empty') }), raw('on main', /Not on the main branch/, d => { git(d, 'checkout', '-qb', 'main') }),
    ])
    await group([
      // The journal of the whole other step, right in every entry. Its originals are not here, and a half step stays a half step.
      raw('a complete journal of the other step', /belongs to another step and is not as in the saved commit/, d => { const j = json(path.join(d, JOURNAL)), rows = json(path.join(d, P, 'integration-plan.json')).files.filter((r: Row) => r.group === other).sort((a: Row, b: Row) => a.path < b.path ? -1 : 1); writeFileSync(path.join(d, JOURNAL), JSON.stringify({ ...j, group: other, count: rows.length, files: rows.map((r: Row) => ({ path: r.path, before: r.before, after: r.after, mode: 0o644 })) })) }),
      raw('the same with its originals', /belongs to another step and is not as in the saved commit/, d => { const j = json(path.join(d, JOURNAL)), rows = json(path.join(d, P, 'integration-plan.json')).files.filter((r: Row) => r.group === other).sort((a: Row, b: Row) => a.path < b.path ? -1 : 1); rmSync(path.join(d, '.art-import/old'), { recursive: true }); mkdirSync(path.join(d, '.art-import/old')); rows.forEach((r: Row, i: number) => { if (r.before) cpSync(path.join(d, r.path), old(d, i)) }); writeFileSync(path.join(d, JOURNAL), JSON.stringify({ ...j, group: other, count: rows.length, files: rows.map((r: Row) => ({ path: r.path, before: r.before, after: r.after, mode: 0o644 })) })) }),
      raw('a saved original damaged', /missing or damaged/, d => writeFileSync(old(d, 0), 'x')), raw('a saved original missing', /saved originals are not complete/, d => rmSync(old(d, 0))), raw('one that is not needed any more damaged', /missing or damaged/, d => writeFileSync(old(d, readdirSync(old(d, '.')).map(Number).sort((a, b) => b - a)[0]), 'x')),
      raw('one too many', /saved originals are not complete/, d => writeFileSync(old(d, 200), 'x')), raw('a link in its place', /is a link/, d => { renameSync(old(d, 0), path.join(d, 'elsewhere')); symlinkSync('../../elsewhere', old(d, 0)) }), raw('the folder is a link', /does not contain what belongs there/, d => { renameSync(old(d, '.'), path.join(d, 'elsewhere')); symlinkSync('../elsewhere', path.join(d, '.art-import/old')) }),
    ])
    await group([
      raw('a foreign file in the folder', /does not contain what belongs there/, d => writeFileSync(path.join(d, '.art-import/mine.txt'), 'x')), raw('no journal', /journal is missing, and .* is not as in the saved commit/, d => rmSync(path.join(d, JOURNAL))), raw('half a journal', /damaged/, d => writeFileSync(path.join(d, JOURNAL), readFileSync(path.join(d, JOURNAL), 'utf8').slice(0, 900))),
      raw('a name twice in the journal', /stands in it twice/, d => writeFileSync(path.join(d, JOURNAL), readFileSync(path.join(d, JOURNAL), 'utf8').replace('"files":', '"files": [], "files":'))), raw('a file in the game changed since', /changed by something else/, d => writeFileSync(path.join(d, json(path.join(d, JOURNAL)).files[0].path), 'x')),
    ])
  })
  test(`step ${g}: the mark "finished" is not believed, and tidying up after a finished step is checked just as strictly`, async () => {
    const clean = copy(), first = all(clean), half = await killed(g, some), done = await killed(g, 'tidy'); assert.equal(json(path.join(done, JOURNAL)).state, 'installed'); const ready = Object.fromEntries(Object.entries(all(done)).filter(([f]) => !f.startsWith('.art-import'))); complete(clean, first, ''); assert.notDeepEqual(ready, first)
    const no = (why: string, word: RegExp, how: (d: string) => void) => kept(`${g}: ${why}`, done, first, word, how, ready), mark = (j: Json) => { j.state = 'installed' }
    await group([
      kept(`${g}: a half step marked as finished`, half, first, /says that step . is finished, but .* is not the approved file/, journal(mark)), kept(`${g}: and only the replaced files listed`, half, first, /journal is not complete/, journal((j, d) => { mark(j); j.files = j.files.filter((r: Json) => existsSync(path.join(d, r.path)) && sha(readFileSync(path.join(d, r.path))) === r.after); j.count = j.files.length })),
      kept(`${g}: an unknown mark`, half, first, /journal is damaged/, journal(j => { j.state = 'done' })), no('finished, last entry removed', /journal is not complete/, journal(j => { j.files.pop() })), no('finished, no entries', /journal is not complete/, journal(j => { j.files = []; j.count = 0 })),
      no('finished, another commit', /at another commit/, journal(j => { j.head = '1'.repeat(40) })), no('finished, another plan', /another plan/, journal(j => { j.plan = sha('x') })), no('finished, a saved original damaged', /missing or damaged/, d => writeFileSync(old(d, 0), 'x')),
      no('finished, one picture changed since', /is finished, but .* is not the approved file/, d => writeFileSync(path.join(d, json(path.join(d, JOURNAL)).files[last].path), 'x')), no('finished, no journal, one picture changed', /journal is missing, and .* is not as in the saved commit/, d => { const f = json(path.join(d, JOURNAL)).files[0].path; rmSync(path.join(d, JOURNAL)); writeFileSync(path.join(d, f), 'x') }),
    ])
  })
}
test('a full disk at any moment of the recovery loses nothing, and the next try finishes it', async () => {
  const dir = copy(), before = all(dir); await killed('C', 6, dir); const r = await run(['-c', LOAD + `import shutil
shutil.copytree(root + '/.art-import', root + '/../saved-${n}'); half = {r['path']: m.read(root, r['path']) for r in m.read_plan(root) if r['group'] == 'C'}; first = {r['path']: r['before'] for r in m.read_plan(root) if r['group'] == 'C'}; real = (m.save, os.replace, m.settle); k = 0
while True:
    left = [k]
    def failing(f):
        def g(*a):
            left[0] -= 1
            if left[0] == -1: raise OSError('the disk is full')
            return f(*a)
        return g
    m.save, os.replace, m.settle = map(failing, real)
    try: m.recover(root); done = True
    except m.Refused as x: done = False; assert 'Run --recover again' in str(x), x
    except OSError: done = False; assert not os.path.lexists(root + '/.art-import/journal.json')   # only tidying up failed, after every file was right
    finally: m.save, os.replace, m.settle = real
    if done: break
    m.recover(root); assert {p: m.state(root, p) for p in first} == first, k; assert not os.path.lexists(root + '/.art-import')
    for p, b in half.items(): open(root + '/' + p, 'wb').write(b)
    shutil.copytree(root + '/../saved-${n}', root + '/.art-import'); k += 1
print('failed at', k, 'moments')`, dir], dir); assert.equal(r.code, 0, r.out); assert.ok(Number(/failed at (\d+) moments/.exec(r.out)![1]) >= 20, r.out); assert.deepEqual(all(dir), before)
})
test('step A in the game, step C interrupted: recovery takes back only step C', async () => {
  const dir = copy(); assert.equal((await run([TOOL, 'A', '--write'], dir)).code, 0); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'step A'); const withA = all(dir); await killed('C', 5, dir)
  const x = await run([TOOL, '--recover'], dir); assert.equal(x.code, 0, x.out); assert.match(x.out, /Step C was interrupted\. 5 files were put back, and all 9 files/); assert.deepEqual(all(dir), withA); assert.match((await run([TOOL, '--recover'], dir)).out, /nothing to recover/)
})
test('two at the same time: only one works, the other is refused and disturbs nothing', async () => {
  const dir = copy(), before = all(dir), ready = path.join(top, 'ready-' + n), free = path.join(top, 'free-' + n)
  const first = spawn('python3', ['-c', LOAD + `real = os.replace; n = [3]
def f(a, b):
    if '/public/' in b:
        n[0] -= 1
        if n[0] == 0:
            open(${JSON.stringify(ready)}, 'w').close()
            while not os.path.exists(${JSON.stringify(free)}): time.sleep(.02)
    real(a, b)
os.replace = f; go('C', '--write')`, dir], { cwd: dir, stdio: 'pipe', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }), end = new Promise<number | null>(d => first.on('exit', c => d(c))); let out = ''; first.stderr.on('data', d => { out += d }); first.stdout.on('data', d => { out += d })
  try {
  while (!existsSync(ready)) { assert.equal(first.exitCode, null, out); await new Promise(d => setTimeout(d, 20)) }
  const half = all(dir); for (const args of [['C', '--write'], ['A', '--write'], ['A'], ['--recover']]) { const x = await run([TOOL, ...args], dir); assert.notEqual(x.code, 0); assert.match(x.out, /another run of this program is working/); assert.deepEqual(all(dir), half, 'the running installation is not disturbed') }
  writeFileSync(free, ''); assert.equal(await end, 0, out); complete(dir, before, 'C')
  } finally { first.kill('SIGKILL') }   // it must not wait for ever when something above fails
  // Four started at the same moment, without waiting for each other.
  const d2 = copy(), b2 = all(d2), four = await Promise.all([1, 2, 3, 4].map(() => run([TOOL, 'C', '--write'], d2))); assert.ok(four.some(x => x.code === 0 && !/already/.test(x.out))); assert.equal(four.filter(x => x.code === 0 && !/already/.test(x.out)).length, 1); for (const x of four) assert.ok(x.code === 0 || /another run of this program/.test(x.out), x.out); complete(d2, b2, 'C')
})
test('stopped with Ctrl+C or by the system in the middle: everything is put back before it ends', async () => {
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) { const dir = copy(), before = all(dir), r = await run(['-c', LOAD + `real = os.replace; n = [5]
def f(a, b):
    if '/public/' in b:
        n[0] -= 1
        if n[0] == 0: os.kill(os.getpid(), signal.${s})
    real(a, b)
os.replace = f; go('C', '--write')`, dir], dir); assert.equal(r.code, 1, s + r.out); assert.match(r.out, /Not installed: stopped by SIG.*Everything was put back/); assert.deepEqual(all(dir), before) }
})
})
test('the approved pictures in this project are the ones in the inventory, and the 22 unfinished ones have no proposal', () => {
  const at = (id: string, f: string) => { const a = path.join(ROOT, P, 'staging', id, 'art', f); return existsSync(a) ? a : path.join(ROOT, P, 'proposals', f) }; let files = 0
  for (const r of stock) if (r.state === 'approved') for (const f of r.files) { files++; assert.equal(sha(readFileSync(at(r.id, f.file))), f.sha256, r.id + ' ' + f.file) }
  assert.deepEqual([stock.filter(r => r.state === 'approved').length, files, UNFINISHED.length], [140, 230, 22]); for (const i of UNFINISHED) { assert.ok(!existsSync(path.join(ROOT, P, 'proposals', i + '.webp')), i); assert.ok(!REAL.some(r => r.path.endsWith(`/${i}.webp`)), i) }
})
