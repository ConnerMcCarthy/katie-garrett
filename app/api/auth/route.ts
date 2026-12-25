import { NextResponse } from "next/server";
import { checkPassword, passwordFrom } from "@/app/lib/auth";

export async function POST(request: Request) {
  if (!checkPassword(passwordFrom(request))) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
