import Header from "@/app/components/Header";
import Gallery from "@/app/components/Gallery";
import { formatDate, getPhotos, isVisible, sortPhotos } from "@/app/lib/photos";

export const dynamic = "force-dynamic";

export default async function Home() {
  const photos = sortPhotos((await getPhotos()).filter(isVisible)).map((p) => ({ ...p, label: formatDate(p.date) }));

  return (
    <>
      <Header active="photos" />
      <main className="mx-auto max-w-6xl px-5 pb-24 sm:px-8">
        {photos.length === 0 ? (
          <p className="py-32 text-center font-serif text-lg text-muted">Nothing here yet.</p>
        ) : (
          <Gallery photos={photos} />
        )}
      </main>
    </>
  );
}
