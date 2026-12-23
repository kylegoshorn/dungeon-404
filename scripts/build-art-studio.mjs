import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
const prior=readFileSync('public/art-preview.html','utf8')
const styles=[...prior.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(x=>x[1]).join('\n')
const fonts=[...styles.matchAll(/@font-face\s*\{[^}]*\}/g)].map(x=>x[0].trim()).join('\n')
const variables=[...styles.matchAll(/[^{}]*\{[^{}]*--f-(?:body|display|mono)[^{}]*\}/g)].map(x=>x[0].trim()).join('\n')
const htmlClass=prior.match(/<html[^>]*class="([^"]*)"/)?.[1]??''
await build({entryPoints:['src/art-studio/main.tsx'],bundle:true,external:['/art/*'],minify:true,format:'esm',target:['es2020'],jsx:'automatic',outfile:'public/art-studio.js',define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof',metafile:true}).then(r=>{const inputs=Object.keys(r.metafile.inputs);if(inputs.some(x=>x.includes('/app/actions/')||x.includes('/lib/db.')||x.includes('/lib/auth.')))throw Error('Private/server code entered the artwork-only bundle');writeFileSync('docs/character-phase-2/review-bundle.json',JSON.stringify({inputs,outputs:Object.fromEntries(Object.entries(r.metafile.outputs).map(([p,o])=>[p,{bytes:o.bytes}]))},null,2)+'\n')})
writeFileSync('public/art-preview.html',`<!doctype html><html lang="en" class="${htmlClass}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Character Experience · Dungeon 404 artwork review</title><style>${fonts}\n${variables}</style><link rel="stylesheet" href="/art-studio.css"></head><body><a class="skip" href="#main">Skip to content</a><div id="art-review-root"></div><noscript>This interactive artwork review requires JavaScript. Original WebPs are available under /art/crawl/.</noscript><script type="module" src="/art-studio.js"></script></body></html>`)
console.log('React character gallery built; private/server module check passed.')
