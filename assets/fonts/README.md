# Bundled report fonts

Family-report PDFs (`src/lib/sheets/pdf-write.ts`) embed subsets of these fonts so student writing prints exactly.
All are **Noto** fonts by Google and the Noto Project Authors, under the **SIL Open Font License 1.1** (`OFL.txt`).
The license allows bundling, embedding in documents and redistribution at no cost. No paid service or font CDN is used at runtime.

| File | Covers | Source and preparation |
|---|---|---|
| `NotoSans-Regular.ttf`, `NotoSans-Bold.ttf` | Latin (English, Spanish and other accented letters), Vietnamese, Greek, Cyrillic, punctuation, programming syntax | notofonts.github.io `fonts/NotoSans/unhinted/ttf`. Hinting removed |
| `NotoSansMath-Regular.ttf` | Mathematical operators, letterlike symbols (ℝ), arrows | notofonts.github.io `NotoSansMath` |
| `NotoSansSymbols2-Regular.ttf`, `NotoSansSymbols-Regular.ttf` | Check marks, stars, shapes, misc symbols | notofonts.github.io |
| `NotoSansSC-Regular.ttf` | Simplified **and** Traditional Chinese (31,000 glyphs), Japanese kana | google/fonts `ofl/notosanssc` variable font, instanced at weight 400 with fontTools |
| `NotoSansTC-Extra.ttf` | The ~1,700 Traditional Chinese code points missing from the SC font (compatibility ideographs, rarer characters) | google/fonts `ofl/notosanstc`, weight 400, subset to those code points |
| `NotoSansKR-Hangul.ttf` | Korean Hangul syllables and jamo | google/fonts `ofl/notosanskr`, weight 400, subset to Hangul |
| `NotoEmoji-Regular.ttf` | Monochrome emoji | google/fonts `ofl/notoemoji`, weight 400 |

**Known gaps** (printed as `[U+XXXX]` codes with a visible note on the report, never as "?"):
- right-to-left scripts (Arabic, Hebrew), which would need bidirectional layout;
- scripts with no bundled font (for example Devanagari, Thai and Bengali).

Traditional characters are drawn with the Simplified-Chinese font's regional glyph forms. These differ only slightly and stay readable.

The CSV export and the on-screen report always keep the original text.
