import Link from "next/link";

export default function Header({ active }: { active?: "photos" | "upload" }) {
  const link = (on: boolean) =>
    on ? "text-foreground" : "text-muted hover:text-foreground transition-colors";
  return (
    <header className="border-b border-line">
      <nav className="mx-auto flex max-w-6xl items-baseline justify-between px-5 py-6 sm:px-8">
        <Link href="/" className="font-serif text-2xl tracking-tight sm:text-3xl">
          Katie Garrett
        </Link>
        <ul className="flex gap-6 text-sm">
          <li>
            <Link href="/" className={link(active === "photos")}>Photos</Link>
          </li>
          <li>
            <Link href="/upload" className={link(active === "upload")}>Upload</Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
