"use client";

import { useCallback, useEffect, useState } from "react";
import Header from "@/app/components/Header";
import type { Photo } from "@/app/lib/photos";

const KEY = "kg-upload-password";

type Item = {
  key: string;
  file: File;
  preview: string;
  date: string;
  caption: string;
  status: "ready" | "uploading" | "done" | "error";
  error?: string;
};

function localDate(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const input =
  "w-full rounded border border-line bg-white px-3 py-2 text-sm text-foreground placeholder:text-muted";
const button =
  "rounded bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:bg-foreground/85 disabled:opacity-40";

export default function UploadPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);

  const headers = useCallback(
    (extra: Record<string, string> = {}) => ({ "x-upload-password": password, ...extra }),
    [password]
  );

  const loadPhotos = useCallback(async () => {
    const res = await fetch("/api/photos", { cache: "no-store" });
    if (res.ok) setPhotos((await res.json()).photos);
  }, []);

  async function login(pw: string, remember: boolean) {
    const res = await fetch("/api/auth", { method: "POST", headers: { "x-upload-password": pw } });
    if (res.ok) {
      setPassword(pw);
      setAuthed(true);
      if (remember) sessionStorage.setItem(KEY, pw);
      loadPhotos();
      return true;
    }
    sessionStorage.removeItem(KEY);
    return false;
  }

  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) login(saved, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addFiles(files: FileList | null) {
    if (!files) return;
    const next = Array.from(files).map((file) => ({
      key: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
      date: "",
      caption: "",
      status: "ready" as const,
    }));
    setItems((cur) => [...cur, ...next]);
  }

  function patchItem(key: string, changes: Partial<Item>) {
    setItems((cur) => cur.map((it) => (it.key === key ? { ...it, ...changes } : it)));
  }

  function removeItem(key: string) {
    setItems((cur) => {
      const it = cur.find((i) => i.key === key);
      if (it) URL.revokeObjectURL(it.preview);
      return cur.filter((i) => i.key !== key);
    });
  }

  async function uploadAll() {
    setBusy(true);
    for (const it of items) {
      if (it.status === "done") continue;
      patchItem(it.key, { status: "uploading", error: undefined });
      const form = new FormData();
      form.set("file", it.file);
      form.set("caption", it.caption);
      if (it.date) form.set("date", it.date);
      form.set("fallbackDate", localDate(it.file.lastModified));
      try {
        const res = await fetch("/api/photos", { method: "POST", headers: headers(), body: form });
        const data = await res.json().catch(() => ({}));
        if (res.ok) patchItem(it.key, { status: "done", date: data.photo.date });
        else
          patchItem(it.key, {
            status: "error",
            error: res.status === 413 ? "File too large" : data.error ?? "Upload failed",
          });
      } catch {
        patchItem(it.key, { status: "error", error: "Network error" });
      }
    }
    setBusy(false);
    loadPhotos();
  }

  async function savePhoto(id: string, changes: { date?: string; caption?: string }) {
    const res = await fetch(`/api/photos/${id}`, {
      method: "PATCH",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(changes),
    });
    if (res.ok) loadPhotos();
    else alert((await res.json().catch(() => ({}))).error ?? "Save failed");
  }

  async function deletePhoto(id: string) {
    if (!confirm("Delete this photo? This can't be undone.")) return;
    const res = await fetch(`/api/photos/${id}`, { method: "DELETE", headers: headers() });
    if (res.ok) setPhotos((cur) => cur.filter((p) => p.id !== id));
    else alert("Delete failed");
  }

  if (!authed) {
    return (
      <>
        <Header active="upload" />
        <main className="mx-auto max-w-sm px-5 py-20">
          <h1 className="font-serif text-2xl">Upload photos</h1>
          <form
            className="mt-6 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setLoginError("");
              const pw = new FormData(e.currentTarget).get("password") as string;
              if (!(await login(pw, true))) setLoginError("Wrong password.");
            }}
          >
            <label className="block text-sm text-muted" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" required autoFocus className={input} />
            {loginError && <p className="text-sm text-red-700">{loginError}</p>}
            <button type="submit" className={`${button} w-full`}>Continue</button>
          </form>
        </main>
      </>
    );
  }

  const pending = items.filter((i) => i.status !== "done").length;

  return (
    <>
      <Header active="upload" />
      <main className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
        <h1 className="font-serif text-2xl">Upload photos</h1>
        <p className="mt-1 text-sm text-muted">
          The date is read from each photo automatically. Pick a date only to override it.
        </p>

        <label className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded border-2 border-dashed border-line bg-white px-6 py-10 text-center hover:border-muted">
          <span className="font-medium">Choose photos</span>
          <span className="mt-1 text-sm text-muted">JPEG, PNG or WebP, up to 50 MB each</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
          />
        </label>

        {items.length > 0 && (
          <>
            <ul className="mt-6 divide-y divide-line border-y border-line">
              {items.map((it) => (
                <li key={it.key} className="flex gap-4 py-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.preview} alt="" className="h-20 w-20 shrink-0 rounded-sm object-cover" />
                  <div className="grid flex-1 gap-2 sm:grid-cols-[10rem_1fr]">
                    <input
                      type="date"
                      value={it.date}
                      disabled={it.status !== "ready" && it.status !== "error"}
                      onChange={(e) => patchItem(it.key, { date: e.target.value })}
                      className={input}
                      aria-label="Date (leave blank to use the photo's date)"
                      title="Leave blank to use the date the photo was taken"
                    />
                    <input
                      type="text"
                      value={it.caption}
                      placeholder="Caption (optional)"
                      disabled={it.status !== "ready" && it.status !== "error"}
                      onChange={(e) => patchItem(it.key, { caption: e.target.value })}
                      className={input}
                    />
                    <p className="text-xs text-muted sm:col-span-2">
                      {it.file.name}
                      {it.status === "uploading" && " · uploading…"}
                      {it.status === "done" && <span className="text-green-700"> · uploaded</span>}
                      {it.status === "error" && <span className="text-red-700"> · {it.error}</span>}
                    </p>
                  </div>
                  {it.status !== "uploading" && (
                    <button
                      type="button"
                      onClick={() => removeItem(it.key)}
                      className="self-start text-sm text-muted hover:text-foreground"
                      aria-label={`Remove ${it.file.name}`}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center gap-4">
              <button type="button" onClick={uploadAll} disabled={busy || pending === 0} className={button}>
                {busy ? "Uploading…" : `Upload ${pending} ${pending === 1 ? "photo" : "photos"}`}
              </button>
              {pending === 0 && (
                <button type="button" onClick={() => setItems([])} className="text-sm text-muted hover:text-foreground">
                  Clear list
                </button>
              )}
            </div>
          </>
        )}

        <h2 className="mt-16 font-serif text-xl">Photos on the site ({photos.length})</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {photos.map((p) => (
            <ManageRow key={`${p.id}-${p.date}-${p.caption}`} photo={p} onSave={savePhoto} onDelete={deletePhoto} />
          ))}
          {photos.length === 0 && <li className="py-6 text-sm text-muted">None yet.</li>}
        </ul>
      </main>
    </>
  );
}

function ManageRow({
  photo,
  onSave,
  onDelete,
}: {
  photo: Photo;
  onSave: (id: string, changes: { date?: string; caption?: string }) => void;
  onDelete: (id: string) => void;
}) {
  const [date, setDate] = useState(photo.date);
  const [caption, setCaption] = useState(photo.caption);
  const dirty = date !== photo.date || caption !== photo.caption;

  return (
    <li className="flex gap-4 py-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/img/thumb/${photo.file}`} alt="" className="h-16 w-16 shrink-0 rounded-sm object-cover" />
      <div className="grid flex-1 gap-2 sm:grid-cols-[10rem_1fr]">
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={input} aria-label="Date" />
        <input type="text" value={caption} placeholder="Caption" onChange={(e) => setCaption(e.target.value)} className={input} aria-label="Caption" />
      </div>
      <div className="flex flex-col items-end gap-1 text-sm">
        <button
          type="button"
          disabled={!dirty || !date}
          onClick={() => onSave(photo.id, { date, caption })}
          className="text-accent disabled:text-muted/50"
        >
          Save
        </button>
        <button type="button" onClick={() => onDelete(photo.id)} className="text-muted hover:text-red-700">
          Delete
        </button>
      </div>
    </li>
  );
}
