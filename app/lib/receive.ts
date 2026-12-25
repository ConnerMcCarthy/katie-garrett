import { createWriteStream } from "fs";
import { unlink } from "fs/promises";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import type { ReadableStream as WebReadableStream } from "stream/web";

/** Streams a raw request body to disk. Returns "ok", "too-large" or "interrupted". */
export async function receiveToFile(request: Request, dest: string, maxBytes: number) {
  if (!request.body) return "interrupted" as const;
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return "too-large" as const;

  let received = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      received += chunk.length;
      cb(received > maxBytes ? new Error("too large") : null, chunk);
    },
  });
  try {
    await pipeline(
      Readable.fromWeb(request.body as unknown as WebReadableStream),
      limit,
      createWriteStream(dest)
    );
    return "ok" as const;
  } catch {
    await unlink(dest).catch(() => {});
    return received > maxBytes ? ("too-large" as const) : ("interrupted" as const);
  }
}

export function headerText(request: Request, name: string, max = 500) {
  try {
    return decodeURIComponent(request.headers.get(name) ?? "").trim().slice(0, max);
  } catch {
    return "";
  }
}
