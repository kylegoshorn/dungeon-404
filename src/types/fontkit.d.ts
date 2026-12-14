// Minimal typings for the parts of fontkit (MIT) used by the PDF writer.
declare module 'fontkit' {
  export interface Glyph { id: number; advanceWidth: number; codePoints: number[] }
  export interface GlyphPosition { xAdvance: number; yAdvance: number; xOffset: number; yOffset: number }
  export interface GlyphRun { glyphs: Glyph[]; positions: GlyphPosition[] }
  export interface Subset { includeGlyph(glyph: number | Glyph): number; encode(): Uint8Array }
  export interface Font {
    postscriptName: string
    unitsPerEm: number
    ascent: number
    descent: number
    capHeight: number
    bbox: { minX: number; minY: number; maxX: number; maxY: number }
    hasGlyphForCodePoint(cp: number): boolean
    layout(text: string, features?: string[] | Record<string, boolean>): GlyphRun
    createSubset(): Subset
  }
  export function openSync(path: string): Font
}
