"use client";

import { useState } from "react";
import { dateFromFilename } from "@/app/lib/filenameDate";

type Match = { id: string; date: string; file: string; kind: "image" | "video" };

type Row = {
  key: string;
  file: File;
  nameDate: string | null;
  state: "waiting" | "checking" | "checked" | "error" | "applied";
  progress: number;
  matches: Match[];
  error?: string;
};

const PARALLEL = 3;

function pretty(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function matchFile(file: File, password: string, onProgress: (f: number) => void) {
  return new Promise<{ status: number; data: { matches?: Match[]; error?: string } }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/match");
    xhr.setRequestHeader("x-upload-password", password);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      resolve({ status: xhr.status, data });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(file);
  });
}

/** Re-select files already uploaded; their names' dates replace the dates on the site. */
export default function FixDates({ password, onApplied }: { password: string; onApplied: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [summary, setSummary] = useState("");

  const patch = (key: string, changes: Partial<Row>) =>
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...changes } : r)));

  async function check(files: FileList | null) {
    if (!files?.length) return;
    setSummary("");
    const added: Row[] = Array.from(files).map((file) => ({
      key: crypto.randomUUID(),
      file,
      nameDate: dateFromFilename(file.name),
      state: "waiting",
      progress: 0,
      matches: [],
    }));
    setRows(added);
    setBusy(true);
    let next = 0;
    const worker = async () => {
      while (next < added.length) {
        const row = added[next++];
        patch(row.key, { state: "checking" });
        try {
          const { status, data } = await matchFile(row.file, password, (f) => patch(row.key, { progress: f }));
          if (status === 200) patch(row.key, { state: "checked", matches: data.matches ?? [] });
          else patch(row.key, { state: "error", error: status === 413 ? "File too large" : data.error ?? "Check failed" });
        } catch {
          patch(row.key, { state: "error", error: "Network error" });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, added.length) }, worker));
    setBusy(false);
  }

  const changes = rows.flatMap((r) =>
    r.state === "checked" && r.nameDate
      ? r.matches.filter((m) => m.date !== r.nameDate).map((m) => ({ row: r, match: m }))
      : []
  );

  async function apply() {
    setApplying(true);
    let changed = 0;
    let failed = 0;
    for (const r of rows) {
      if (r.state !== "checked") continue;
      for (const m of r.matches) {
        // Always record the original file name; change the date only when the name has one.
        const body: { originalName: string; date?: string } = { originalName: r.file.name };
        if (r.nameDate && r.nameDate !== m.date) body.date = r.nameDate;
        const res = await fetch(`/api/photos/${m.id}`, {
          method: "PATCH",
          headers: { "x-upload-password": password, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }).catch(() => null);
        if (res?.ok) {
          if (body.date) changed++;
        } else failed++;
      }
      patch(r.key, { state: "applied" });
    }
    setApplying(false);
    setSummary(
      `Updated ${changed} ${changed === 1 ? "date" : "dates"}.` +
        (failed ? ` ${failed} couldn't be saved; try again.` : "")
    );
    onApplied();
  }

  const checked = rows.filter((r) => r.state === "checked" || r.state === "applied");
  const notOnSite = checked.filter((r) => r.matches.length === 0).length;
  const noNameDate = checked.filter((r) => r.matches.length > 0 && !r.nameDate).length;

  return (
    <section className="mt-16">
      <h2 className="font-serif text-xl">Fix dates from file names</h2>
      <p className="mt-1 text-sm text-muted">
        For photos already on the site: choose the same original files again. Each is matched to the one on
        the site and you&apos;ll see the date its name gives before anything changes. Nothing is uploaded twice.
      </p>
      <label className="mt-4 inline-block cursor-pointer rounded border border-line bg-white px-4 py-2 text-sm hover:border-muted">
        Choose the original files…
        <input
          type="file"
          multiple
          accept="image/*,video/*"
          className="sr-only"
          disabled={busy || applying}
          onChange={(e) => { check(e.target.files); e.target.value = ""; }}
        />
      </label>

      {rows.length > 0 && (
        <>
          <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
            {rows.map((r) => {
              const m = r.matches[0];
              return (
                <li key={r.key} className="flex items-center gap-3 py-2">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-sm bg-line">
                    {m && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/img/thumb/${m.file}`} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <span className="min-w-0 flex-1 truncate" title={r.file.name}>{r.file.name}</span>
                  <span className="shrink-0 text-right">
                    {r.state === "waiting" && <span className="text-muted">waiting</span>}
                    {r.state === "checking" && <span className="text-muted">checking {Math.round(r.progress * 100)}%</span>}
                    {r.state === "error" && <span className="text-red-700">{r.error}</span>}
                    {(r.state === "checked" || r.state === "applied") &&
                      (!m ? (
                        <span className="text-muted">not on the site</span>
                      ) : !r.nameDate ? (
                        <span className="text-muted">no date in name · stays {pretty(m.date)}</span>
                      ) : m.date === r.nameDate ? (
                        <span className="text-muted">{pretty(m.date)} · already right</span>
                      ) : r.state === "applied" ? (
                        <span className="text-green-700">{pretty(r.nameDate)} · updated</span>
                      ) : (
                        <span>
                          <span className="text-muted line-through">{pretty(m.date)}</span>{" "}
                          → <span className="font-medium">{pretty(r.nameDate)}</span>
                        </span>
                      ))}
                    {r.matches.length > 1 && (
                      <span className="block text-xs text-accent">on the site {r.matches.length} times</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
            {!busy && rows.some((r) => r.state === "checked") && (
              <button
                type="button"
                onClick={apply}
                disabled={applying}
                className="rounded bg-foreground px-4 py-2 font-medium text-background transition hover:bg-foreground/85 disabled:opacity-40"
              >
                {applying
                  ? "Saving…"
                  : changes.length
                    ? `Apply ${changes.length} date ${changes.length === 1 ? "change" : "changes"}`
                    : "Save file names (no date changes)"}
              </button>
            )}
            {busy && <span className="text-muted">Checking files…</span>}
            {summary && <span className="text-green-700">{summary}</span>}
            {!busy && (notOnSite > 0 || noNameDate > 0) && (
              <span className="text-muted">
                {notOnSite > 0 && `${notOnSite} not on the site. `}
                {noNameDate > 0 && `${noNameDate} with no date in the name keep their current date.`}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
