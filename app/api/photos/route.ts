import { NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import sharp from "sharp";
import exifReader from "exif-reader";
import { checkPassword, passwordFrom } from "@/app/lib/auth";
import { addPhoto, getPhotos, imagePath, IMAGE_DIR, isValidDate, sortPhotos, type Photo } from "@/app/lib/photos";
import path from "path";

const MAX_SIZE = 50 * 1024 * 1024;

function toDateString(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** EXIF times have no zone; exif-reader reads them as UTC, so the UTC date is the local date. */
function exifDate(exif: Buffer | undefined): string | null {
  if (!exif) return null;
  try {
    const tags = exifReader(exif);
    const d = tags.Photo?.DateTimeOriginal ?? tags.Photo?.DateTimeDigitized ?? tags.Image?.DateTime;
    if (d instanceof Date && !Number.isNaN(d.getTime())) return toDateString(d);
  } catch {}
  return null;
}

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ photos: sortPhotos(await getPhotos()) });
}

export async function POST(request: Request) {
  if (!checkPassword(passwordFrom(request))) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    const caption = String(form.get("caption") ?? "").trim().slice(0, 500);
    const chosenDate = String(form.get("date") ?? "");
    const fallbackDate = String(form.get("fallbackDate") ?? "");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image received" }, { status: 400 });
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "Image must be under 50 MB" }, { status: 400 });
    }

    const input = Buffer.from(await file.arrayBuffer());
    let meta;
    try {
      meta = await sharp(input).metadata();
    } catch {
      return NextResponse.json(
        { error: "That file isn't an image this site can read (use JPEG, PNG or WebP)" },
        { status: 400 }
      );
    }

    const date =
      (isValidDate(chosenDate) && chosenDate) ||
      exifDate(meta.exif) ||
      (isValidDate(fallbackDate) && fallbackDate) ||
      toDateString(new Date());

    const id = crypto.randomUUID();
    const name = `${id}.jpg`;
    await mkdir(path.join(IMAGE_DIR, "full"), { recursive: true });
    await mkdir(path.join(IMAGE_DIR, "thumb"), { recursive: true });

    // rotate() applies the EXIF orientation; output drops other metadata (incl. GPS).
    const full = await sharp(input)
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const thumb = await sharp(input)
      .rotate()
      .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();

    await writeFile(imagePath("full", name), full.data);
    await writeFile(imagePath("thumb", name), thumb);

    const photo: Photo = {
      id,
      date,
      caption,
      width: full.info.width,
      height: full.info.height,
      file: name,
      uploadedAt: new Date().toISOString(),
    };
    await addPhoto(photo);
    return NextResponse.json({ photo });
  } catch (err) {
    console.error("Upload failed:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
