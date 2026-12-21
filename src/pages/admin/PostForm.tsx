import { useEffect, useRef, useState } from 'react';
import { Film, Loader2, Trash2, Upload } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAdminGet, useAdminMutation, json } from '../../hooks/useAdmin';
import { MAX_VIDEO_MB, postInput, VIDEO_TYPES } from '../../../shared/schemas';
import { uploadVideo } from '../../lib/upload';
import { checkVideo } from '../../lib/video';
import ImageList, { type Img } from '../../components/ui/ImageList';
import ImageGallery from '../../components/forum/ImageGallery';
import Linkified from '../../components/forum/Linkified';
import VideoEmbed from '../../components/forum/VideoEmbed';
import { useSettings } from '../../hooks/useProducts';
import { toast } from '../../store/toast';

type Row = { id: string; kind?: 'publicacion' | 'entrevista'; title: string | null; video_url: string | null; video_path: string | null; body: string | null; is_published: boolean; is_pinned: boolean; allow_comments: boolean; post_media: (Img & { sort_order: number })[] };
const MAX = 5000;

type VideoValue = { source: 'link' | 'file'; url: string; path: string | null };

/** Video de la entrevista: un enlace (YouTube, Vimeo…) o un archivo que se sube a Storage y se reproduce en la página.
 *  `savedPath` es el archivo que ya está guardado: ese lo borra el backend al guardar; los subidos y descartados aquí se borran al momento. */
