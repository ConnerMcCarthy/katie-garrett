import sharp from "sharp";

/**
 * The gallery thumbnail for an uploaded image. Deterministic: the same original
 * always gives the same bytes, which /api/match relies on to recognize re-selected files.
 */
export function makeThumb(input: Buffer) {
  return sharp(input)
    .rotate()
    .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
}
