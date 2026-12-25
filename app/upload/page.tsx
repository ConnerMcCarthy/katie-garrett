"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Header from "@/app/components/Header";
import FixDates from "@/app/components/FixDates";
import type { Photo } from "@/app/lib/photos";
import { dateFromFilename } from "@/app/lib/filenameDate";

const KEY = "kg-upload-password";
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_MAX = 50 * 1024 * 1024;
const VIDEO_MAX = 2 * 1024 * 1024 * 1024;
const PARALLEL = 3;

type Item = {
  key: string;
  file: File;
  kind: "image" | "video";
  preview: string;
  date: string;
  /** Where the date came from, for the hint under the field. */
  dateSource: "name" | "manual" | "file" | null;
  caption: string;
  status: "ready" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
};

function localDate(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function kindOf(file: File): Item["kind"] | null {
  if (IMAGE_TYPES.includes(file.type)) return "image";
  if (file.type.startsWith("video/") || /\.(mov|mp4|m4v|webm|mkv|avi|3gp)$/i.test(file.name)) return "video";
  return null;
}

function sizeLabel(bytes: number) {
  return bytes >= 1024 * 1024 * 1024
    ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

/** XHR rather than fetch so large uploads can report progress. */
function send(
  url: string,
  body: XMLHttpRequestBodyInit,
  headers: Record<string, string>,
  onProgress: (fraction: number) => void
): Promise<{ status: number; data: { error?: string; photo?: Photo } }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
}

const input =
  "w-full rounded border border-line bg-white px-3 py-2 text-sm text-foreground placeholder:text-muted disabled:opacity-60";
const button =
  "rounded bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:bg-foreground/85 disabled:opacity-40";

export default function UploadPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [allDate, setAllDate] = useState("");
  const [allCaption, setAllCaption] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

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

  // While videos are converting, refresh the list so their status updates.
  const converting = photos.some((p) => p.kind === "video" && p.status === "processing");
  useEffect(() => {
    if (!converting) return;
    const t = setInterval(loadPhotos, 5000);
    return () => clearInterval(t);
  }, [converting, loadPhotos]);

  // Warn before leaving mid-upload.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  function addFiles(files: FileList | File[] | null) {
    if (!files) return;
    const next: Item[] = [];
    const bad: string[] = [];
    for (const file of Array.from(files)) {
      const kind = kindOf(file);
      if (!kind) bad.push(`${file.name}: not a supported photo or video (JPEG, PNG, WebP, or any common video)`);
      else if (kind === "image" && file.size > IMAGE_MAX) bad.push(`${file.name}: photos must be under 50 MB`);
      else if (kind === "video" && file.size > VIDEO_MAX) bad.push(`${file.name}: videos must be under 2 GB`);
      else {
        const fromName = dateFromFilename(file.name);
        next.push({
          key: crypto.randomUUID(),
          file,
          kind,
          preview: URL.createObjectURL(file),
          date: fromName ?? "",
          dateSource: fromName ? "name" : null,
          caption: "",
          status: "ready",
          progress: 0,
        });
      }
    }
    setRejected(bad);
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

  function applyToAll() {
    setItems((cur) =>
      cur.map((it) =>
        it.status === "done"
          ? it
          : {
              ...it,
              date: allDate || it.date,
              dateSource: allDate ? "manual" : it.dateSource,
              caption: allCaption || it.caption,
            }
      )
    );
  }

  async function uploadOne(it: Item) {
    patchItem(it.key, { status: "uploading", progress: 0, error: undefined });
    const onProgress = (f: number) => patchItem(it.key, { progress: f });
    const fallbackDate = localDate(it.file.lastModified);
    try {
      const { status, data } =
        it.kind === "video"
          ? await send(
              "/api/videos",
              it.file,
              {
                "x-upload-password": password,
                "Content-Type": it.file.type || "application/octet-stream",
                "x-date": it.date,
                "x-fallback-date": fallbackDate,
                "x-tz-offset": String(new Date().getTimezoneOffset()),
                "x-caption": encodeURIComponent(it.caption),
                "x-file-name": encodeURIComponent(it.file.name),
              },
              onProgress
            )
          : await send(
              "/api/photos",
              (() => {
                const form = new FormData();
                form.set("file", it.file);
                form.set("caption", it.caption);
                if (it.date) form.set("date", it.date);
                form.set("fallbackDate", fallbackDate);
                return form;
              })(),
              { "x-upload-password": password },
              onProgress
            );
      if (status >= 200 && status < 300 && data.photo) {
        patchItem(it.key, {
          status: "done",
          progress: 1,
          date: data.photo.date,
          dateSource: it.date ? it.dateSource : "file",
        });
      } else {
        patchItem(it.key, {
          status: "error",
          error: status === 413 ? "File too large" : data.error ?? "Upload failed",
        });
      }
    } catch {
      patchItem(it.key, { status: "error", error: "Network error" });
    }
  }

  async function uploadAll() {
    setBusy(true);
    const todo = itemsRef.current.filter((i) => i.status === "ready" || i.status === "error");
    let next = 0;
    const worker = async () => {
      while (next < todo.length) {
        const it = todo[next++];
        // Read the latest edits (date/caption) made before starting.
        const latest = itemsRef.current.find((i) => i.key === it.key);
        if (latest) await uploadOne(latest);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, todo.length) }, worker));
    setBusy(false);
    loadPhotos();
  }

  async function savePhoto(id: string, changes: { date?: string; caption?: string }) {
    const res = await fetch(`/api/photos/${id}`, {
      method: "PATCH",
      headers: { "x-upload-password": password, "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    if (res.ok) loadPhotos();
    else alert((await res.json().catch(() => ({}))).error ?? "Save failed");
  }

  async function deletePhoto(id: string) {
    if (!confirm("Delete this? This can't be undone.")) return;
    const res = await fetch(`/api/photos/${id}`, {
      method: "DELETE",
      headers: { "x-upload-password": password },
    });
    if (res.ok) setPhotos((cur) => cur.filter((p) => p.id !== id));
    else alert("Delete failed");
  }

  if (!authed) {
    return (
      <>
        <Header active="upload" />
        <main className="mx-auto max-w-sm px-5 py-20">
          <h1 className="font-serif text-2xl">Upload</h1>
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

  const pending = items.filter((i) => i.status === "ready" || i.status === "error").length;
  const locked = (it: Item) => it.status === "uploading" || it.status === "done";

  return (
    <>
      <Header active="upload" />
      <main className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
        <h1 className="font-serif text-2xl">Upload photos &amp; videos</h1>
        <p className="mt-1 text-sm text-muted">
          Each one is filed under its date: taken from the file name when it has one (like
          IMG_20240704_…), otherwise read from the photo itself. You can change any date before uploading.
        </p>

        <label
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
          className={`mt-6 flex cursor-pointer flex-col items-center justify-center rounded border-2 border-dashed px-6 py-12 text-center transition-colors ${
            dragging ? "border-accent bg-accent/5" : "border-line bg-white hover:border-muted"
          }`}
        >
          <span className="font-medium">Choose photos and videos</span>
          <span className="mt-1 text-sm text-muted">
            Select as many as you like, or drag them here. Photos up to 50 MB, videos up to 2 GB.
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,video/*"
            multiple
            className="sr-only"
            onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
          />
        </label>

        {rejected.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-red-700">
            {rejected.map((r) => <li key={r}>{r}</li>)}
          </ul>
        )}

        {items.length > 0 && (
          <>
            {items.length > 1 && pending > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-2 rounded border border-line bg-white p-3">
                <span className="text-sm text-muted">For all:</span>
                <input
                  type="date"
                  value={allDate}
                  onChange={(e) => setAllDate(e.target.value)}
                  className={`${input} w-40`}
                  aria-label="Date for all"
                />
                <input
                  type="text"
                  value={allCaption}
                  placeholder="Caption for all"
                  onChange={(e) => setAllCaption(e.target.value)}
                  className={`${input} min-w-40 flex-1`}
                />
                <button
                  type="button"
                  onClick={applyToAll}
                  disabled={busy || (!allDate && !allCaption)}
                  className="rounded border border-line px-3 py-2 text-sm hover:border-muted disabled:opacity-40"
                >
                  Apply
                </button>
              </div>
            )}

            <ul className="mt-4 divide-y divide-line border-y border-line">
              {items.map((it) => (
                <li key={it.key} className="flex gap-4 py-4">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-sm bg-line">
                    {it.kind === "video" ? (
                      <video src={it.preview} muted preload="metadata" className="h-full w-full object-cover" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.preview} alt="" className="h-full w-full object-cover" />
                    )}
                    {it.kind === "video" && (
                      <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] font-medium text-white">
                        VIDEO
                      </span>
                    )}
                  </div>
                  <div className="grid flex-1 gap-2 sm:grid-cols-[10rem_1fr]">
                    <input
                      type="date"
                      value={it.date}
                      disabled={locked(it)}
                      onChange={(e) =>
                        patchItem(it.key, { date: e.target.value, dateSource: e.target.value ? "manual" : null })
                      }
                      className={input}
                      aria-label="Date (leave blank to read it from the photo)"
                      title="Leave blank to read the date from the photo itself"
                    />
                    <input
                      type="text"
                      value={it.caption}
                      placeholder="Caption (optional)"
                      disabled={locked(it)}
                      onChange={(e) => patchItem(it.key, { caption: e.target.value })}
                      className={input}
                    />
                    <div className="text-xs text-muted sm:col-span-2">
                      {it.file.name} · {sizeLabel(it.file.size)}
                      {it.dateSource === "name" && " · date from file name"}
                      {it.dateSource === "file" && " · date read from the photo"}
                      {it.dateSource === null && it.status !== "done" && " · date will be read from the photo"}
                      {it.status === "uploading" && ` · uploading ${Math.round(it.progress * 100)}%`}
                      {it.status === "done" && (
                        <span className="text-green-700">
                          {it.kind === "video" ? " · uploaded, converting (shows on the site when done)" : " · uploaded"}
                        </span>
                      )}
                      {it.status === "error" && <span className="text-red-700"> · {it.error}</span>}
                      {it.status === "uploading" && (
                        <div className="mt-1.5 h-1 overflow-hidden rounded bg-line">
                          <div className="h-full bg-accent transition-all" style={{ width: `${it.progress * 100}%` }} />
                        </div>
                      )}
                    </div>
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
                {busy ? "Uploading…" : pending === 0 ? "All uploaded" : `Upload ${pending}`}
              </button>
              {!busy && items.some((i) => i.status === "done") && (
                <button
                  type="button"
                  onClick={() => setItems((cur) => cur.filter((i) => i.status !== "done"))}
                  className="text-sm text-muted hover:text-foreground"
                >
                  Clear uploaded
                </button>
              )}
            </div>
          </>
        )}

        <FixDates password={password} onApplied={loadPhotos} />

        <h2 className="mt-16 font-serif text-xl">On the site ({photos.length})</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {photos.map((p) => (
            <ManageRow
              key={`${p.id}-${p.date}-${p.caption}-${p.status}`}
              photo={p}
              onSave={savePhoto}
              onDelete={deletePhoto}
            />
          ))}
          {photos.length === 0 && <li className="py-6 text-sm text-muted">Nothing yet.</li>}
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
  const hasThumb = photo.kind !== "video" || photo.status === "ready";

  return (
    <li className="flex gap-4 py-3">
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-sm bg-line">
        {hasThumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/img/thumb/${photo.file}`} alt="" className="h-full w-full object-cover" />
        )}
        {photo.kind === "video" && (
          <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-medium text-white">
            VIDEO
          </span>
        )}
      </div>
      <div className="grid flex-1 gap-2 sm:grid-cols-[10rem_1fr]">
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={input} aria-label="Date" />
        <input type="text" value={caption} placeholder="Caption" onChange={(e) => setCaption(e.target.value)} className={input} aria-label="Caption" />
        {photo.status === "processing" && (
          <p className="text-xs text-muted sm:col-span-2">Converting video… it will appear on the site when finished.</p>
        )}
        {photo.status === "failed" && (
          <p className="text-xs text-red-700 sm:col-span-2">This video couldn&apos;t be converted. Delete it and try another file.</p>
        )}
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
