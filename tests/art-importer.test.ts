// The painting importer, tested with invented shapes and existing game art. No real painting has been validated by these tests.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { VIKING } from '../src/lib/art/production/queue.ts'
import { webpFacts } from '../tools/art-center/server.ts'

const ROOT = path.resolve(import.meta.dirname, '..'), HELMET = 'race-human-boy__' + VIKING
const python = (() => { try { execFileSync('python3', ['-c', 'import PIL, numpy'], { stdio: 'ignore' }); return true } catch { return false } })()
const HAT_VIKING = '__' + VIKING, PY = 'scripts/premium/equip-import.py', skip = python ? false : 'Python with Pillow and NumPy is not installed here'
const py = (args: string[], env: Record<string, string> = {}) => new Promise<{ code: number; out: string }>(done => { execFile('python3', args, { cwd: ROOT, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...env } }, (e, a, b) => done({ code: e ? Number(e.code) : 0, out: a + b })) })
// Each check starts its own Python, so they run side by side.
describe('artwork importer', { concurrency: 4 }, () => {
for (const who of ['human', 'robot', 'raccoonfolk', 'slime']) test(`importer self-test on ${who}: identity kept, wrong pictures refused`, { skip }, async () => { const r = await py([PY, '--self-test', `race-${who}-boy`]); assert.equal(r.code, 0, r.out); assert.match(r.out, /PASS/) })
test('repaint areas never touch a face, and head and back areas never overlap on a body', { skip }, async () => {
  const r = await py(['-c', `import sys; sys.path.insert(0,'scripts/premium')
from equip_common import *
bad=[]
for p,c in SPEC.items():
    h, b, f, s = repaint(p,'headwear')>0, area(c['back'], 2)>0, area(c['face'])>.5, np.asarray(portrait(p))[...,3]>60
    bad += [(p, k, int(m.sum())) for k, m in (('head on face', h&f), ('back on face', b&f), ('head on back', h&b&s)) if m.any()]
    assert repaint(p,'tool') is None
assert not bad, bad
assert repaint('race-ghost-boy','headwear') is None
print('ok')`]); assert.equal(r.out.trim(), 'ok')
})
test('importer: batch, dry run, rejection, duplicates, human approval and integration', { skip }, async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-import-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const box = path.join(dir, 'in'), work = path.join(dir, 'work'), pub = path.join(dir, 'public'), reg = path.join(dir, 'list.ts'); for (const d of [box, work, pub]) mkdirSync(d)
  const env = { ART_WORK: work, ART_PUBLIC: pub, ART_REGISTRY: reg }
  const empty = 'import type { EquippedArt } from \'./equipped.ts\'\n\nexport const EQUIPPED_LIST: EquippedArt = {}\n'; writeFileSync(reg, empty)
  const made = await py(['-c', `import sys, importlib.util; sys.path.insert(0,'scripts/premium')
s=importlib.util.spec_from_file_location('m','${PY}'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m)
from PIL import Image
d=${JSON.stringify(box)}+'/'; H='__${VIKING}.png'; hat=m.pretend('race-human-boy')
m.on_key(hat).save(d+'race-human-boy'+H); m.on_key(hat).save(d+'race-human-boy__item-wizard-hat-of-questionable-origin.png'); m.on_key(m.portrait('race-robot-boy')).save(d+'race-robot-boy'+H)
hat.save(d+'my-hat.png')
open(d+'race-slime-boy'+H,'w').write('not a picture')
Image.new('RGB',(1536,1024),'#223344').save(d+'bg-blueprint-wide.png')
i=Image.open(m.ART+'/season-first-gear.webp').convert('RGBA').resize((1024,1024)); i.save(d+'season-first-gear.png'); Image.new('RGB',(1024,1024),'white').save(d+'season-icicle-crown.png')`]); assert.equal(made.code, 0, made.out)
  const status = () => existsSync(path.join(work, 'status.json')) ? JSON.parse(readFileSync(path.join(work, 'status.json'), 'utf8')) as Record<string, { status: string }> : {}
  const report = () => new Map((JSON.parse(readFileSync(path.join(work, 'reports/validation.json'), 'utf8')) as { results: { name: string; result: string; problems: string[] }[] }).results.map(r => [r.name, r]))
  const dry = await py([PY, 'check', box], env); assert.equal(dry.code, 1); assert.deepEqual(readdirSync(work), ['reports'], 'a dry run writes a report and nothing else')
  await py([PY, 'import', box], env); const r = report(), ok = [...r].filter(([, x]) => x.result === 'passed').map(([n]) => n).sort()
  assert.deepEqual(ok, [HELMET, 'bg-blueprint-wide', 'season-first-gear'].sort(), JSON.stringify([...r.values()].map(x => [x.name, x.problems])))
  const why = (n: string) => r.get(n)!.problems[0]
  assert.match(why('race-human-boy__item-wizard-hat-of-questionable-origin'), /same file|same painting/, 'one painting under two names'); assert.match(why('race-robot-boy__' + VIKING), /No new equipment/); assert.match(why('my-hat'), /not in the production queue/); assert.match(why('race-slime-boy__' + VIKING), /cannot be opened/); assert.match(why('season-icicle-crown'), /not real transparency/)
  assert.match(readFileSync(path.join(work, 'reports/validation.md'), 'utf8'), /REJECTED: my-hat\.png/); assert.equal(readdirSync(path.join(work, 'rejected')).length, 5); assert.deepEqual(readdirSync(pub), [], 'nothing reaches the game'); assert.equal(status()['race-robot-boy__' + VIKING].status, 'needs-correction')
  // Nothing enters the game without a person.
  const no = async (args: string[], word: RegExp) => { const x = await py([PY, ...args], env); assert.notEqual(x.code, 0, args.join(' ')); assert.match(x.out, word) }
  await no(['integrate', HELMET], /not approved by a person/); await no(['approve', 'race-robot-boy__' + VIKING, '--by', 'QA'], /only a painting that passed/); await no(['approve', '../x', '--by', 'QA'], /only a painting/)
  assert.equal((await py([PY, 'approve', HELMET, '--by', 'QA', '--accept-warnings'], env)).code, 0); assert.equal((await py([PY, 'approve', 'season-first-gear', '--by', 'QA', '--accept-warnings'], env)).code, 0)
  await no(['integrate', 'season-first-gear'], /planned collection/); assert.deepEqual(readdirSync(pub), []); assert.equal(readFileSync(reg, 'utf8'), empty)
  const front = path.join(work, 'staging', HELMET, 'art/equipped/race-human-boy', VIKING + '.webp'), good = readFileSync(front)
  writeFileSync(front, 'changed after approval'); await no(['integrate', HELMET], /missing or changed/); writeFileSync(front, good)
  const done = await py([PY, 'integrate', HELMET], env); assert.equal(done.code, 0, done.out)
  assert.deepEqual(readdirSync(path.join(pub, 'equipped/race-human-boy')).sort(), ['body.webp', VIKING + '.webp', 't'].sort()); assert.match(readFileSync(reg, 'utf8'), /"bare": true/)
  const facts = webpFacts(path.join(pub, 'equipped/race-human-boy', VIKING + '.webp'))!; assert.deepEqual([facts.width, facts.height, facts.transparent], [1024, 1024, true]); assert.ok(facts.kb <= 250)
  await no(['import', path.join(box, HELMET + '.png')], /already in the game/); await no(['reject', HELMET, '--why', 'x'], /already in the game/)
  assert.equal((await py([PY, 'reject', 'bg-blueprint-wide', '--why', 'Too dark'], env)).code, 0); assert.deepEqual((status()['bg-blueprint-wide'] as { problems?: string[] }).problems, ['Too dark'], 'the reason is kept')
})

test('approved artwork is never overwritten: again, with status.json reset, in a batch, or when writing fails', { skip }, async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-guard-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  const box = path.join(dir, 'in'), work = path.join(dir, 'work'), pub = path.join(dir, 'public'), reg = path.join(dir, 'list.ts'), st = path.join(work, 'status.json'), WIZARD = 'race-human-boy__item-wizard-hat-of-questionable-origin'
  for (const d of [box, work, pub]) mkdirSync(d)
  const env = { ART_WORK: work, ART_PUBLIC: pub, ART_REGISTRY: reg }, home = path.join(pub, 'equipped/race-human-boy'), body = path.join(home, 'body.webp'), hat = path.join(home, VIKING + '.webp')
  const empty = 'import type { EquippedArt } from \'./equipped.ts\'\n\nexport const EQUIPPED_LIST: EquippedArt = {}\n'; writeFileSync(reg, empty)
  const list = () => JSON.parse(readFileSync(reg, 'utf8').split('EquippedArt = ')[1]) as Record<string, { bare?: true; items: Record<string, unknown> }>
  /** Every game file, the registry and the status, byte for byte. */
  const all = (): [string, string][] => [...readdirSync(pub, { recursive: true, withFileTypes: true }).map(f => [path.join(f.parentPath, f.name), f.isFile() ? readFileSync(path.join(f.parentPath, f.name), 'base64') : 'folder'] as [string, string]).sort(), ['registry', readFileSync(reg, 'utf8')], ['status', existsSync(st) ? readFileSync(st, 'utf8') : 'none'], ['left over', readdirSync(dir).concat(readdirSync(work)).filter(f => f.endsWith('.new')).join()]]
  const yes = async (args: string[]) => { const x = await py([PY, ...args], env); assert.equal(x.code, 0, args.join(' ') + '\n' + x.out); return x.out }
  const refused = async (args: string[], word: RegExp, why: string) => { const before = all(), x = await py([PY, ...args], env); assert.notEqual(x.code, 0, why); assert.match(x.out, word, why); assert.doesNotMatch(x.out, /Traceback/, why); assert.deepEqual(all(), before, why + ': nothing may change') }

  const made = await py(['-c', `import sys, importlib.util; sys.path.insert(0,'scripts/premium')
s=importlib.util.spec_from_file_location('m','${PY}'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m)
d=${JSON.stringify(box)}+'/'; m.on_key(m.pretend('race-human-boy')).save(d+'${HELMET}.png')
w=m.pretend('race-human-boy',(70,40,150)); r=m.SPEC['race-human-boy']['rim']; x,y=r[0]+m.AT[0],r[1]+m.AT[1]; m.ImageDraw.Draw(w).polygon([(x-60,y-90),(x+60,y-90),(x+10,30)],fill=(230,200,60,255)); m.on_key(w).save(d+'${WIZARD}.png')`]); assert.equal(made.code, 0, made.out)
  await yes(['import', box]); for (const n of [HELMET, WIZARD]) await yes(['approve', n, '--by', 'QA', '--accept-warnings'])
  const approved = readFileSync(st, 'utf8')

  // Writing fails half way (a file is where the folder for small copies belongs): all of it is taken back.
  mkdirSync(home, { recursive: true }); writeFileSync(path.join(home, 't'), 'in the way')
  await refused(['integrate', HELMET, WIZARD], /put back as it was/, 'a failed write'); rmSync(path.join(pub, 'equipped'), { recursive: true })
  await refused(['integrate', HELMET, HELMET], /given twice/, 'one name twice'); await refused(['integrate'], /nothing is approved/i, 'no name')
  await refused(['integrate', HELMET, '--force'], /unrecognized arguments/, 'there is no way to force it')

  await yes(['integrate', HELMET]); const first = readFileSync(hat), shared = readFileSync(body)
  await refused(['integrate', HELMET], /already in the game.*never overwritten/, 'the same job again')
  await refused(['approve', HELMET, '--by', 'QA', '--accept-warnings'], /already in the game/, 'approving it again')
  await refused(['integrate', WIZARD, HELMET], /already in the game/, 'a batch with one finished job writes none of it')

  // status.json says "approved, not integrated", as after a reset: the registry and the files are asked.
  const registry = readFileSync(reg, 'utf8'); writeFileSync(st, approved)
  await refused(['integrate', HELMET], /equipped-list\.ts already has this item/, 'status reset'); await refused(['integrate', '--all'], /already has this item/, 'status reset, --all')
  rmSync(hat); await refused(['integrate', HELMET], /already has this item/, 'only the registry knows it'); writeFileSync(hat, first)
  writeFileSync(reg, empty); await refused(['integrate', HELMET], /item-viking-helmet-of-indoor-voice\.webp is already in the game/, 'only the files know it')
  rmSync(hat); await refused(['integrate', HELMET], /\/t\/item-viking.* is already in the game/, 'only the small copy is left'); writeFileSync(hat, first)
  writeFileSync(reg, 'export const EQUIPPED_LIST: EquippedArt = { broken\n'); await refused(['integrate', WIZARD], /cannot be read/, 'an unreadable registry'); writeFileSync(reg, registry)

  // status.json is gone: importing or rejecting the painting again is refused, and it is not marked as "needs correction".
  rmSync(st); await refused(['reject', HELMET, '--why', 'x'], /already has this item/, 'status missing, reject'); await refused(['integrate', HELMET], /not approved by a person/, 'status missing, integrate')
  const again = await py([PY, 'import', path.join(box, HELMET + '.png')], env); assert.equal(again.code, 1); assert.match(again.out, /already has this item.*never overwritten/s); assert.deepEqual(JSON.parse(readFileSync(st, 'utf8')), {})
  assert.match(await yes(['status']), /no record +race-human-boy__item-viking-helmet-of-indoor-voice {2}\(in the game\)/)
  assert.deepEqual([readFileSync(hat), readFileSync(body), readFileSync(reg, 'utf8')], [first, shared, registry])

  // A second hat for the same character shares body.webp. The file in the game stays; a really different one is refused.
  writeFileSync(st, approved)
  const save = (how: string) => py(['-c', `from PIL import Image, ImageDraw\nf=${JSON.stringify(body)}\ni=Image.open(f).convert('RGBA')\n${how}\ni.save(f,'WEBP',quality=86,method=4,alpha_quality=95)`])
  assert.equal((await save(`ImageDraw.Draw(i).rectangle((300,400,360,460),fill=(255,0,0,255))`)).code, 0); await refused(['integrate', WIZARD], /all hats of this character share, is different/, 'another body'); writeFileSync(body, shared)
  assert.equal((await save('pass')).code, 0); const resaved = readFileSync(body); assert.notDeepEqual(resaved, shared, 'the same picture with other bytes')
  await yes(['integrate', WIZARD]); assert.deepEqual([readFileSync(body), readFileSync(hat)], [resaved, first], 'the shared body and the first hat were not written again')
  assert.deepEqual(list(), { 'race-human-boy': { bare: true, items: { [VIKING]: { front: true }, 'item-wizard-hat-of-questionable-origin': { front: true } } } })
})

