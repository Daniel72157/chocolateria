import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Film, Loader2, RefreshCw, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import Modal from '../../components/ui/Modal';
import { api, ApiError } from '../../lib/api';
import { dateShort } from '../../lib/format';
import type { DriveKind } from '../../../shared/schemas';
import type { DriveVideo } from '../../../shared/types';

const duration = (ms: number | null) => {
  if (!ms) return null;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Ventana del panel con los videos de la carpeta de Google Drive de ese tipo (videos o entrevistas) configurada en Ajustes. */
export default function DrivePicker({ kind, open, onClose, onPick, selectedId }: {
  kind: DriveKind; open: boolean; onClose: () => void; onPick: (v: DriveVideo) => void; selectedId: string | null;
}) {
  const [q, setQ] = useState('');
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['admin', 'drive-videos', kind],
    queryFn: () => api<DriveVideo[]>(`/admin/drive/videos?kind=${kind}`),
    enabled: open, retry: false, staleTime: 30_000,
  });
  const needle = q.trim().toLowerCase();
  const list = (data ?? []).filter((v) => !needle || v.name.toLowerCase().includes(needle));
  const noFolder = error instanceof ApiError && error.code === 'drive_no_folder';

  return (
    <Modal open={open} onClose={onClose} label="Elegir un video de Google Drive" className="!max-w-4xl p-6 sm:p-8">
      <h2 className="t-h3 mb-1 pr-12 font-display text-3xl">{kind === 'video' ? 'Videos' : 'Entrevistas'} en Google Drive</h2>
      <p className="t-small mb-5 text-tierra">Sube el video a la carpeta de {kind === 'video' ? 'videos' : 'entrevistas'} en Drive y luego elígelo aquí. Los más recientes salen primero.</p>
      <div className="mb-5 flex gap-2">
        <label htmlFor="dq" className="sr-only">Buscar por nombre</label>
        <div className="relative flex-1">
          <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-tierra" />
          <input id="dq" data-autofocus type="search" className="field !bg-crema !pl-11" placeholder="Buscar por nombre" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button type="button" className="btn btn-soft" onClick={() => void refetch()} disabled={isFetching} aria-label="Actualizar la lista">
          <RefreshCw size={18} aria-hidden className={isFetching ? 'animate-spin' : ''} /><span className="hidden sm:inline">Actualizar</span>
        </button>
      </div>

      {isLoading ? (
        <p role="status" className="flex items-center gap-3 bg-crema p-6 font-semibold"><Loader2 className="animate-spin" size={20} aria-hidden /> Buscando videos en Drive…</p>
      ) : error ? (
        <div role="alert" className="grid gap-3 bg-crema p-6">
          <p className="font-semibold">{error instanceof Error ? error.message : 'No se pudo leer la carpeta de Drive'}</p>
          {noFolder && <Link to="/admin/ajustes" className="btn btn-primary btn-sm justify-self-start" onClick={onClose}>Ir a Ajustes</Link>}
        </div>
      ) : list.length === 0 ? (
        <p className="bg-crema p-6 text-tierra">{needle ? 'Ningún video coincide con la búsqueda.' : 'La carpeta no tiene videos todavía. Sube uno a Drive y pulsa Actualizar.'}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {list.map((v) => {
            const d = duration(v.durationMs);
            const on = v.id === selectedId;
            return (
              <li key={v.id}>
                <button type="button" onClick={() => onPick(v)} aria-pressed={on}
                  className={`group block w-full bg-crema text-left transition hover:bg-arena ${on ? 'outline outline-4 outline-bosque' : ''}`}>
                  <span className="relative block aspect-video overflow-hidden bg-ink">
                    <span className="absolute inset-0 flex items-center justify-center text-papel/60"><Film size={32} aria-hidden /></span>
                    <img src={v.thumbnail} alt="" width={480} height={270} loading="lazy" referrerPolicy="no-referrer"
                      className="relative h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    {d && <span className="num absolute bottom-2 right-2 bg-ink/80 px-2 py-0.5 text-sm text-papel">{d}</span>}
                  </span>
                  <span className="block p-3">
                    <span className="line-clamp-2 font-semibold leading-snug">{v.name}</span>
                    <span className="t-small text-tierra">{dateShort(v.createdTime)}{on ? ' · Elegido' : ''}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
