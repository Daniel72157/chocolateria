import { PlayCircle } from 'lucide-react';
import { toEmbed } from '../../lib/video';

/** Reproduce el video de una publicación: <video> para archivos subidos, iframe para YouTube, Vimeo, Facebook o Drive.
 *  El reproductor de Drive pone una barra arriba que empuja la imagen hacia abajo: se le da un poco más de alto
 *  (16:9 + 48 px; en celulares angostos, hasta 270 px, porque ahí Drive ajusta el video al ancho) para que se vea completo. */
export default function VideoEmbed({ url, title }: { url: string; title: string }) {
  const e = toEmbed(url);
  const drive = e.kind === 'iframe' && e.src.startsWith('https://drive.google.com/');
  if (e.kind === 'link') {
    return (
      <a href={e.src} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-3 bg-ink p-8 font-semibold text-papel hover:bg-bosque">
        <PlayCircle size={28} aria-hidden /> Ver el video
      </a>
    );
  }
  return (
    <div className="w-full bg-ink [container-type:inline-size]">
    <div className={`w-full overflow-hidden ${drive ? 'h-[max(calc(56.25cqw_+_48px),min(74cqw,270px))]' : 'aspect-video'}`}>
      {e.kind === 'video'
        ? <video src={e.src} controls playsInline preload="metadata" className="h-full w-full" title={title} />
        : <iframe src={e.src} title={title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="h-full w-full border-0" />}
    </div>
    </div>
  );
}
