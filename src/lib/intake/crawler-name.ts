// Crawler names a student types themself. A crawler name is public to the class, so it must not identify anyone,
// pass for someone else, or be inappropriate. These checks are reasonable safeguards, not a guarantee: every change is
// audited, and a teacher can replace a name at any time (moderateCrawlerName in onboarding.ts). Pure:
// the comparisons with other people are in onboarding.ts (assertCrawlerName).

export const CRAWLER_NAME = /^[A-Za-z0-9_-]{3,20}$/
/** The same limit as the database column, plus what a self-chosen name needs to stay readable. */
export const NAME_RULES = '3 to 20 characters: letters, numbers, - or _. Start with a letter. Do not use your real name.'

// Stored ROT13 so the words are not on display in the source. ANYWHERE: refused inside any name. WORD: refused only as
// a whole word, because it also occurs inside harmless words (class, grape, cocktail).
const rot = (s: string) => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97))
const ANYWHERE = rot('shpx fuvg ovgpu phag avttre avttn snttbg juber fyhg cravf intvan qvyqb cbea chffl nffubyr onfgneq jnaxre wvmm znfgheong oybjwbo unaqwbo uragnv pubqr ergneq genaal uvgyre anmv xxx fjnfgvxn ubybpnhfg trabpvqr fhvpvqr greebevfg fpubbyfubbg pbyhzovar zrgu pbpnvar urebva sragnaly znevwhnan jrrq420 zvys betnfz frzra rerpgvba obare grfgvpy fpebghz rwnphyng zbyrfg crqbcuvy cnrqbcuvy encvfg vaprfg ohxxnxr zbgures qhzonff wnpxnff onqnff sngnff qvpxurnq qvcfuvg qrrm yvtzn fhtzn baylsnaf cbeauho obbgl ovtnff ovtqvpx ovtpbpx ovtgvgf ovtohgg ovtobbo obbovrf avprnff avprgvgf avprohgg frkl frkgvat ubgfrk ohggubyr ohggurnq ohggsnpr ohggpenpx ohggyvpx ohggcyht ohggpurrx nffyvpx nffung nffjvcr nffsnpr fznegnff wnpxnf xvpxnff xvffzl fhpxzl fhpxvg yvpxzl rngzlnff oybjzr oraqbire fvgbazl fhtneqnqql mnqql gjrex guvpp tlngg fgevcpyho fgevcgrnfr ubbxre cebfgvghg cynlobl baylsna avccyr betvrf guerrfbzr sbercynl srgvfu xvaxl pnzrygbr dhrrs fzrtzn qbhpur cvffbss cvffrq fxnax penpxurnq pbxrurnq zrguurnq fgbare incvat pnaanovf grdhvyn zheqre xvyylbh xvyynyy xvyyzl xvyyure xvyyuvz xvyyhe xvyyrirel fubbghc fubbglbh fgnolbh obzogur obzoguerng unatlbhefrys frysunez xvyyfrys phgzlfrys juvgrcbjre juvgrcevqr urvyu nhfpujvgm tnfpunzore vungr gbjryurnq ornare jrgonpx erqfxva yrfob cuhpx sipx fvkglavar zvxruhag uhtuwnff qrrmahg obsnqrrm ovaynqra bfnznova hanobzo rcfgrva').split(' ')
const WORD = new Set(rot('nff nefr phz gvg gvgf obbo obbof qvpx pbpx encr encrq frk frkl frkhny tnl yrfovna ubzb snt qlxr fcvp puvax tbbx xvxr pbba cnxv jbc ubr ubrf gubg qnza uryy penc cvff nany nahf ahqr ahqrf ubeal fvzc xvyy xvyyre qvr qrnq fgno tha fubbg obzo jrrq incr qeht qehtf orre ibqxn qehax vfvf fgsh jgs yzsnb xlf sx shx spx fug ogpu avt arteb wnc onyyf ahg ahgf cvzc fgevccre oqfz pc fvkglavar gjng gjngf cevpx cevpxf fynt fyntf ohttre ohgg ohggf obbgvrf oernfg oernfgf gvggl gvggvrf betl crqb urvy ylapu obat obatf oyhagf whhy incre jnax avc avcf qvqql frkv pbpxf qvpxf qvpx nffrf ubbgref gubat gubatf yvatrevr anxrq gbcyrff xvyyf xvyyrq zheqre fgevccre').split(' '))
/** Names that would pass for staff, the school or the game itself. */
export const RESERVED_WORD = new Set(['teacher', 'admin', 'administrator', 'moderator', 'mod', 'staff', 'principal', 'counselor', 'mr', 'mrs', 'ms', 'miss', 'hall', 'system', 'support', 'official', 'glimmerdyne', 'everyone', 'anonymous', 'deleted', 'null', 'undefined'])
const RESERVED_ANYWHERE = ['teacher', 'principal', 'admin', 'moderator', 'superintendent', 'hallmonitor', 'dungeon404', 'noblesville']
/** Ordinary words that contain a refused word. They are taken out before looking inside a name. */
const HARMLESS = ['badminton', 'assassin', 'assist', 'assemble', 'asset', 'shitake', 'therapist', 'something', 'prometh', 'method', 'methane', 'amethyst', 'flamethrower', 'heroine', 'sement', 'zement', 'horsemen', 'retardant', 'poorness', 'schoolmaster']
const withoutHarmless = (s: string) => HARMLESS.reduce((t, w) => t.replaceAll(w, '.'), s)

