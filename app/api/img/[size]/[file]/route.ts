import { readFile } from "fs/promises";
import { downloadDisposition, imagePath } from "@/app/lib/photos";

type Ctx = { params: Promise<{ size: string; file: string }> };

// ?download=1 on a full-size image serves it as a file download.
export async function GET(request: Request, { params }: Ctx) {
  const { size, file } = await params;
  if ((size !== "full" && size !== "thumb") || !/^[0-9a-f-]{36}\.jpg$/.test(file)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const data = await readFile(imagePath(size, file));
    const headers: Record<string, string> = {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    };
    if (size === "full" && new URL(request.url).searchParams.has("download")) {
      headers["Content-Disposition"] = await downloadDisposition(file.slice(0, 36), "jpg");
      headers["Cache-Control"] = "no-store";
    }
    return new Response(data, { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
