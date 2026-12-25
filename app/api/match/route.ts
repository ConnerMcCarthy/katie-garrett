import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { mkdir, readFile, stat, unlink } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { checkPassword, passwordFrom } from "@/app/lib/auth";
import { getPhotos, imagePath, INCOMING_DIR, type Photo } from "@/app/lib/photos";
import { receiveToFile } from "@/app/lib/receive";
import { makeThumb } from "@/app/lib/thumb";
import { probe } from "@/app/lib/video";

const MAX_SIZE = 2 * 1024 * 1024 * 1024;

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

// Hashes of stored thumbnails, keyed by file; thumbnails never change once written.
const thumbHashes = new Map<string, string>();
async function storedThumbHash(file: string) {
  let h = thumbHashes.get(file);
  if (!h) {
    const data = await readFile(imagePath("thumb", file)).catch(() => null);
    if (!data) return null;
    h = sha(data);
    thumbHashes.set(file, h);
  }
  return h;
}

/**
 * Finds which item already on the site a re-selected original file is, without changing
 * anything. The file is the raw request body. Photos match exactly (same thumbnail bytes);
 * videos match by length, so identical duplicates all match.
 */
export async function POST(request: Request) {
  if (!checkPassword(passwordFrom(request))) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }

  await mkdir(INCOMING_DIR, { recursive: true });
  const temp = path.join(INCOMING_DIR, `match-${crypto.randomUUID()}`);
  const result = await receiveToFile(request, temp, MAX_SIZE);
  if (result !== "ok") {
    return NextResponse.json(
      { error: result === "too-large" ? "File too large" : "Upload interrupted" },
      { status: result === "too-large" ? 413 : 400 }
    );
  }

  try {
    const photos = await getPhotos();
    let matches: Photo[] = [];

    // Photos are at most 50 MB; anything bigger can only be a video, so don't load it into memory.
    const { size } = await stat(temp);
    const input = size <= 60 * 1024 * 1024 ? await readFile(temp) : null;
    const isImage = input ? await sharp(input).metadata().then(() => true, () => false) : false;

    if (input && isImage) {
      const target = sha(await makeThumb(input));
      for (const p of photos) {
        if (p.kind !== "video" && (await storedThumbHash(p.file)) === target) matches.push(p);
      }
    } else {
      const info = await probe(temp);
      const duration = Number(info?.format?.duration ?? NaN);
      if (info?.streams?.some((s) => s.codec_type === "video") && Number.isFinite(duration)) {
        matches = photos.filter(
          (p) => p.kind === "video" && p.duration !== undefined && Math.abs(p.duration - duration) <= 0.3
        );
      } else {
        return NextResponse.json({ error: "Not a photo or video this site can read" }, { status: 400 });
      }
    }

    return NextResponse.json({
      matches: matches.map((p) => ({ id: p.id, date: p.date, file: p.file, kind: p.kind ?? "image" })),
    });
  } finally {
    await unlink(temp).catch(() => {});
  }
}
