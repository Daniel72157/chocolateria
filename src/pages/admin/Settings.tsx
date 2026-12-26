import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CloudUpload, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAdminGet, useAdminMutation, json } from '../../hooks/useAdmin';
import { useAbout, useSettings } from '../../hooks/useProducts';
import { driveFolderInput, settingsInput } from '../../../shared/schemas';
import ImageList from '../../components/ui/ImageList';
import { toast } from '../../store/toast';
import type { DriveStatus, OpeningHour } from '../../../shared/types';

type AboutRow = { id?: string; title: string; body: string; imageUrl: string };

function HoursEditor({ id, hours, setHours }: { id: string; hours: OpeningHour[]; setHours: (h: OpeningHour[]) => void }) {
  return (
    <div className="grid gap-3 sm:col-span-2">
      <p className="label">Horarios</p>
      {hours.map((h, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <input aria-label={`Días ${i + 1}`} id={`${id}-d${i}`} className="field !bg-papel" placeholder="Lunes a viernes" value={h.day} onChange={(e) => setHours(hours.map((x, k) => (k === i ? { ...x, day: e.target.value } : x)))} />
          <input aria-label={`Horas ${i + 1}`} className="field !bg-papel" placeholder="8:00 a. m. – 7:00 p. m." value={h.hours} onChange={(e) => setHours(hours.map((x, k) => (k === i ? { ...x, hours: e.target.value } : x)))} />
          <button type="button" aria-label="Quitar horario" onClick={() => setHours(hours.filter((_, k) => k !== i))} className="flex h-11 w-11 items-center justify-center rounded-full bg-papel text-rojo"><Trash2 size={18} /></button>
        </div>
      ))}
      <button type="button" className="btn btn-soft btn-sm justify-self-start" onClick={() => setHours([...hours, { day: '', hours: '' }])}><Plus size={16} aria-hidden /> Agregar horario</button>
    </div>
  );
}

/** Carpetas de Google Drive de donde salen los videos del botón «Elegir de Drive»: una para Videos y otra para Entrevistas
 *  (no son públicas: se guardan en admin_settings). */
function DriveFolder() {
  const { data } = useAdminGet<DriveStatus>(['drive-folder'], '/admin/drive/folder');
  const [folders, setFolders] = useState({ video: '', entrevista: '' });
  useEffect(() => { if (data) setFolders({ video: data.video, entrevista: data.entrevista }); }, [data]);
  // Resultado de la conexión con Google (vuelve a /admin/ajustes?drive=ok|cancelado|error).
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const r = params.get('drive');
    if (!r) return;
    if (r === 'ok') toast.ok('Google Drive conectado. Ya puedes subir videos desde el panel.');
    else if (r === 'cancelado') toast.error('Cancelaste la conexión con Google Drive');
    else toast.error('No se pudo conectar Google Drive. Intenta de nuevo.');
    setParams({}, { replace: true });
  }, [params, setParams]);
  const connect = useAdminMutation(async () => { window.location.href = (await api<{ url: string }>('/admin/drive/oauth/start', json('POST', {}))).url; });
  const disconnect = useAdminMutation(() => api('/admin/drive/oauth', json('DELETE')), { invalidate: [['admin', 'drive-folder']], ok: 'Google Drive desconectado' });
  const save = useAdminMutation((p: unknown) => api('/admin/drive/folder', json('PUT', p)), { invalidate: [['admin', 'drive-folder'], ['admin', 'drive-videos']], ok: 'Carpetas de Drive guardadas' });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = driveFolderInput.safeParse(folders);
    if (!r.success) return toast.error(r.error.issues[0].message);
    save.mutate(r.data);
  };
  return (
    <form onSubmit={submit} aria-labelledby="dv" className="grid gap-4 bg-crema p-5">
      <h2 id="dv" className="font-display text-2xl">Videos de Google Drive</h2>
      <p className="t-small">De estas carpetas salen los videos del botón «Elegir de Drive». Comparte cada una como <strong>«Cualquier persona con el enlace»</strong> (Lector) y guarda en ellas solo videos que puedan ser públicos.</p>
      {([['video', 'Carpeta de la página Videos'], ['entrevista', 'Carpeta de Entrevistas']] as const).map(([k, l]) => (
        <div key={k}><label className="label" htmlFor={`s-drive-${k}`}>{l}</label>
          <input id={`s-drive-${k}`} type="url" inputMode="url" className="field !bg-papel" placeholder="https://drive.google.com/drive/folders/…" value={folders[k]} onChange={(e) => setFolders({ ...folders, [k]: e.target.value })} /></div>
      ))}
      {data && !data.keyConfigured && <p role="note" className="t-small font-semibold text-rojo">Falta la clave de Google en el servidor (variable GOOGLE_API_KEY). Sin ella no se pueden listar los videos.</p>}
      <div className="grid gap-3 bg-papel p-4">
        <p className="font-semibold">Subir videos a Drive desde el panel</p>
        {data && !data.oauthConfigured ? (
          <p className="t-small text-rojo">Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor.</p>
        ) : data?.connected ? (
          <>
            <p className="t-small">Conectado{data.email ? <> con <strong>{data.email}</strong></> : null}. Los videos se suben a las carpetas de arriba.</p>
            <button type="button" className="btn btn-light btn-sm justify-self-start" disabled={disconnect.isPending}
              onClick={() => { if (window.confirm('¿Desconectar Google Drive? Los videos ya subidos siguen en Drive y en la página.')) disconnect.mutate(); }}>Desconectar</button>
          </>
        ) : (
          <>
            <p className="t-small">Inicia sesión con la cuenta de Google donde quieres guardar los videos. La página crea dos carpetas en ese Drive, «Página web · Videos» y «Página web · Entrevistas», compartidas como Lector, y las pone arriba. Solo en esas carpetas se puede subir desde el panel (ahí también puedes subir a mano desde Drive).</p>
            <button type="button" className="btn btn-primary btn-sm justify-self-start" disabled={connect.isPending || !data} onClick={() => connect.mutate()}><CloudUpload size={16} aria-hidden /> Conectar Google Drive</button>
          </>
        )}
      </div>
      <button type="submit" className="btn btn-primary justify-self-start" disabled={save.isPending}>Guardar carpetas</button>
    </form>
  );
}