const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' }
export const letters = (s: string) => s.toLowerCase().replace(/[01345789]/g, d => LEET[d] ?? '').replace(/[^a-z]/g, '')
/** Other readings of the same letters: s1ut (1 as l), azz (z as s), sh!t is not typeable, phvck (ph as f, v as u). */
const readings = (name: string) => {
  const a = letters(name), b = letters(name.replace(/1/g, 'l').replace(/9/g, 'g').replace(/6/g, 'b'))
  return [a, b].flatMap(v => [v, v.replace(/z/g, 's'), v.replace(/ph/g, 'f'), v.replace(/v/g, 'u'), v.replace(/ph/g, 'f').replace(/v/g, 'u')])
}
const single = (s: string) => s.replace(/(.)\1+/g, '$1')
/** "CoolCat_99" → cool, cat; also the parts between separators, so "a_s_s" and "ASS" are both seen as one word. */
export function nameWords(name: string): string[] {
  const parts = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[\s_-]+|(?<=[A-Za-z])(?=\d+$)/)
  const out = new Set<string>()
  for (const p of [...parts, ...name.split(/[_-]+/)]) { out.add(letters(p)); out.add(p.toLowerCase().replace(/[^a-z]/g, '')) }
  // Decorative x's around a word: xXwordXx.
  out.add(letters(name).replace(/^x+|x+$/g, ''))
  // One-letter pieces in a row spell a word: B_a_d.
  const run = parts.filter(p => /^[A-Za-z0-9]$/.test(p)).join('')
  if (run.length > 2) out.add(letters(run))
  out.delete('')
  return [...out]
}
/** Two names that look alike to a reader share one skeleton: Swift_Fox1, SwiftFoxl and swiftf0xI. */
export const nameSkeleton = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/[1il|]/g, 'l').replace(/0/g, 'o').replace(/5/g, 's').replace(/3/g, 'e').replace(/4/g, 'a').replace(/7/g, 't').replace(/8/g, 'b').replace(/vv/g, 'w').replace(/rn/g, 'm')

export type NameCheck = { ok: true } | { ok: false; reason: string }
const no = (reason: string): NameCheck => ({ ok: false, reason })

/** Rules that need no database. `own` is the student's own private name; it is compared here and never stored elsewhere. */
export function checkCrawlerName(name: string, own?: { first?: string | null; initial?: string | null }): NameCheck {
  if (name.length < 3 || name.length > 20) return no('Use 3 to 20 characters.')
  if (!CRAWLER_NAME.test(name)) return no('Use only letters, numbers, - and _ (no spaces).')
  if (!/^[A-Za-z]/.test(name)) return no('Start with a letter.')
  if (/[_-]$|[_-]{2}/.test(name)) return no('Use one - or _ at a time, between other characters.')
  if ((name.match(/[A-Za-z]/g) ?? []).length < 3) return no('Use at least three letters.')
  // Long numbers are how phone numbers, birthdays and school IDs would get in.
  if ((name.match(/\d/g) ?? []).length > 3) return no('Use at most three numbers. Never use a birthday, phone number or student ID.')
  const flat = letters(name), plain = name.toLowerCase().replace(/[^a-z]/g, ''), words = nameWords(name)
  const inside = [...new Set([...readings(name), plain].flatMap(v => [v, single(v), v.replace(/(.)\1{2,}/g, '$1$1')]).map(withoutHarmless))]
  const code = name.replace(/[_-]/g, '').match(/\d+/g)?.some(d => d === '69' || d === '420')
  if (code || inside.some(v => ANYWHERE.some(w => v.includes(w))) || words.some(w => WORD.has(w) || WORD.has(single(w)))) return no('That name is not allowed at school. Try a different one.')
  if (words.some(w => RESERVED_WORD.has(w)) || RESERVED_ANYWHERE.some(w => withoutHarmless(plain).includes(w) || withoutHarmless(flat).includes(w) || name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(w) && w === 'dungeon404')) return no('That name could be mistaken for staff or the game. Try a different one.')
  const first = (own?.first ?? '').normalize('NFD').toLowerCase().replace(/[^a-z]/g, ''), initial = (own?.initial ?? '').normalize('NFD').toLowerCase().replace(/[^a-z]/g, '')
  if (first.length >= 2 && (words.includes(first) || words.includes(first + initial) || flat === first || flat === first + initial || (first.length >= 5 && plain.includes(first)))) return no('Do not use your real name. Classmates see this name.')
  return { ok: true }
}
