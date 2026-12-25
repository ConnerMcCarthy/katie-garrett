import { timingSafeEqual, createHash } from "crypto";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function checkPassword(password: unknown): boolean {
  const expected = process.env.UPLOAD_PASSWORD;
  if (!expected || typeof password !== "string") return false;
  return timingSafeEqual(digest(password), digest(expected));
}

export function passwordFrom(request: Request): string | null {
  return request.headers.get("x-upload-password");
}
