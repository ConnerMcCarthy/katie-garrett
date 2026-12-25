import { spawn } from "child_process";
import { mkdir, rename, stat, unlink } from "fs/promises";
import path from "path";
import sharp from "sharp";
import {
  getPhotos,
  IMAGE_DIR,
  imagePath,
  incomingPath,
  updatePhoto,
  VIDEO_DIR,
  videoPath,
} from "@/app/lib/photos";

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err = (err + d).slice(-4000)));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} exited ${code}: ${err}`))
    );
  });
}

type Probe = {
  format?: { duration?: string; tags?: Record<string, string> };
  streams?: { codec_type?: string; tags?: Record<string, string> }[];
};

export async function probe(file: string): Promise<Probe | null> {
  try {
    const out = await run("ffprobe", [
      "-v", "error", "-print_format", "json", "-show_format", "-show_streams", file,
    ]);
    return JSON.parse(out);
  } catch {
    return null;
  }
}

/**
 * The date a video was recorded. iPhones store a local-time tag with its zone,
 * whose date part is the local date; otherwise creation_time is UTC and is shifted
 * by the uploader's timezone offset (minutes, as from Date#getTimezoneOffset).
 */
export function recordedDate(info: Probe, tzOffsetMinutes: number): string | null {
  const tags: Record<string, string> = {};
  for (const s of info.streams ?? []) Object.assign(tags, s.tags);
  Object.assign(tags, info.format?.tags);

  const apple = tags["com.apple.quicktime.creationdate"];
  if (apple && /^\d{4}-\d{2}-\d{2}/.test(apple)) return apple.slice(0, 10);

  const created = tags["creation_time"];
  if (created) {
    const d = new Date(created);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1995) {
      return new Date(d.getTime() - tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
    }
  }
  return null;
}

async function convert(id: string, file: string) {
  const input = incomingPath(id);
  const output = videoPath(id);
  const partial = `${output}.part.mp4`;
  await mkdir(VIDEO_DIR, { recursive: true });
  await mkdir(path.join(IMAGE_DIR, "full"), { recursive: true });
  await mkdir(path.join(IMAGE_DIR, "thumb"), { recursive: true });

  // H.264/AAC MP4 plays everywhere; longest side capped at 1920px; metadata (incl. GPS) dropped.
  // nice keeps the other sites on this server responsive while converting.
  await run("nice", [
    "-n", "19", "ffmpeg", "-y", "-v", "error", "-i", input,
    "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-sn", "-dn",
    "-vf", "scale='if(gte(iw,ih),min(1920,iw),-2)':'if(gte(iw,ih),-2,min(1920,ih))',format=yuv420p",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-threads", "2",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
    partial,
  ]);

  const info = await probe(partial);
  const duration = Math.round(Number(info?.format?.duration ?? 0) * 10) / 10;

  const posterAt = duration > 2 ? "1" : "0";
  const png = await new Promise<Buffer>((resolve, reject) => {
    const child = spawn("ffmpeg", [
      "-v", "error", "-ss", posterAt, "-i", partial, "-frames:v", "1",
      "-f", "image2pipe", "-vcodec", "png", "pipe:1",
    ]);
    const chunks: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => chunks.push(d));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error("poster failed"))));
  });

  const full = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  await sharp(full.data).toFile(imagePath("full", file));
  await sharp(png)
    .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(imagePath("thumb", file));

  await rename(partial, output);
  await unlink(input).catch(() => {});
  return { duration, width: full.info.width, height: full.info.height };
}

// One conversion at a time; the server has 2 CPUs shared with other sites.
let chain: Promise<void> = Promise.resolve();
const queued = new Set<string>();

export function enqueue(id: string, file: string) {
  if (queued.has(id)) return;
  queued.add(id);
  chain = chain.then(async () => {
    try {
      // Deleted while waiting in the queue.
      if (!(await stat(incomingPath(id)).catch(() => null))) return;
      const result = await convert(id, file);
      const updated = await updatePhoto(id, { status: "ready", ...result });
      if (!updated) {
        // Deleted during conversion: clean up what was just produced.
        await unlink(videoPath(id)).catch(() => {});
        await unlink(imagePath("full", file)).catch(() => {});
        await unlink(imagePath("thumb", file)).catch(() => {});
      }
    } catch (err) {
      console.error(`Video ${id} failed to convert:`, err);
      await unlink(`${videoPath(id)}.part.mp4`).catch(() => {});
      await updatePhoto(id, { status: "failed" });
    } finally {
      queued.delete(id);
    }
  });
}

/** Re-queue conversions interrupted by a restart. */
export async function resumePending() {
  for (const p of await getPhotos()) {
    if (p.kind === "video" && p.status === "processing") enqueue(p.id, p.file);
  }
}
