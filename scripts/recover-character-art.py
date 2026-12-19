from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,hashlib
root=Path(__file__).resolve().parents[1]
source_dir=root.parent/'recovered-phase2/Dungeon Crawler Kyle'
mapping={
'Copper-Purple Dragon Mechanic.png':'miniature-dragon-boy','Smiling Cardboard Courier.png':'sentient-cardboard-box-boy','Friendly Scarlet Crab Mechanic.png':'crabfolk-boy','Friendly Turquoise Ghost Mechanic.png':'ghost-girl','Friendly terracotta dinosaur explorer.png':'tiny-dinosaur-girl','Cheerful frogfolk crawler in a navy vest.png':'frogfolk-girl','Friendly blue-gray land-shark explorer.png':'land-shark-girl','Plum-Waistcoated Penguinfolk Crawler.png':'penguinfolk-girl','Ivory mushroom girl in moss poncho.png':'mushroomfolk-girl','Friendly Girl Golem with Cyan Seams.png':'rock-golem-girl','Friendly lizardfolk crawler in sand vest.png':'lizardfolk-girl','Friendly mallard mechanic in a blue-gray apron.png':'duckfolk-girl','Turquoise spectral mechanic with ectoplasmic tail.png':'ghost-boy','Friendly golden potato crawler.png':'sentient-potato-girl','Lavender Octopus Tech Explorer.png':'octopusfolk-boy','Friendly Penguin Cadet in Plum Waistcoat.png':'penguinfolk-boy','Amber Vest Shark Adventurer.png':'land-shark-boy','Terracotta Dino Cadet.png':'tiny-dinosaur-boy','Full-body alien boy with antennae.png':'alien-boy','Friendly Capybara Crawler in Rust Overalls.png':'capybara-girl','Cyan-seamed stone golem.png':'rock-golem-boy'}
sources=json.loads((root/'docs/character-phase-2/sources.json').read_text())
for name,suffix in mapping.items():
 src=source_dir/name
 record={'id':'race-'+suffix,'race':suffix.rsplit('-',1)[0],'appearance':suffix.rsplit('-',1)[1],'source':str(src),'recovered':True,'prompt':'Recovered original generated portrait from the interrupted Phase II batch. Premium original painterly 3D, species-native anatomy, matching boy/girl designs, amber key and violet fill, full body, genuine transparency, no text/logos/known franchises. See generation prompts in conversation and Phase II records.'}
 if record['id'] not in [r['id'] for r in sources]:sources.append(record)
(root/'docs/character-phase-2/sources.json').write_text(json.dumps(sources,indent=2)+'\n')
canvas=Image.new('RGB',(1200,((len(mapping)+3)//4)*280),'#1b1d29');draw=ImageDraw.Draw(canvas)
for i,(name,suffix) in enumerate(mapping.items()):
 im=Image.open(source_dir/name).convert('RGBA');im.thumbnail((270,240));x=(i%4)*300+(300-im.width)//2;y=(i//4)*280;canvas.paste(im,(x,y),im);draw.text(((i%4)*300+4,y+244),suffix,fill='white')
canvas.save(root.parent/'phase2-recovered-contact.png')
print('Recovered',len(mapping),'original portraits')