export default function Settings() {
  const { data: s } = useSettings();
  const { data: about } = useAbout();
  const [f, setF] = useState({ storeName: '', whatsappNumber: '', email: '', deliveryFee: 0, freeDeliveryFrom: '' as string | number, address: '', instagramUrl: '', facebookUrl: '', tiktokUrl: '', orderMessageFooter: '', plantWhatsappNumber: '', plantEmail: '', plantAddress: '', plantInstagramUrl: '', plantFacebookUrl: '', plantTiktokUrl: '' });
  const [hours, setHours] = useState<OpeningHour[]>([]);
  const [plantHours, setPlantHours] = useState<OpeningHour[]>([]);
  const [blocks, setBlocks] = useState<AboutRow[]>([]);
  useEffect(() => { if (s) { setF({ storeName: s.store_name, whatsappNumber: s.whatsapp_number, email: s.email ?? '', deliveryFee: s.delivery_fee, freeDeliveryFrom: s.free_delivery_from ?? '', address: s.address ?? '', instagramUrl: s.instagram_url ?? '', facebookUrl: s.facebook_url ?? '', tiktokUrl: s.tiktok_url ?? '', orderMessageFooter: s.order_message_footer ?? '', plantWhatsappNumber: s.plant_whatsapp_number ?? '', plantEmail: s.plant_email ?? '', plantAddress: s.plant_address ?? '', plantInstagramUrl: s.plant_instagram_url ?? '', plantFacebookUrl: s.plant_facebook_url ?? '', plantTiktokUrl: s.plant_tiktok_url ?? '' }); setHours(s.opening_hours); setPlantHours(s.plant_opening_hours ?? []); } }, [s]);
  useEffect(() => { if (about) setBlocks(about.map((b) => ({ id: b.id, title: b.title, body: b.body, imageUrl: b.image_url ?? '' }))); }, [about]);

  const saveS = useAdminMutation((p: unknown) => api('/admin/settings', json('PUT', p)), { invalidate: [['settings']], ok: 'Ajustes guardados' });
  const saveA = useAdminMutation((p: unknown) => api('/admin/about', json('PUT', p)), { invalidate: [['about']], ok: 'Quiénes somos (Inicio) guardada' });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = settingsInput.safeParse({ ...f, freeDeliveryFrom: f.freeDeliveryFrom === '' ? null : Number(f.freeDeliveryFrom), deliveryFee: Number(f.deliveryFee), openingHours: hours, plantOpeningHours: plantHours, mapsEmbedUrl: null });
    if (!r.success) return toast.error(r.error.issues[0].message);
    saveS.mutate(r.data);
  };
  const T = (k: keyof typeof f, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className="label" htmlFor={`s-${k}`}>{label}</label><input id={`s-${k}`} className="field !bg-papel" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></div>
  );
  return (
    <div className="grid max-w-4xl gap-10">
      <form onSubmit={submit} className="grid gap-5">
        <h1 className="t-h2 text-4xl">Ajustes de la tienda</h1>
        <fieldset className="grid gap-4 bg-crema p-5 sm:grid-cols-2"><legend className="mb-2 font-display text-2xl">General</legend>
          {T('storeName', 'Nombre de la tienda')}
          {T('email', 'Correo de contacto', { type: 'email' })}
          {T('deliveryFee', 'Costo de domicilio (COP)', { type: 'number', min: 0 })}
          {T('freeDeliveryFrom', 'Domicilio gratis desde (COP, vacío = nunca)', { type: 'number', min: 0 })}
          <div className="sm:col-span-2">{T('orderMessageFooter', 'Pie del mensaje de WhatsApp')}</div>
        </fieldset>
        <fieldset className="grid gap-4 bg-crema p-5 sm:grid-cols-2"><legend className="mb-2 font-display text-2xl">Tienda (punto físico)</legend>
          <p className="t-small sm:col-span-2">Los pedidos de la tienda virtual llegan a este WhatsApp. El mapa se ubica con la dirección escrita.</p>
          {T('whatsappNumber', 'WhatsApp / teléfono (con indicativo, solo dígitos)', { inputMode: 'numeric', placeholder: '573001234567' })}
          <div className="sm:col-span-2">{T('address', 'Dirección')}</div>
          {T('instagramUrl', 'Instagram de la tienda (URL)', { type: 'url', placeholder: 'https://www.instagram.com/…' })}
          {T('facebookUrl', 'Facebook de la tienda (URL)', { type: 'url', placeholder: 'https://www.facebook.com/…' })}
          {T('tiktokUrl', 'TikTok de la tienda (URL)', { type: 'url', placeholder: 'https://www.tiktok.com/@…' })}
          <HoursEditor id="h-shop" hours={hours} setHours={setHours} />
        </fieldset>
        <fieldset className="grid gap-4 bg-crema p-5 sm:grid-cols-2"><legend className="mb-2 font-display text-2xl">Planta de producción</legend>
          <p className="t-small sm:col-span-2">Asesorías, compras al por mayor, maquila y gerencia. El mapa se ubica con la dirección escrita.</p>
          {T('plantWhatsappNumber', 'WhatsApp / teléfono (con indicativo, solo dígitos)', { inputMode: 'numeric', placeholder: '573001234567' })}
          {T('plantEmail', 'Correo de la planta (opcional)', { type: 'email' })}
          <div className="sm:col-span-2">{T('plantAddress', 'Dirección')}</div>
          {T('plantInstagramUrl', 'Instagram de la planta (URL)', { type: 'url', placeholder: 'https://www.instagram.com/…' })}
          {T('plantFacebookUrl', 'Facebook de la planta (URL)', { type: 'url', placeholder: 'https://www.facebook.com/…' })}
          {T('plantTiktokUrl', 'TikTok de la planta (URL)', { type: 'url', placeholder: 'https://www.tiktok.com/@…' })}
          <HoursEditor id="h-plant" hours={plantHours} setHours={setPlantHours} />
        </fieldset>
        <button type="submit" className="btn btn-primary justify-self-start" disabled={saveS.isPending}>Guardar ajustes</button>
      </form>

      <DriveFolder />

      <section aria-labelledby="ab" className="grid gap-4">
        <h2 id="ab" className="t-h2 text-3xl">Quiénes somos (Inicio)</h2>
        {blocks.map((b, i) => (
          <div key={b.id ?? i} className="grid gap-3 bg-crema p-5">
            <input aria-label={`Título del bloque ${i + 1}`} className="field !bg-papel" placeholder="Título" value={b.title} onChange={(e) => setBlocks(blocks.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />
            <textarea aria-label={`Texto del bloque ${i + 1}`} className="field !bg-papel" placeholder="Texto (un salto de línea separa párrafos)" value={b.body} onChange={(e) => setBlocks(blocks.map((x, k) => (k === i ? { ...x, body: e.target.value } : x)))} />
            <ImageList bucket="posts" folder="nosotros" max={1} value={b.imageUrl ? [{ url: b.imageUrl, path: b.imageUrl }] : []} onChange={(v) => setBlocks(blocks.map((x, k) => (k === i ? { ...x, imageUrl: v[0]?.url ?? '' } : x)))} />
            <button type="button" className="btn btn-danger btn-sm justify-self-start" onClick={() => setBlocks(blocks.filter((_, k) => k !== i))}>Quitar bloque</button>
          </div>
        ))}
        <div className="flex gap-3">
          <button type="button" className="btn btn-soft" onClick={() => setBlocks([...blocks, { title: '', body: '', imageUrl: '' }])}><Plus size={16} aria-hidden /> Agregar bloque</button>
          <button type="button" className="btn btn-primary" disabled={saveA.isPending} onClick={() => saveA.mutate({ sections: blocks.map((b) => ({ id: b.id, title: b.title, body: b.body, imageUrl: b.imageUrl || null })) })}>Guardar Quiénes somos</button>
        </div>
      </section>
    </div>
  );
}
