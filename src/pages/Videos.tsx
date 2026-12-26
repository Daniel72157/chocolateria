import { useEffect, useRef } from 'react';
import { Clapperboard } from 'lucide-react';
import Seo from '../components/ui/Seo';
import Reveal from '../components/ui/Reveal';
import Skeleton from '../components/ui/Skeleton';
import PostCard from '../components/forum/PostCard';
import { usePostFeed } from '../hooks/usePosts';

/** Videos de la tienda: una columna centrada de publicaciones completas, como el blog, con el video grande.
 *  Se suben desde el panel (Videos). */
export default function Videos() {
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = usePostFeed('video');
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting && !isFetchingNextPage) void fetchNextPage(); }, { rootMargin: '400px' });
    io.observe(el); return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const videos = data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <Seo title="Videos" description="Videos de Chocolate Zurych: la tienda, el cacao y nuestra forma de hacer chocolate." path="/videos" />
      <Reveal as="section" className="wrap pb-8 pt-14 md:pt-20">
        <h1 className="t-display text-[clamp(2.6rem,6.5vw,6rem)]">Videos</h1>
        <p className="t-lead mt-5 max-w-[40ch] text-justify hyphens-auto">Conoce la tienda, el cacao y la forma en que hacemos nuestro chocolate.</p>
      </Reveal>

      <section aria-label="Videos de la tienda" className="wrap pb-24">
        <div className="mx-auto grid max-w-[960px] gap-6">
          {isLoading && [0, 1].map((i) => <Skeleton key={i} className="aspect-video" />)}
          {videos.map((v) => <Reveal key={v.id}><PostCard post={v} /></Reveal>)}
          {!isLoading && videos.length === 0 && (
            <div className="flex flex-col items-center gap-3 border-2 border-dashed border-tierra/40 bg-crema p-10 text-center text-tierra">
              <Clapperboard size={36} aria-hidden />
              <p className="font-display text-lg">Próximamente</p>
              <p className="t-small">Aquí compartiremos videos de la tienda.</p>
            </div>
          )}
          <div ref={sentinel} aria-hidden className="h-1" />
          {hasNextPage && (
            <button type="button" className="btn btn-soft justify-self-center" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>{isFetchingNextPage ? 'Cargando…' : 'Ver más videos'}</button>
          )}
        </div>
      </section>
    </>
  );
}
