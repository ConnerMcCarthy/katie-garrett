"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Photo } from "@/app/lib/photos";

type LabeledPhoto = Photo & { label: string };

function formatDuration(seconds = 0) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function Gallery({ photos }: { photos: LabeledPhoto[] }) {
  const [open, setOpen] = useState<number | null>(null);

  const groups = useMemo(() => {
    const out: { date: string; label: string; items: { photo: LabeledPhoto; index: number }[] }[] = [];
    photos.forEach((photo, index) => {
      const last = out[out.length - 1];
      if (last && last.date === photo.date) last.items.push({ photo, index });
      else out.push({ date: photo.date, label: photo.label, items: [{ photo, index }] });
    });
    return out;
  }, [photos]);

  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (dir: 1 | -1) => setOpen((i) => (i === null ? i : (i + dir + photos.length) % photos.length)),
    [photos.length]
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      // Let arrow keys seek when the video player has focus.
      if (e.target instanceof HTMLVideoElement) return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close, step]);

  const current = open === null ? null : photos[open];

  return (
    <>
      {groups.map((group) => (
        <section key={group.date} className="pt-10 sm:pt-14">
          <h2 className="sticky top-0 z-10 -mx-5 mb-4 bg-background/90 px-5 py-3 backdrop-blur sm:-mx-8 sm:px-8">
            <time dateTime={group.date} className="font-serif text-xl tracking-tight sm:text-2xl">
              {group.label}
            </time>
            <span className="ml-3 text-sm text-muted">
              {group.items.length} {group.items.length === 1 ? "item" : "items"}
            </span>
          </h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
            {group.items.map(({ photo, index }) => (
              <li key={photo.id}>
                <button
                  type="button"
                  onClick={() => setOpen(index)}
                  className="group relative block w-full overflow-hidden rounded-sm bg-line"
                  aria-label={
                    photo.caption ||
                    `${photo.kind === "video" ? "Video" : "Photo"} from ${photo.label}`
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/img/thumb/${photo.file}`}
                    alt={photo.caption}
                    loading="lazy"
                    className="aspect-square w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                  {photo.kind === "video" && (
                    <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
                      <svg viewBox="0 0 10 12" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
                        <path d="M0 0l10 6-10 6z" />
                      </svg>
                      {formatDuration(photo.duration)}
                    </span>
                  )}
                </button>
                {photo.caption && (
                  <p className="mt-1.5 line-clamp-2 text-sm text-muted">{photo.caption}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {current && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#12100e]/95 text-white"
          role="dialog"
          aria-modal="true"
          aria-label={current.label}
          onClick={close}
        >
          <div className="flex items-center justify-between px-5 py-4 text-sm">
            <time dateTime={current.date} className="font-serif text-lg">
              {current.label}
            </time>
            <div className="flex items-center gap-2">
              <a
                href={
                  current.kind === "video"
                    ? `/api/video/${current.id}.mp4?download=1`
                    : `/api/img/full/${current.file}?download=1`
                }
                download
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-white/70 hover:text-white"
              >
                <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M8 2v8m0 0L4.5 6.5M8 10l3.5-3.5M2.5 13.5h11" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Download
              </a>
              <button type="button" onClick={close} className="px-2 py-1 text-white/70 hover:text-white">
                Close ✕
              </button>
            </div>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16">
            {current.kind === "video" ? (
              <video
                key={current.id}
                src={`/api/video/${current.id}.mp4`}
                poster={`/api/img/full/${current.file}`}
                width={current.width}
                height={current.height}
                controls
                autoPlay
                playsInline
                className="max-h-full max-w-full object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={current.id}
                src={`/api/img/full/${current.file}`}
                alt={current.caption}
                width={current.width}
                height={current.height}
                className="max-h-full max-w-full object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            )}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={(e) => { e.stopPropagation(); step(-1); }}
                  className="absolute left-1 top-1/2 -translate-y-1/2 p-3 text-3xl text-white/60 hover:text-white sm:left-4"
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={(e) => { e.stopPropagation(); step(1); }}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-3xl text-white/60 hover:text-white sm:right-4"
                >
                  ›
                </button>
              </>
            )}
          </div>
          <p className="min-h-14 px-5 py-4 text-center text-sm text-white/80">{current.caption}</p>
        </div>
      )}
    </>
  );
}
