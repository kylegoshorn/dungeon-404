from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[1]
p=root/'src/lib/art/painted.ts';s=p.read_text()
manifest=json.loads((root/'docs/art-manifest.json').read_text())
ids=[r['id'] for r in manifest if r['group']=='Appearance portraits' and (root/'public/art/crawl'/f"{r['id']}.webp").is_file()]
s=re.sub(r'export const APPEARANCE_PAINTED: readonly string\[\] = \[[\s\S]*?\n\]', 'export const APPEARANCE_PAINTED: readonly string[] = [\n'+''.join("  '"+i+"',\n" for i in ids)+']',s)
tmp=p.with_suffix('.ts.tmp');tmp.write_text(s);tmp.replace(p)
print(len(ids),'registered portraits')
