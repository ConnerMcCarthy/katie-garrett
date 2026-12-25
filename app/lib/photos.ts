import { readFile, writeFile, mkdir, unlink, rename } from "fs/promises";
import path from "path";

export type Photo = {
  id: string;
  /** Calendar date the photo was taken, YYYY-MM-DD. */
  date: string;
  caption: string;
  width: number;
  height: number;
  /** Filename shared by the full and thumb copies. */
  file: string;
  uploadedAt: string;
};

export const DATA_DIR = path.join(process.cwd(), "data");
export const IMAGE_DIR = path.join(DATA_DIR, "images");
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

export function updatePhoto(id: string, changes: Partial<Pick<Photo, "date" | "caption">>) {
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
