/** Export the data-free React artwork review as a portable static review page.
 * Run after a successful local build (without VERCEL); no DB or student records are used.
 */
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {CLASSES} from '../src/lib/content/classes.ts'
import {glyphSvg} from '../src/lib/art/glyphs.ts'
const path='.next/server/app/art-preview.html'
let html=readFileSync(path,'utf8')
if(!html.includes('pa-hero'))throw Error('Build the fictional artwork review locally before exporting it')
const cssPaths=[...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g)].map(m=>m[1])
let css=cssPaths.map(p=>readFileSync('.next'+p.replace(/^\/_next/,''),'utf8')).join('\n')
mkdirSync('public/art/fonts',{recursive:true})
css=css.replace(/url\((?:["']?)(?:\.\.\/media\/|\/_next\/static\/media\/)([^)'"\s]+)(?:["']?)\)/g,(_,file)=>{copyFileSync('.next/static/media/'+file,'public/art/fonts/'+file);return 'url(/art/fonts/'+file+')'})
html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link\b[^>]*>/g,'').replace('<main class="pa">','<main id="main" class="pa">').replace('</head>','<style>'+css+'</style></head>')
const classes=CLASSES.map(c=>({id:c.id,name:c.name}))
const hat=`<g transform="translate(50 6) scale(.95)">${glyphSvg('cap','#f2a93b','#ffd23f')}</g>`
const badge=`<g transform="translate(98 92)"><circle cx="16" cy="16" r="17" fill="#1d1730" stroke="#161020" stroke-width="3"/><g transform="translate(2 2) scale(.44)">${glyphSvg('badge','#b98cff','#ffd23f')}</g></g>`
const script=`(()=>{const worlds=['boot-sector','code-caverns','nexus-heights'],names=['Boot Sector','Code Caverns','Nexus Heights'],summaries=['Orientation and foundational learning. The dungeon boots up, one humming server rack at a time.','Character development and deeper challenges beneath the circuitry.','Advanced challenges and final projects at the top of the OASIS skyline.'];const classes=${JSON.stringify(classes)};const controls=document.querySelectorAll('.pa-controls select');const hero=document.querySelector('.pa-portrait');const avatar=document.querySelector('.pa-composite svg');function portrait(){const race=controls[0].value,appearance=controls[1].value;const path='/art/crawl/'+(race?'race-'+race:'crawler-recruit')+'-'+appearance+'.webp';hero.src=path;hero.alt=(race||'New recruit')+' '+appearance+' character';avatar.querySelector('image').setAttribute('href',path)}controls[0].addEventListener('change',portrait);controls[1].addEventListener('change',portrait);controls[2].addEventListener('change',()=>{document.querySelector('.pa-composite .painted-emblem').src='/art/crawl/'+controls[2].value+'.webp';document.querySelector('.pa-composite strong').textContent=classes.find(c=>c.id===controls[2].value).name});document.querySelector('.pa-controls input').addEventListener('change',e=>{avatar.querySelectorAll('[data-preview-equipment]').forEach(g=>g.remove());if(e.target.checked){const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('data-preview-equipment','true');g.innerHTML=${JSON.stringify(hat+badge)};avatar.appendChild(g)}});document.querySelectorAll('.pa-hero nav button').forEach((button,i)=>button.addEventListener('click',()=>{document.querySelector('.pa-hero').setAttribute('data-world',worlds[i]);document.querySelector('.pa-hero').style.backgroundImage='linear-gradient(90deg,#08090de8,#08090d30),url(/art/crawl/world-'+worlds[i]+'.webp)';document.querySelector('.pa-hero h2').textContent=names[i];document.querySelector('.pa-hero .pa-k').textContent='WORLD '+(i+1)+' · WEEKS '+(i*3+1)+'–'+(i*3+3);document.querySelectorAll('.pa-hero>div>p')[1].textContent=summaries[i];document.querySelectorAll('.pa-hero nav button').forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)))}))})();`
html=html.replace('</body>','<script>'+script+'</script></body>')
writeFileSync('public/art-preview.html',html)
console.log('Static artwork review exported; no framework, database or authentication dependency.')
