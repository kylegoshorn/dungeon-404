"""Puts the skin tone selector prototype into one file that opens anywhere, with the real styles of the game. Nothing in the game uses it.
Usage: python scripts/premium/skin-prototype.py <markup.json> <out.html>   (markup.json: H.A.L.L. and the attribute list, rendered from the real components)"""
import base64, html, json, os, re, sys, io
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(H, '..', '..'); sys.path.insert(0, os.path.join(H, 'paint')); import skin
rd = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read(); P = 'art-production/pilots/skin-tones/'
def uri(im, n): b = io.BytesIO(); im.convert('RGBA').resize((n, n), Image.LANCZOS).save(b, 'WEBP', quality=84, method=6); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
pic = lambda p, n=560: uri(Image.open(os.path.join(ROOT, p)), n)
def fonts():
    out = []
    for f in re.findall(r'@font-face\{.*?\}', rd('src/app/local-fonts.css')):
        if 'u+00??' not in f: continue
        p = re.search(r'url\((/art/fonts/[^)]+)\)', f).group(1); out.append(f.replace(p, 'data:font/woff2;base64,' + base64.b64encode(open(os.path.join(ROOT, 'public' + p), 'rb').read()).decode()))
    rest = re.sub(r'@font-face\{.*?\}', '', rd('src/app/local-fonts.css')); return '\n'.join(out) + rest
def tones(k):
    c = lambda t, r: 'rgb(%d,%d,%d)' % tuple(skin.ramp(t, float(r)).round().astype(int))
    return f'<fieldset class="tones"><legend>Skin tone</legend><div class="tones-row">' + ''.join(f'<label class="tone" style="--l:{c(t, 243)};--m:{c(t, 215)};--s:{c(t, 160)}"><input type="radio" name="tone-{k}" value="{t}"><i aria-hidden="true"></i>{skin.LABEL[t]}</label>' for t in skin.TONES) + '</div><small>Free to change any time. It only changes your art.</small></fieldset>'
def main():
    m = json.load(open(sys.argv[1])); art = {}
    for g in ('boy', 'girl'):
        for t in skin.TONES: art[f'human-{g}-{t}'] = pic(P + f'files/race-human-{g}-{t}.webp'); art[f'human-{g}-{t}-ready'] = pic(P + f'files/race-human-{g}-{t}__body.webp')
        for r in ('robot', 'raccoonfolk', 'slime'): art[f'{r}-{g}'] = pic(f'public/art/crawl/race-{r}-{g}.webp', 420)
        art[f'hat-{g}'] = pic(P + f'equipment/race-human-{g}__item-viking-helmet-of-indoor-voice.webp', 747)
    css = '\n'.join(rd(p) for p in ('src/app/globals.css', 'src/app/system.css', 'src/app/crawler/welcome/welcome.css', 'src/components/character-studio.css', 'src/components/attributes.css', 'src/components/hall-avatar.css')); s = rd(P + 'prototype/template.html')
    for a, b in (('/*FONTS*/', fonts()), ('/*CSS*/', css), ('<!--HALL-->', m['hall']), ('<!--HALL2-->', m['hall2']), ('<!--ATTR-->', m['attr']), ('<!--TONES a-->', tones('a')), ('<!--TONES b-->', tones('b')), ('/*ART*/{}', json.dumps(art)), ('/*TONES*/[]', json.dumps([[t, skin.LABEL[t]] for t in skin.TONES]))): assert s.count(a) == 1, a; s = s.replace(a, b)
    open(sys.argv[2], 'w', encoding='utf-8').write(s); print(sys.argv[2], len(s) // 1024, 'KB')
if __name__ == '__main__': main()
