"""Validate candidate evolution WebP files; requires Pillow, as does verify-character-art.py."""
import argparse
import hashlib
from pathlib import Path
from PIL import Image, UnidentifiedImageError


def verify(path: Path) -> str:
    if path.suffix.lower() != '.webp':
        raise ValueError('must use the .webp extension')
    if path.stat().st_size > 350_000:
        raise ValueError('exceeds 350 KB proof-of-concept limit')
    with Image.open(path) as image:
        image.load()
        if image.format != 'WEBP' or image.size != (768, 768) or 'A' not in image.getbands():
            raise ValueError('must be a 768 x 768 WebP with alpha')
        alpha = image.getchannel('A')
        if alpha.histogram()[0] < 768 * 768 * 0.15:
            raise ValueError('insufficient fully transparent pixels')
        if any(alpha.getpixel(p) for p in ((0, 0), (767, 0), (0, 767), (767, 767))):
            raise ValueError('corners must be transparent')
        bounds = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
        if not bounds or min(bounds[0], bounds[1], 768 - bounds[2], 768 - bounds[3]) < 16:
            raise ValueError('subject is empty or has less than 16 pixels of margin')
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs='+', type=Path)
    args = parser.parse_args()
    seen = set()
    errors = []
    for path in args.paths:
        try:
            digest = verify(path)
            if digest in seen:
                raise ValueError('duplicate image bytes')
            seen.add(digest)
            print(f'PASS {path}: {path.stat().st_size} bytes, sha256 {digest}')
        except (OSError, ValueError, UnidentifiedImageError) as exc:
            errors.append(f'{path}: {exc}')
    if errors:
        raise SystemExit('\n'.join(errors))
    print('Pixel checks passed. Still review character identity, design consistency and unwanted artifacts visually.')


if __name__ == '__main__':
    main()
