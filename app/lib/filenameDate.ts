/**
 * Finds the date a photo or video was taken in its file name, as YYYY-MM-DD, or null.
 *
 * Handles names cameras, phones and apps produce, e.g.
 *   IMG_20240704_153000.jpg, PXL_20231225_101112345.jpg, VID20240704153000.mp4,
 *   2024-07-04 15.30.00.jpg, Screenshot 2024-07-04 at 3.30.00 PM.png,
 *   WhatsApp Image 2024-07-04 at 15.30.00.jpeg, signal-2024-07-04-153000.jpg,
 *   FB_IMG_1720107000000.jpg (milliseconds since 1970), July 4, 2024.jpg, 07-04-2024.jpg.
 * Numeric day-first/month-first dates are read US-style (MM-DD-YYYY) unless only
 * day-first makes sense.
 */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function valid(y: number, m: number, d: number): string | null {
  if (y < 1990 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null; // e.g. Feb 30
  // Not in the future (one day of slack for time zones).
  if (date.getTime() > Date.now() + 86_400_000) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function monthIndex(word: string) {
  const i = MONTHS.indexOf(word.slice(0, 3).toLowerCase());
  return i === -1 ? 0 : i + 1;
}

export function dateFromFilename(fileName: string): string | null {
  const name = fileName.replace(/\.[a-z0-9]{2,5}$/i, "");
  let m: RegExpExecArray | null;

  // Year first: 2024-07-04, 2024_07_04, 2024.07.04, 20240704 (optionally followed by a time).
  const yearFirst = /(?<!\d)((?:19|20)\d\d)([-_. ]?)(\d\d)\2(\d\d)(?=\D|$|\d{4,9}(?!\d))/g;
  while ((m = yearFirst.exec(name))) {
    const found = valid(+m[1], +m[3], +m[4]);
    if (found) return found;
  }

  // Month name: "July 4, 2024", "Jul 4 2024", "4 July 2024", "04-Jul-2024".
  const monthWord = "(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
  const named = [
    new RegExp(`(?<![a-z])${monthWord}[ ._-]*(\\d{1,2})(?:st|nd|rd|th)?,?[ ._-]*((?:19|20)\\d\\d)(?!\\d)`, "i"),
    new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[ ._-]*${monthWord}[ ._,-]*((?:19|20)\\d\\d)(?!\\d)`, "i"),
  ];
  if ((m = named[0].exec(name))) {
    const found = valid(+m[3], monthIndex(m[1]), +m[2]);
    if (found) return found;
  }
  if ((m = named[1].exec(name))) {
    const found = valid(+m[3], monthIndex(m[2]), +m[1]);
    if (found) return found;
  }

  // Year last, separators required: 07-04-2024 (US), or 25.12.2024 when only day-first fits.
  const yearLast = /(?<!\d)(\d{1,2})([-_. ])(\d{1,2})\2((?:19|20)\d\d)(?!\d)/;
  if ((m = yearLast.exec(name))) {
    const found = valid(+m[4], +m[1], +m[3]) ?? valid(+m[4], +m[3], +m[1]);
    if (found) return found;
  }

  // Unix time in milliseconds (13 digits), e.g. FB_IMG_1720107000000; read in local time.
  if ((m = /(?<!\d)(1\d{12})(?!\d)/.exec(name))) {
    const d = new Date(+m[1]);
    const found = valid(d.getFullYear(), d.getMonth() + 1, d.getDate());
    if (found) return found;
  }

  return null;
}