test('a hat for a headwear-ready head comes alone: the head stays whole under it, and a changed head is refused', { skip }, async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'art-heads-')); t.after(() => rmSync(dir, { recursive: true, force: true })); const work = path.join(dir, 'work'), box = path.join(dir, 'in'); mkdirSync(work); mkdirSync(box)
  const reg = path.join(dir, 'list.ts'); writeFileSync(reg, "import type { EquippedArt } from './equipped.ts'\n\nexport const EQUIPPED_LIST: EquippedArt = {}\n")   // an empty game, whatever is integrated in the real one
  const env = { ART_WORK: work, ART_PUBLIC: path.join(dir, 'public'), ART_REGISTRY: reg }, heads = JSON.parse(readFileSync(path.join(ROOT, 'art-production/heads.json'), 'utf8')) as Record<string, Record<string, string>>
  assert.deepEqual(Object.keys(heads).sort(), ['race-human-boy', 'race-human-girl'], 'only the two heads that Kyle approved')
  for (const e of Object.values(heads)) for (const k of ['head', 'skin']) { mkdirSync(path.dirname(path.join(work, e[k])), { recursive: true }); cpSync(path.join(ROOT, 'art-production', e[k]), path.join(work, e[k])) }
  writeFileSync(path.join(work, 'heads.json'), JSON.stringify(heads))
  // An invented oval on the approved head, wide enough for its hair; a second one, so small that hair is missing beside it; the third is painted on the character with the old cap.
  const made = await py(['-c', `import sys, importlib.util, os; sys.path.insert(0,'scripts/premium')
s=importlib.util.spec_from_file_location('m','${PY}'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); np=m.np
from PIL import Image, ImageDraw
d=${JSON.stringify(box)}+'/'; head,skin=m.ready_head(m.WORK,'race-human-boy'); z=(m.repaint('race-human-boy','headwear')>.5)[...,None]; r=m.SPEC['race-human-boy']['rim']; cx,cy,rx=r[0]+m.AT[0],r[1]+m.AT[1],r[2]
base=Image.fromarray(head.astype('uint8')); hat=base.copy(); ImageDraw.Draw(hat).ellipse((cx-rx*1.5,cy-rx*1.5,cx+rx*1.5,cy+rx*.2),fill=(180,60,40,255)); hat=np.where(z,np.asarray(hat),head)
Image.fromarray(hat.astype('uint8')).save(d+'race-human-boy${HAT_VIKING}.png')
bald=hat.copy(); ys,xs=np.nonzero(z[...,0]&(head[...,3]>200)&(np.abs(hat-head).sum(2)==0)); bald[ys[:400],xs[:400]]=0; Image.fromarray(bald.astype('uint8')).save(d+'race-human-boy__item-wizard-hat-of-questionable-origin.png')
m.pretend('race-human-boy',(70,40,150)).save(d+'race-human-boy__item-top-hat-of-corporate-formality.png')`], env); assert.equal(made.code, 0, made.out)
  await py([PY, 'import', box], env); const report = () => new Map((JSON.parse(readFileSync(path.join(work, 'reports/validation.json'), 'utf8')) as { results: { name: string; result: string; problems: string[]; facts: Record<string, unknown> }[] }).results.map(r => [r.name.split('__item-')[1].split('-')[0], r]))
  const r = report(); assert.equal(r.get('viking')!.result, 'passed', JSON.stringify(r.get('viking'))); assert.equal(r.get('viking')!.facts['made for the headwear-ready head'], true)
  assert.equal(r.get('wizard')!.result, 'rejected'); assert.match(r.get('wizard')!.problems[0], /smaller than the hair/); assert.equal(r.get('top')!.facts['made for the headwear-ready head'], undefined, 'painted on the normal character: the older way')
  const look = await py(['-c', `import sys; sys.path.insert(0,'scripts/premium')
import numpy as np; from PIL import Image, ImageFilter; import layers; from equip_common import repaint, portrait
W=${JSON.stringify(work)}; f=W+'/staging/race-human-boy${HAT_VIKING}/art/equipped/race-human-boy/'; head,skin=layers.ready_head(W,'race-human-boy'); o=lambda n: np.asarray(Image.open(f+n).convert('RGBA'),float)
body=np.zeros((1024,1024,4)); body[224:992,128:896]=o('body.webp'); front=o('${VIKING}.webp'); a=repaint('race-human-boy','headwear')>0
assert np.abs(body[...,3]-head[...,3])[a].max()<=12, 'the head under the hat is whole'
assert np.abs(body[...,3]-np.asarray(portrait('race-human-boy'),float)[...,3])[~a].max()<=12, 'the rest is the original'
paint=np.asarray(Image.open(${JSON.stringify(box)}+'/race-human-boy${HAT_VIKING}.png').convert('RGBA'),float); bare=Image.fromarray(((np.abs(paint-head).max(2)>0)*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)); bare=np.asarray(bare)==0
assert (front[bare][:,3]<=12).all(), 'the hat layer holds the hat alone, no hair and no skin beside it'
c=Image.fromarray(body.astype('uint8')); c.alpha_composite(Image.fromarray(front.astype('uint8'))); assert np.abs(np.asarray(c,float)-paint)[a].mean()<3, 'head and hat together are the painting'
back=np.zeros((60,60,4)); back[5:55,5:55]=(200,20,20,255); person=np.zeros((60,60,4)); person[20:60,20:40]=(0,0,0,255); person[20:60,20]=(0,0,0,120); person[20:60,39]=(0,0,0,120); cut=back.copy(); cut[person[...,3]>=6]=0; n=layers.behind(cut,person)
assert (n[person[...,3]<6]==cut[person[...,3]<6]).all(), 'free cape is not touched'; assert (n[25:55,20:24,3]==255).all() and (n[25:55,36:40,3]==255).all() and (n[30:55,25:35,3]==0).all(), 'four pixels go on behind the body, no more'
body=np.zeros((60,60,4)); body[5:55,5:55]=(120,80,40,255); cape=body.copy(); cape[10:40,10:40]=(210,160,60,255); cape[20:30,20:30]=(90,100,30,255); cape[40:46,10:40]=(105,70,35,255); all=np.ones((60,60),bool); found=np.zeros((60,60),bool); found[10:40,10:40]=True; found[20:30,20:30]=False; m=layers.over_body(cape,body,found,all)
assert m[10:40,10:40].all(), 'cloth as bright as what it covers belongs to the cape too: no holes'; assert not m[40:].any() and m.sum()==900, 'a soft shadow beside the cape stays out'; assert not layers.over_body(body,body,found,~all)[20:30,20:30].any()
print('ok')`], env); assert.equal(look.out.trim(), 'ok')
  // Somebody changes the approved head: nothing is made from it.
  writeFileSync(path.join(work, heads['race-human-boy'].skin), 'changed'); const no = await py([PY, 'check', path.join(box, 'race-human-boy' + HAT_VIKING + '.png')], env); assert.notEqual(no.code, 0); assert.match(no.out, /was changed/)
})
})
