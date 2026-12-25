import Link from "next/link";

export default function Header({ active }: { active?: "photos" | "upload" }) {
  const link = (on: boolean) =>
    on ? "text-white" : "text-white/70 hover:text-white transition-colors";
  return (
    <header className="festive-header relative text-white">
      {/* Separate layer, so the snow falls between it and the text. */}
      <div className="absolute inset-0 -z-20 bg-pine" />
      <nav className="mx-auto flex max-w-6xl items-baseline justify-between px-5 py-6 sm:px-8">
        <Link href="/" className="font-serif text-2xl tracking-tight sm:text-3xl">
          Katie Garrett
          <span className="mt-0.5 block text-sm italic tracking-normal text-gold">Merry Christmas</span>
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
