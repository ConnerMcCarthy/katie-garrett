import { readFile, writeFile, mkdir, unlink, rename } from "fs/promises";
import path from "path";

export type Photo = {
  id: string;
  /** Calendar date the photo was taken, YYYY-MM-DD. */
  date: string;
  caption: string;
  width: number;
  height: number;
  /** Filename shared by the full and thumb copies (for videos: the poster frame). */
  file: string;
  uploadedAt: string;
  /** Missing on older entries, which are all images. */
  kind?: "image" | "video";
  /** Videos only: "processing" while converting; only "ready" videos are shown publicly. */
  status?: "processing" | "ready" | "failed";
  /** Videos only, in seconds. */
  duration?: number;
  /** File name it was uploaded with (not recorded before 2026-12-25). */
  originalName?: string;
};

export function isVisible(p: Photo) {
  return p.kind !== "video" || p.status === "ready";
}

export const DATA_DIR = path.join(process.cwd(), "data");
export const IMAGE_DIR = path.join(DATA_DIR, "images");
export const VIDEO_DIR = path.join(DATA_DIR, "videos");
export const INCOMING_DIR = path.join(DATA_DIR, "incoming");

export function videoPath(id: string) {
  return path.join(VIDEO_DIR, `${path.basename(id)}.mp4`);
}

export function incomingPath(id: string) {
  return path.join(INCOMING_DIR, path.basename(id));
}
const DB_PATH = path.join(DATA_DIR, "photos.json");

export function imagePath(size: "full" | "thumb", file: string) {
  return path.join(IMAGE_DIR, size, path.basename(file));
}

export async function getPhotos(): Promise<Photo[]> {
  try {
    const data = JSON.parse(await readFile(DB_PATH, "utf-8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Newest date first; within a day, most recently uploaded first. */
export function sortPhotos(photos: Photo[]): Photo[] {
  return [...photos].sort(
    (a, b) => b.date.localeCompare(a.date) || b.uploadedAt.localeCompare(a.uploadedAt)
  );
}

// Serialize writes so concurrent uploads don't clobber each other.
let queue: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => {});
  return next;
}

async function save(photos: Photo[]) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DB_PATH}.tmp`;
  await writeFile(tmp, JSON.stringify(photos, null, 2), "utf-8");
  await rename(tmp, DB_PATH);
}

export function addPhoto(photo: Photo) {
  return withLock(async () => {
    const photos = await getPhotos();
    photos.push(photo);
    await save(photos);
    return photo;
  });
}

export function updatePhoto(
  id: string,
  changes: Partial<
    Pick<Photo, "date" | "caption" | "status" | "duration" | "width" | "height" | "originalName">
  >
) {
  return withLock(async () => {
    const photos = await getPhotos();
    const photo = photos.find((p) => p.id === id);
    if (!photo) return null;
    Object.assign(photo, changes);
    await save(photos);
    return photo;
  });
}

export function removePhoto(id: string) {
  return withLock(async () => {
    const photos = await getPhotos();
    const photo = photos.find((p) => p.id === id);
    if (!photo) return false;
    await save(photos.filter((p) => p.id !== id));
    await unlink(imagePath("full", photo.file)).catch(() => {});
    await unlink(imagePath("thumb", photo.file)).catch(() => {});
    if (photo.kind === "video") {
      await unlink(videoPath(photo.id)).catch(() => {});
      await unlink(incomingPath(photo.id)).catch(() => {});
    }
    return true;
  });
}

export function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export function formatDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Content-Disposition for downloading an item: its original name if known, else its date. */
export async function downloadDisposition(id: string, ext: "jpg" | "mp4") {
  const photo = (await getPhotos()).find((p) => p.id === id);
  const stem = photo?.originalName
    ? photo.originalName.replace(/\.[^.]+$/, "")
    : `katie-garrett-${photo?.date ?? "photo"}-${id.slice(0, 6)}`;
  const name = `${stem.replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").slice(0, 150)}.${ext}`;
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
