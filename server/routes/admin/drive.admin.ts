import { Router, type Response } from 'express';
import { validate } from '../../middleware/validate.js';
import { driveFolderId, driveFolderInput, driveUploadedInput, driveUploadInput, parseDriveKind, type DriveKind } from '../../../shared/schemas.js';
import type { DriveStatus, DriveVideo } from '../../../shared/types.js';
import { FOLDER_COLUMN, getDriveRow, KIND_LABEL, saveDriveRow } from '../../lib/driveSettings.js';
import { accessToken, authUrl, googleConfigured, GoogleError, makePublic, revoke, startUpload } from '../../lib/google.js';
import { pickOrigin, signState } from '../../lib/oauthState.js';

/** Google Drive en el panel. Dos carpetas (página Videos y Entrevistas) guardadas en admin_settings (sin lectura pública).
 *  - Listar: Drive API con GOOGLE_API_KEY (las carpetas deben estar compartidas como «Cualquier persona con el enlace»).
 *  - Subir: con la cuenta de Google conectada en Ajustes (OAuth, GOOGLE_CLIENT_ID/SECRET); el navegador sube directo a Drive.
 *  Ninguna clave ni token sale del servidor. */
const router = Router();
const folderUrl = (id: string | null) => (id ? `https://drive.google.com/drive/folders/${id}` : '');
const fail = (res: Response, status: number, code: string, message: string) => res.status(status).json({ error: { code, message } });
const RECONNECT = 'Google Drive se desconectó. Vuelve a conectarlo en Ajustes.';

router.get('/folder', async (_req, res, next) => {
  try {
    const row = await getDriveRow();
    const data: DriveStatus = {
      video: folderUrl(row.folders.video), entrevista: folderUrl(row.folders.entrevista),
      keyConfigured: !!process.env.GOOGLE_API_KEY, oauthConfigured: googleConfigured(), connected: !!row.refreshToken, email: row.email,
    };
    res.json({ data });
  } catch (e) { next(e); }
});

router.put('/folder', validate(driveFolderInput), async (req, res, next) => {
  try {
    const toId = (v: string) => (v ? driveFolderId(v) : null);
    await saveDriveRow({ [FOLDER_COLUMN.video]: toId(req.body.video), [FOLDER_COLUMN.entrevista]: toId(req.body.entrevista) });
    res.json({ data: { ok: true } });
  } catch (e) { next(e); }
});

/** Empieza la conexión: devuelve la URL de Google a la que el panel redirige. */
router.post('/oauth/start', (req, res) => {
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!googleConfigured() || !secret) return fail(res, 503, 'drive_no_oauth', 'Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor');
  const origin = pickOrigin(req.get('origin'), process.env.ALLOWED_ORIGIN);
  if (!origin) return fail(res, 400, 'no_origin', 'No se pudo saber la dirección del sitio (revisa ALLOWED_ORIGIN)');
  res.json({ data: { url: authUrl(origin, signState(origin, secret)) } });
});

/** Desconecta la cuenta de Google (las carpetas y los videos siguen en Drive). */
router.delete('/oauth', async (_req, res, next) => {
  try {
    const row = await getDriveRow();
    if (row.refreshToken) await revoke(row.refreshToken);
    await saveDriveRow({ google_refresh_token: null, google_email: null });
    res.json({ data: { ok: true } });
  } catch (e) { next(e); }
});

/** Token de acceso de la cuenta conectada; si Google ya no lo acepta, borra la conexión. */
async function tokenOrFail(res: Response, refreshToken: string | null): Promise<string | null> {
  if (!refreshToken) { fail(res, 409, 'drive_not_connected', 'Conecta Google Drive en Ajustes para subir videos desde aquí'); return null; }
  try {
    return await accessToken(refreshToken);
  } catch (e) {
    if (e instanceof GoogleError && e.revoked) {
      await saveDriveRow({ google_refresh_token: null, google_email: null });
      fail(res, 409, 'drive_revoked', RECONNECT);
      return null;
    }
    throw e;
  }
}

/** Abre la subida de un video a la carpeta de su tipo y devuelve la URL a la que el navegador sube el archivo. */
router.post('/upload', validate(driveUploadInput), async (req, res, next) => {
  try {
    const kind = req.body.kind as DriveKind;
    const row = await getDriveRow();
    const parent = row.folders[kind];
    if (!parent) return fail(res, 409, 'drive_no_folder', `Primero configura en Ajustes la carpeta de Google Drive de ${KIND_LABEL[kind]}`);
    const origin = pickOrigin(req.get('origin'), process.env.ALLOWED_ORIGIN);
    if (!origin) return fail(res, 400, 'no_origin', 'No se pudo saber la dirección del sitio (revisa ALLOWED_ORIGIN)');
    const token = await tokenOrFail(res, row.refreshToken);
    if (!token) return;
    try {
      const uploadUrl = await startUpload(token, { name: req.body.name, mimeType: req.body.mimeType, size: req.body.size, parent, origin });
      res.json({ data: { uploadUrl } });
    } catch (e) {
      if (e instanceof GoogleError && (e.status === 403 || e.status === 404)) {
        console.error(e.message);
        return fail(res, 409, 'drive_folder_not_writable', `La página no puede subir a la carpeta de ${KIND_LABEL[kind]}: solo puede subir a las carpetas que crea al conectar Google Drive. Vuelve a conectar Google Drive en Ajustes.`);
      }
      throw e;
    }
  } catch (e) { next(e); }
});

/** Tras subir: deja el video compartido como Lector (normalmente ya lo hereda de la carpeta). */
router.post('/uploaded', validate(driveUploadedInput), async (req, res, next) => {
  try {
    const row = await getDriveRow();
    const token = await tokenOrFail(res, row.refreshToken);
    if (!token) return;
    await makePublic(token, req.body.fileId).catch((e: unknown) => console.error('Permiso del video en Drive', e));
    res.json({ data: { ok: true } });
  } catch (e) { next(e); }
});

type DriveFile = { id: string; name: string; createdTime: string; videoMediaMetadata?: { durationMillis?: string } };

/** GET /videos?kind=video|entrevista: videos de la carpeta de ese tipo, los más recientes primero. */
router.get('/videos', async (req, res, next) => {
  try {
    const kind = parseDriveKind(req.query.kind);
    if (!kind) return fail(res, 400, 'bad_kind', 'Tipo de carpeta inválido');
    const key = process.env.GOOGLE_API_KEY;
    if (!key) return fail(res, 503, 'drive_no_key', 'Falta la clave de Google (GOOGLE_API_KEY) en el servidor');
    const folder = (await getDriveRow()).folders[kind];
    const label = KIND_LABEL[kind];
    if (!folder) return fail(res, 409, 'drive_no_folder', `Primero configura en Ajustes la carpeta de Google Drive de ${label}`);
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
      return fail(res, 502, 'drive_error', message);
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
