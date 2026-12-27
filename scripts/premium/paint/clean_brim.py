"""Wizard hat renders: the lower ring of the hatband dips through the underside of the brim (a gold line and one or two specks on plain velvet). Replaces them with the velvet around them.
python clean_brim.py <folder with h_wizard_<head>.png>"""
import sys, os, numpy as np, cv2
from PIL import Image
MARKS = {   # origin and scale of the measured picture, then the line and the specks
    'human': ((102, 362), 1.0650, [(128, 292), (150, 281), (200, 270), (250, 264), (286, 264)], [(298, 298)]), 'robot': ((137, 378), .98, [(136, 315), (160, 300), (200, 286), (240, 275), (270, 271)], [(305, 302)]),
    'raccoon': ((134, 420), .9733, [(143, 310), (170, 292), (210, 272), (260, 253), (300, 243)], [(312, 277)]), 'slime': ((159, 548), 1.95, [(152, 312), (170, 292), (210, 268), (260, 243), (300, 224), (334, 209)], [(316, 252), (398, 197)])}
def main(folder):
    for who, (o, s, line, specks) in MARKS.items():
        f = os.path.join(folder, f'h_wizard_{who}.png'); raw = os.path.join(folder, 'old', f'h_wizard_{who}.raw.png'); a = Image.open(f).convert('RGBA')
        if a.info.get('clean') == '1': continue
        a.save(raw); a = np.asarray(a).astype('float32'); at = lambda p: (round(o[0] + p[0] * s), round(o[1] + p[1] * s)); m = np.zeros(a.shape[:2], 'uint8')
        cv2.polylines(m, [np.array([at(p) for p in line], 'int32')], False, 255, round(20 * s), cv2.LINE_AA); [cv2.circle(m, at(p), round(7 * s), 255, -1) for p in specks]
        m = m / 255.; ok = ((m < .02) & (a[..., 3] > 250) & (a[..., 0] < 75)).astype('float32'); g = lambda q: cv2.GaussianBlur(q, (0, 0), 11 * s); base = np.dstack([g(a[..., i] * ok) for i in range(3)]) / np.maximum(g(ok), 1e-4)[..., None]
        grain = np.roll(a[..., :3], round(34 * s), 0); grain = grain - cv2.GaussianBlur(grain, (0, 0), 6 * s); k = cv2.GaussianBlur(m.astype('float32'), (0, 0), 1.5 * s)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + (base + np.clip(grain, -5, 5)) * k
        from PIL.PngImagePlugin import PngInfo
        i = PngInfo(); i.add_text('clean', '1'); Image.fromarray(a.clip(0, 255).round().astype('uint8')).save(f, pnginfo=i); print(who, 'brim cleaned')
if __name__ == '__main__': main(sys.argv[1])
