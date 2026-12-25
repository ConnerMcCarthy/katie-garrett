import { NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir, unlink } from "fs/promises";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import type { ReadableStream as WebReadableStream } from "stream/web";
import { checkPassword, passwordFrom } from "@/app/lib/auth";
import { addPhoto, incomingPath, INCOMING_DIR, isValidDate, type Photo } from "@/app/lib/photos";
import { enqueue, probe, recordedDate } from "@/app/lib/video";

const MAX_SIZE = 2 * 1024 * 1024 * 1024; // 2 GB

/**
 * The video is the raw request body (not multipart) so it streams straight to disk.
 * Details come in headers: x-date, x-fallback-date, x-tz-offset, x-caption (URI-encoded).
 */
export async function POST(request: Request) {
  if (!checkPassword(passwordFrom(request))) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  if (!request.body) return NextResponse.json({ error: "No video received" }, { status: 400 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_SIZE) {
    return NextResponse.json({ error: "Video must be under 2 GB" }, { status: 413 });
  }

  const id = crypto.randomUUID();
  const dest = incomingPath(id);
  await mkdir(INCOMING_DIR, { recursive: true });

  let received = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      received += chunk.length;
      cb(received > MAX_SIZE ? new Error("too large") : null, chunk);
    },
  });

  try {
    await pipeline(
      Readable.fromWeb(request.body as unknown as WebReadableStream),
      limit,
      createWriteStream(dest)
    );
  } catch {
    await unlink(dest).catch(() => {});
    return NextResponse.json(
      { error: received > MAX_SIZE ? "Video must be under 2 GB" : "Upload interrupted" },
      { status: received > MAX_SIZE ? 413 : 400 }
    );
  }

  const info = await probe(dest);
  if (!info?.streams?.some((s) => s.codec_type === "video")) {
    await unlink(dest).catch(() => {});
    return NextResponse.json({ error: "That file isn't a video this site can read" }, { status: 400 });
  }

  const h = request.headers;
  const chosen = h.get("x-date") ?? "";
  const fallback = h.get("x-fallback-date") ?? "";
  const tz = Number(h.get("x-tz-offset") ?? 0) || 0;
  let caption = "";
  try {
    caption = decodeURIComponent(h.get("x-caption") ?? "").trim().slice(0, 500);
  } catch {}

  const date =
    (isValidDate(chosen) && chosen) ||
    recordedDate(info, tz) ||
    (isValidDate(fallback) && fallback) ||
    new Date().toISOString().slice(0, 10);

  const photo: Photo = {
    id,
    date,
    caption,
    width: 0,
    height: 0,
    file: `${id}.jpg`,
    uploadedAt: new Date().toISOString(),
    kind: "video",
    status: "processing",
  };
  await addPhoto(photo);
  enqueue(id, photo.file);
  return NextResponse.json({ photo });
}