function VideoField({ value, onChange, folder, savedPath, onBusy }: {
  value: VideoValue; onChange: (v: VideoValue) => void; folder: string; savedPath: string | null; onBusy: (b: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const discard = (path: string | null) => {
    if (path && path !== savedPath) api('/admin/uploads', json('DELETE', { bucket: 'videos', path })).catch(() => undefined);
  };
  const setSource = (source: VideoValue['source']) => {
    if (source === value.source) return;
    discard(value.path);
    onChange({ source, url: '', path: null });
  };
  const pick = async (file: File | undefined) => {
    if (!file) return;
    const err = checkVideo(file);
    if (err) return toast.error(err);
    setBusy(true); onBusy(true);
    try {
      const up = await uploadVideo(folder, file);
      discard(value.path);
      onChange({ source: 'file', url: up.url, path: up.path });
      toast.ok('Video subido. Recuerda guardar la entrevista.');
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : 'No se pudo subir el video');
    } finally {
      setBusy(false); onBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <fieldset>
      <legend className="label">Video (opcional)</legend>
      <div role="radiogroup" aria-label="Origen del video" className="mb-3 flex flex-wrap gap-2">
        {([['link', 'Enlace'], ['file', 'Subir archivo']] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={value.source === k} disabled={busy} onClick={() => setSource(k)}
            className={`rounded-full px-5 py-2 font-semibold transition ${value.source === k ? 'bg-bosque text-papel' : 'bg-crema hover:bg-arena'}`}>{l}</button>
        ))}
      </div>
      {value.source === 'link' ? (
        <>
          <label htmlFor="pv" className="sr-only">Enlace del video</label>
          <input id="pv" type="url" inputMode="url" className="field !bg-crema" value={value.url} onChange={(e) => onChange({ source: 'link', url: e.target.value, path: null })} placeholder="https://www.youtube.com/watch?v=…" />
          <p className="t-small mt-1 text-tierra">YouTube, Vimeo, Facebook o Google Drive (compartido como «Cualquier persona con el enlace»).</p>
        </>
      ) : (
        <>
          <input ref={input} type="file" accept={VIDEO_TYPES.join(',')} className="sr-only" id="pvf" onChange={(e) => void pick(e.target.files?.[0])} />
          {busy ? (
            <p role="status" className="flex items-center gap-3 bg-crema p-4 font-semibold"><Loader2 className="animate-spin" size={20} aria-hidden /> Subiendo video… no cierres esta página.</p>
          ) : value.path ? (
            <div className="flex flex-wrap items-center gap-3 bg-crema p-4">
              <Film size={20} aria-hidden /><span className="flex-1 font-semibold">Video subido</span>
              <label htmlFor="pvf" className="btn btn-soft btn-sm cursor-pointer"><Upload size={16} aria-hidden /> Reemplazar</label>
              <button type="button" className="btn btn-light btn-sm" onClick={() => { discard(value.path); onChange({ source: 'file', url: '', path: null }); }}><Trash2 size={16} aria-hidden /> Quitar</button>
            </div>
          ) : (
            <label htmlFor="pvf" className="flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed border-tierra/40 bg-crema p-6 text-center hover:bg-arena">
              <Upload size={28} aria-hidden /><span className="font-semibold">Elegir un video</span>
              <span className="t-small text-tierra">MP4, WebM o MOV · máximo {MAX_VIDEO_MB} MB. MP4 es el que mejor se ve en todos los celulares.</span>
            </label>
          )}
        </>
      )}
    </fieldset>
  );
}

/** Formulario del blog y de entrevistas: texto, fotos y (en entrevistas) título y video. */
export default function PostForm({ kind: routeKind = 'publicacion' }: { kind?: 'publicacion' | 'entrevista' }) {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: s } = useSettings();
  const { data: ex } = useAdminGet<Row>(['post', id], `/admin/posts/${id}`, !!id);
  // Al editar, manda el tipo guardado (por si se abrió desde la sección equivocada).
  const kind = ex?.kind ?? routeKind;
  const interview = kind === 'entrevista';
  const base = interview ? '/admin/entrevistas' : '/admin/publicaciones';
  const [title, setTitle] = useState('');
  const [video, setVideo] = useState<VideoValue>({ source: 'link', url: '', path: null });
  const [uploading, setUploading] = useState(false);
  const [body, setBody] = useState('');
  const [media, setMedia] = useState<Img[]>([]);
  const [pin, setPin] = useState(false);
  const [comments, setComments] = useState(true);
  const [draft, setDraft] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (ex) { setTitle(ex.title ?? ''); setVideo({ source: ex.video_path ? 'file' : 'link', url: ex.video_url ?? '', path: ex.video_path ?? null }); setBody(ex.body ?? ''); setMedia(ex.post_media.map((m) => ({ url: m.url, path: m.path, width: m.width, height: m.height }))); setPin(ex.is_pinned); setComments(ex.allow_comments); setDraft(!ex.is_published); } }, [ex]);
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [dirty]);

  const save = useAdminMutation((p: unknown) => (id ? api(`/admin/posts/${id}`, json('PUT', p)) : api('/admin/posts', json('POST', p))),
    { invalidate: [['admin', 'posts'], ['posts'], ['posts-latest'], ['post']], ok: interview ? 'Entrevista guardada' : 'Publicación guardada', onDone: () => { setDirty(false); setTimeout(() => nav(base), 0); } });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return toast.error('Espera a que termine de subir el video');
    const r = postInput.safeParse({
      kind, title: interview ? title : undefined, videoUrl: interview ? video.url : undefined,
      videoPath: interview && video.source === 'file' ? video.path : null,
      body, isPublished: !draft, isPinned: pin, allowComments: comments, media: media.map(({ url, path, width, height }) => ({ url, path, width, height })),
    });
    if (!r.success) return toast.error(r.error.issues[0].message);
    save.mutate(r.data);
  };
  const touch = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setDirty(true); };
  const validVideo = /^https?:\/\/\S+\.\S+/.test(video.url.trim());

  return (
    <form onSubmit={submit} className="grid max-w-5xl gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-5">
        <h1 className="t-h2 text-4xl">{interview ? (id ? 'Editar entrevista' : 'Nueva entrevista') : (id ? 'Editar entrada' : 'Nueva entrada')}</h1>
        {interview && <>
          <div><label htmlFor="pt" className="label">Título</label>
            <input id="pt" className="field !bg-crema" maxLength={160} value={title} onChange={(e) => touch(setTitle)(e.target.value)} placeholder="Ej.: Entrevista en Caracol Radio" /></div>
          <VideoField value={video} onChange={touch(setVideo)} folder={id ?? 'tmp'} savedPath={ex?.video_path ?? null} onBusy={setUploading} />
        </>}
        <div><label htmlFor="pb" className="label">{interview ? 'Texto de la entrevista' : '¿Qué quieres contar?'}</label>
          <textarea id="pb" className="field !min-h-[180px] !bg-crema" maxLength={MAX} value={body} onChange={(e) => { touch(setBody)(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${e.target.scrollHeight}px`; }} />
          <p className="num t-small mt-1 text-right">{body.length}/{MAX}</p></div>
        <div><p className="label">Fotos (hasta 10)</p><ImageList bucket="posts" folder={id ?? 'tmp'} max={10} value={media} onChange={touch(setMedia)} /></div>
        <fieldset className="grid gap-3 bg-crema p-4"><legend className="sr-only">Opciones</legend>
          {([['Fijar arriba', pin, setPin], ['Permitir comentarios', comments, setComments], ['Guardar como borrador', draft, setDraft]] as const).map(([l, v, set]) => (
            <label key={l} className="flex items-center gap-3"><input type="checkbox" className="h-6 w-6 accent-bosque" checked={v} onChange={(e) => touch(set)(e.target.checked)} />{l}</label>
          ))}
        </fieldset>
        <div className="flex gap-3"><button type="submit" className="btn btn-primary" disabled={save.isPending || uploading}>{draft ? 'Guardar borrador' : 'Publicar'}</button><Link to={base} className="btn btn-light">Cancelar</Link></div>
      </div>
      <aside aria-label="Vista previa" className="lg:sticky lg:top-6 lg:self-start">
        <p className="label">{interview ? 'Así se verá en Entrevistas' : 'Así se verá en el blog'}</p>
        <div className="paper bg-crema p-5">
          <p className="font-bold">{s?.store_name}</p><p className="t-small mb-3 text-tierra">hace un momento</p>
          {interview && title && <p className="mb-3 font-display text-xl font-semibold leading-tight">{title}</p>}
          {interview && validVideo && <div className="mb-3"><VideoEmbed url={video.url} title={title || 'Video'} /></div>}
          {body && <p className="mb-3"><Linkified text={body} /></p>}
          <ImageGallery media={media.map((m, i) => ({ url: m.url, width: m.width ?? null, height: m.height ?? null, sort_order: i }))} />
          {!body && media.length === 0 && !validVideo && <p className="text-tierra">{interview ? 'Escribe el texto, pega un video o agrega fotos para ver la vista previa.' : 'Escribe algo o agrega fotos para ver la vista previa.'}</p>}
        </div>
      </aside>
    </form>
  );
}
