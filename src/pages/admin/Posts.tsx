import { Link } from 'react-router-dom';
import { Plus, Pin, PlayCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { useAdminGet, useAdminMutation, json, confirmDelete } from '../../hooks/useAdmin';
import { ago } from '../../lib/format';
import Badge from '../../components/ui/Badge';
import type { Post } from '../../../shared/types';
import type { PostKind } from '../../../shared/schemas';
import { KIND_UI } from './postKinds';

type Row = Post & { reactionCount: number; pendingCount: number };

/** Lista del blog, de entrevistas o de videos (misma tabla, distinto `kind`). */
export default function Posts({ kind = 'publicacion' }: { kind?: PostKind }) {
  const ui = KIND_UI[kind];
  const base = ui.base;
  const { data } = useAdminGet<Row[]>(['posts', kind], `/admin/posts?kind=${kind}`);
  const del = useAdminMutation((id: string) => api(`/admin/posts/${id}`, json('DELETE')), { invalidate: [['admin', 'posts'], ['posts'], ['posts-latest']], ok: ui.deleted });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-h2 text-4xl">{ui.list}</h1>
        <Link to={ui.newPath} className="btn btn-primary"><Plus size={18} aria-hidden /> {ui.newLabel}</Link>
      </div>
      <ul className="mt-6 grid gap-3">
        {data?.length === 0 && <li>{ui.empty}</li>}
        {data?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-4 bg-crema p-4">
            {p.post_media[0] ? <img src={p.post_media[0].url} alt="" width={64} height={80} className="h-20 w-16 bg-arena object-cover" />
              : <span className="flex h-20 w-16 items-center justify-center bg-arena text-tierra" aria-hidden>{p.video_url && <PlayCircle />}</span>}
            <div className="min-w-[200px] flex-1">
              {p.title && <p className="font-bold">{p.title}</p>}
              <p className="line-clamp-2">{p.body ?? (p.video_url ? '(Video)' : '(Solo imágenes)')}</p>
              <p className="t-small mt-1 flex flex-wrap items-center gap-2 text-tierra">{ago(p.created_at)} · <span className="num">{p.reactionCount} reacciones · {p.commentCount} comentarios{p.pendingCount ? ` · ${p.pendingCount} pendientes` : ''}</span></p>
            </div>
            <span className="flex gap-2">{p.is_pinned && <Badge tone="gold"><Pin size={12} className="mr-1" aria-hidden />Fijado</Badge>}<Badge tone={p.is_published ? 'sage' : 'light'}>{p.is_published ? 'Publicado' : 'Borrador'}</Badge></span>
            <span className="flex gap-2"><Link to={`${base}/${p.id}`} className="btn btn-soft btn-sm">Editar</Link><button className="btn btn-danger btn-sm" onClick={() => confirmDelete(ui.one) && del.mutate(p.id)}>Eliminar</button></span>
          </li>
        ))}
      </ul>
    </>
  );
}
