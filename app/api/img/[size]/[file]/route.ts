import { readFile } from "fs/promises";
import { imagePath } from "@/app/lib/photos";

type Ctx = { params: Promise<{ size: string; file: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  const { size, file } = await params;
  if ((size !== "full" && size !== "thumb") || !/^[0-9a-f-]{36}\.jpg$/.test(file)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const data = await readFile(imagePath(size, file));
    return new Response(data, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
