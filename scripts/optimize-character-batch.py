"""Normalize generated transparent portraits without changing their artwork."""
from pathlib import Path
from PIL import Image
import json,hashlib
root=Path(__file__).resolve().parents[1]
sources=json.loads((root/'docs/character-phase-2/sources.json').read_text())
report=[]
previous={r['id']:r for r in json.loads((root/'docs/character-phase-2/assets.json').read_text())} if (root/'docs/character-phase-2/assets.json').exists() else {}
record_dir=root/'docs/character-phase-2/records'
if record_dir.exists():
 merged={r['id']:r for r in sources}
 for p in sorted(record_dir.glob('*.json')):
  r=json.loads(p.read_text());merged[r['id']]=r
 sources=list(merged.values())
 (root/'docs/character-phase-2/sources.json').write_text(json.dumps(sources,indent=2)+'\n')
for r in sources:
 src=Path(r['source']);out=root/'public/art/crawl'/f"{r['id']}.webp"
 old=previous.get(r['id'])
 if old and out.exists() and old.get('source')==r['source'] and hashlib.sha256(out.read_bytes()).hexdigest()==old['sha256']:
  report.append(old);continue
 im=Image.open(src).convert('RGBA');alpha=im.getchannel('A');box=alpha.point(lambda x:255 if x>8 else 0).getbbox()
 if not box:raise ValueError(f"Empty image {r['id']}")
 subject=im.crop(box);subject.thumbnail((676,676),Image.Resampling.LANCZOS)
 canvas=Image.new('RGBA',(768,768));canvas.alpha_composite(subject,((768-subject.width)//2,722-subject.height))
 encoded=out.with_suffix('.encoding.webp')
 canvas.save(encoded,'WEBP',quality=88,method=6)
 encoded.replace(out)
 report.append({**r,'path':'public/art/crawl/'+out.name,'width':768,'height':768,'alpha':True,'bytes':out.stat().st_size,'source_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'foot_baseline':722,'normalization':'Preserved aspect/alpha; maximum 676px bounding box; bottom aligned at y=722.'})
report_path=root/'docs/character-phase-2/assets.json'
report_tmp=report_path.with_suffix('.json.tmp')
report_tmp.write_text(json.dumps(report,indent=2)+'\n');report_tmp.replace(report_path)
print(f'Preserved and normalized {len(report)} portraits')
