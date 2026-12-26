import { Router } from 'express';
import { verifyState, idTokenEmail } from '../lib/oauthState.js';
import { ensureFolder, exchangeCode } from '../lib/google.js';
import { FOLDER_COLUMN, FOLDER_NAME, getDriveRow, saveDriveRow } from '../lib/driveSettings.js';

/** Regreso de Google tras «Conectar Google Drive» (GET /api/drive/oauth/callback). Es pública porque llega como
 *  redirección del navegador (sin token del panel): la protege el `state` firmado que solo entrega el panel. */
const router = Router();

router.get('/oauth/callback', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const st = secret && typeof req.query.state === 'string' ? verifyState(req.query.state, secret) : null;
  if (!st) return res.status(400).type('text/plain; charset=utf-8').send('El enlace venció o no es válido. Vuelve a Ajustes del panel y pulsa «Conectar Google Drive».');
  const back = (result: string) => res.redirect(`${st.origin}/admin/ajustes?drive=${result}`);
  if (typeof req.query.code !== 'string') return back(req.query.error === 'access_denied' ? 'cancelado' : 'error');
  try {
    const t = await exchangeCode(req.query.code, st.origin);
    if (!t.refresh_token) return back('error');
    const row = await getDriveRow();
    const video = await ensureFolder(t.access_token, row.folders.video, FOLDER_NAME.video);
    const entrevista = await ensureFolder(t.access_token, row.folders.entrevista, FOLDER_NAME.entrevista);
    await saveDriveRow({ [FOLDER_COLUMN.video]: video, [FOLDER_COLUMN.entrevista]: entrevista, google_refresh_token: t.refresh_token, google_email: idTokenEmail(t.id_token) });
    back('ok');
  } catch (e) {
    console.error('Conexión con Google Drive', e);
    back('error');
  }
});

export default router;
