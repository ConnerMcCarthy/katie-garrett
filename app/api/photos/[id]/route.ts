import { NextResponse } from "next/server";
import { checkPassword, passwordFrom } from "@/app/lib/auth";
import { isValidDate, removePhoto, updatePhoto } from "@/app/lib/photos";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  if (!checkPassword(passwordFrom(request))) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    date?: unknown;
    caption?: unknown;
    originalName?: unknown;
  };
  const changes: { date?: string; caption?: string; originalName?: string } = {};
  if (body.date !== undefined) {
    if (!isValidDate(body.date)) return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    changes.date = body.date;
  }
  if (typeof body.caption === "string") changes.caption = body.caption.trim().slice(0, 500);
  if (typeof body.originalName === "string") changes.originalName = body.originalName.slice(0, 255);

  const photo = await updatePhoto(id, changes);
  if (!photo) return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  return NextResponse.json({ photo });
}

export async function DELETE(request: Request, { params }: Ctx) {
  if (!checkPassword(passwordFrom(request))) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const { id } = await params;
  if (!(await removePhoto(id))) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
