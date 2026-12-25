import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import { downloadDisposition, videoPath } from "@/app/lib/photos";

type Ctx = { params: Promise<{ file: string }> };

// ?download=1 serves it as a file download.
// Supports Range requests, which browsers (Safari especially) need to play and seek video.
export async function GET(request: Request, { params }: Ctx) {
  const { file } = await params;
  const match = /^([0-9a-f-]{36})\.mp4$/.exec(file);
  if (!match) return new Response("Not found", { status: 404 });

  const filePath = videoPath(match[1]);
  const info = await stat(filePath).catch(() => null);
  if (!info) return new Response("Not found", { status: 404 });

  const size = info.size;
  const headers: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
  };
  if (new URL(request.url).searchParams.has("download")) {
    headers["Content-Disposition"] = await downloadDisposition(match[1], "mp4");
    headers["Cache-Control"] = "no-store";
  }

  const range = request.headers.get("range");
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (m && (m[1] || m[2])) {
    let start: number;
    let end: number;
    if (m[1]) {
      start = Number(m[1]);
      end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    } else {
      start = Math.max(size - Number(m[2]), 0);
      end = size - 1;
    }
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const stream = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }

  const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "Content-Length": String(size) } });
}
