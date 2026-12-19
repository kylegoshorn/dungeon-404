"""Decode actual portrait pixels and audit alpha, dimensions, hashes and normalization."""
from pathlib import Path
from PIL import Image
import json,hashlib
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'docs/art-manifest.json').read_text())
slots=[r for r in manifest if r['id'].endswith(('-boy','-girl')) and (r['id'].startswith('race-') or r['id'].startswith('crawler-recruit-'))]
assert len(slots)==62
new={r['id']:r for r in json.loads((root/'docs/character-phase-2/assets.json').read_text())}
rows=[]
for r in slots:
 p=root/'public/art/crawl'/f"{r['id']}.webp"
 im=Image.open(p);im.load();assert im.size==(768,768),r['id'];assert 'A' in im.getbands(),r['id']
 alpha=im.getchannel('A');hist=alpha.histogram();box=alpha.point(lambda a:255 if a>8 else 0).getbbox()
 assert hist[0]>768*768*.15 and sum(hist[1:])>5000,r['id']
 assert alpha.getpixel((0,0))==alpha.getpixel((767,0))==alpha.getpixel((0,767))==alpha.getpixel((767,767))==0,r['id']
 digest=hashlib.sha256(p.read_bytes()).hexdigest()
 if r['id'] in new:
  assert digest==new[r['id']]['sha256'],r['id']
  assert 720<=box[3]<=724,(r['id'],box)
  assert max(box[2]-box[0],box[3]-box[1])<=680,(r['id'],box)
 rows.append({'id':r['id'],'path':str(p.relative_to(root)),'width':im.width,'height':im.height,'alpha':True,'transparent_pixels':hist[0],'subject_bounds':box,'bytes':p.stat().st_size,'sha256':digest})
assert len({r['sha256'] for r in rows})==62
(root/'docs/character-phase-2/pixel-validation.json').write_text(json.dumps({'total':len(rows),'all_valid':True,'portraits':rows},indent=2)+'\n')
print(f'PASS: {len(rows)} unique portraits decoded; genuine alpha, 768px, safe corners; 54 new baselines/hashes checked')
