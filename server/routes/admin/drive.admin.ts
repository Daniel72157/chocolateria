import { Router } from 'express';
import { supabase } from '../../lib/supabase.js';
import { validate } from '../../middleware/validate.js';
import { driveFolderId, driveFolderInput, parseDriveKind, type DriveKind } from '../../../shared/schemas.js';
import type { DriveVideo } from '../../../shared/types.js';

/** Carpetas de Google Drive con los videos (una para la página Videos y otra para Entrevistas): se guardan en
 *  admin_settings (sin lectura pública) y se listan con la API de Drive usando GOOGLE_API_KEY (cada carpeta debe
 *  estar compartida como «Cualquier persona con el enlace»). La clave nunca sale del servidor. */
const router = Router();
const COLUMN: Record<DriveKind, 'drive_folder_id' | 'drive_interviews_folder_id'> = { video: 'drive_folder_id', entrevista: 'drive_interviews_folder_id' };
const folderUrl = (id: string | null | undefined) => (id ? `https://drive.google.com/drive/folders/${id}` : '');

async function getFolders(): Promise<Record<DriveKind, string | null>> {
  const { data, error } = await supabase.from('admin_settings').select('drive_folder_id, drive_interviews_folder_id').eq('id', 1).maybeSingle();
  if (error) throw error;
  return { video: data?.drive_folder_id ?? null, entrevista: data?.drive_interviews_folder_id ?? null };
}

router.get('/folder', async (_req, res, next) => {
  try {
    const f = await getFolders();
    res.json({ data: { video: folderUrl(f.video), entrevista: folderUrl(f.entrevista), keyConfigured: !!process.env.GOOGLE_API_KEY } });
  } catch (e) { next(e); }
});

router.put('/folder', validate(driveFolderInput), async (req, res, next) => {
  try {
    const toId = (v: string) => (v ? driveFolderId(v) : null);
    const { error } = await supabase.from('admin_settings').upsert({
      id: 1, [COLUMN.video]: toId(req.body.video), [COLUMN.entrevista]: toId(req.body.entrevista), updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    res.json({ data: { ok: true } });
  } catch (e) { next(e); }
});

type DriveFile = { id: string; name: string; createdTime: string; videoMediaMetadata?: { durationMillis?: string } };

/** GET /videos?kind=video|entrevista: videos de la carpeta de ese tipo, los más recientes primero. */
router.get('/videos', async (req, res, next) => {
  try {
    const kind = parseDriveKind(req.query.kind);
    if (!kind) return res.status(400).json({ error: { code: 'bad_kind', message: 'Tipo de carpeta inválido' } });
    const key = process.env.GOOGLE_API_KEY;
    if (!key) return res.status(503).json({ error: { code: 'drive_no_key', message: 'Falta la clave de Google (GOOGLE_API_KEY) en el servidor' } });
    const folder = (await getFolders())[kind];
    const label = kind === 'video' ? 'videos' : 'entrevistas';
    if (!folder) return res.status(409).json({ error: { code: 'drive_no_folder', message: `Primero configura en Ajustes la carpeta de Google Drive de ${label}` } });
    const qs = new URLSearchParams({
      q: `'${folder}' in parents and mimeType contains 'video/' and trashed = false`,
      fields: 'files(id,name,createdTime,videoMediaMetadata(durationMillis))',
      orderBy: 'createdTime desc', pageSize: '200', key,
      supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
    });
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?${qs}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      console.error('Drive API', r.status, await r.text().catch(() => ''));
      const message = r.status === 404
        ? `No se encontró la carpeta de ${label}. Revisa que esté compartida como «Cualquier persona con el enlace».`
        : `Google Drive no respondió. Revisa la clave de Google y que la carpeta de ${label} esté compartida como «Cualquier persona con el enlace».`;
      return res.status(502).json({ error: { code: 'drive_error', message } });
    }
    const { files = [] } = (await r.json()) as { files?: DriveFile[] };
    const data: DriveVideo[] = files.map((f) => ({
      id: f.id, name: f.name, createdTime: f.createdTime,
      thumbnail: `https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w480`,
      durationMs: f.videoMediaMetadata?.durationMillis ? Number(f.videoMediaMetadata.durationMillis) : null,
    }));
    res.json({ data });
  } catch (e) { next(e); }
});

export default router;
