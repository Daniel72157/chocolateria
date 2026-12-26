import { Link } from 'react-router-dom';
import { Clapperboard, MessageCircle } from 'lucide-react';
import Seo from '../components/ui/Seo';
import Reveal from '../components/ui/Reveal';
import Skeleton from '../components/ui/Skeleton';
import VideoEmbed from '../components/forum/VideoEmbed';
import { usePostFeed } from '../hooks/usePosts';
import { ago } from '../lib/format';

/** Videos de la tienda: cuadrícula donde cada video se reproduce en su tarjeta. Se suben desde el panel (Videos). */
export default function Videos() {
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = usePostFeed('video');
  const videos = data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <Seo title="Videos" description="Videos de Chocolate Zurych: la tienda, el cacao y nuestra forma de hacer chocolate." path="/videos" />
      <Reveal as="section" className="wrap pb-8 pt-14 md:pt-20">
        <h1 className="t-display text-[clamp(2.6rem,6.5vw,6rem)]">Videos</h1>
        <p className="t-lead mt-5 max-w-[40ch] text-justify hyphens-auto">Conoce la tienda, el cacao y la forma en que hacemos nuestro chocolate.</p>
      </Reveal>

      <section aria-label="Videos de la tienda" className="wrap pb-24">
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading && [0, 1, 2].map((i) => <li key={i}><Skeleton className="aspect-video" /></li>)}
          {videos.map((v, i) => (
            <Reveal as="li" key={v.id} delay={(i % 3) * 0.07}>
              <article className="paper flex h-full flex-col">
                {v.video_url && <VideoEmbed url={v.video_url} title={v.title ?? 'Video'} />}
                <div className="flex flex-1 flex-col p-5">
                  {v.title && <h2 className="font-display text-xl font-semibold leading-tight">{v.title}</h2>}
                  {v.body && <p className="mt-2 line-clamp-3">{v.body}</p>}
                  <p className="t-small mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-tierra">
                    <time dateTime={v.created_at}>{ago(v.created_at)}</time>
                    <Link to={`/blog/${v.id}`} className="inline-flex min-h-[44px] items-center gap-2 font-bold text-ink underline">
                      <MessageCircle size={16} aria-hidden /> {v.commentCount ? `${v.commentCount} comentarios` : 'Comentar'}
                    </Link>
                  </p>
                </div>
              </article>
            </Reveal>
          ))}
          {!isLoading && videos.length === 0 && (
            <li className="flex flex-col items-center gap-3 border-2 border-dashed border-tierra/40 bg-crema p-10 text-center text-tierra sm:col-span-2 lg:col-span-3">
              <Clapperboard size={36} aria-hidden />
              <p className="font-display text-lg">Próximamente</p>
              <p className="t-small">Aquí compartiremos videos de la tienda.</p>
            </li>
          )}
        </ul>
        {hasNextPage && (
          <div className="mt-10 text-center">
            <button type="button" className="btn btn-soft" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>{isFetchingNextPage ? 'Cargando…' : 'Ver más videos'}</button>
          </div>
        )}
      </section>
    </>
  );
}
