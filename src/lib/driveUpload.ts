import { api } from './api';
import { MAX_DRIVE_VIDEO_GB, type DriveKind } from '../../shared/schemas';

/** Revisa que el archivo se pueda subir a Drive. Devuelve el mensaje de error o null. */
export function checkDriveVideo(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith('video/')) return 'Elige un archivo de video (MP4, MOV, WebM…).';
  if (file.size > MAX_DRIVE_VIDEO_GB * 1024 ** 3) return `El video pesa más de ${MAX_DRIVE_VIDEO_GB} GB.`;
  return null;
}

type Uploaded = { id: string; name: string };

/** XHR con progreso (fetch no informa el avance de la subida). */
function send(method: string, url: string, headers: Record<string, string>, body: Document | XMLHttpRequestBodyInit | null, onProgress?: (p: number) => void): Promise<XMLHttpRequest> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(method, url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    if (onProgress) x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => resolve(x);
    x.onerror = () => reject(new Error('Se cortó la conexión con Google Drive. Revisa tu internet e intenta de nuevo.'));
    x.send(body);
  });
}

const FOLDER_ERROR = 'La página no puede subir a esa carpeta: solo puede subir a las carpetas que crea al conectar Google Drive. Vuelve a conectar Google Drive en Ajustes.';

/** Sube un video a la carpeta de Drive de su tipo. El servidor da un token de acceso de 1 hora (permiso drive.file);
 *  el navegador abre la subida reanudable y manda el archivo directo a Google (no pasa por Vercel ni Supabase).
 *  Es el método del ejemplo oficial de Google para subir desde el navegador. `onProgress` recibe 0–1. */
export async function uploadToDrive(kind: DriveKind, file: File, onProgress: (p: number) => void): Promise<Uploaded> {
  const { accessToken, parent } = await api<{ accessToken: string; parent: string }>('/admin/drive/upload', {
    method: 'POST', body: JSON.stringify({ kind, name: file.name, mimeType: file.type, size: file.size }),
  });
  const start = await send('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name', {
    Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': file.type, 'X-Upload-Content-Length': String(file.size),
  }, JSON.stringify({ name: file.name, parents: [parent] }));
  if (start.status === 403 || start.status === 404) throw new Error(FOLDER_ERROR);
  const location = start.getResponseHeader('Location');
  if (start.status !== 200 || !location) throw new Error(`Google Drive no aceptó la subida (${start.status})`);
  const up = await send('PUT', location, { 'Content-Type': file.type }, file, onProgress);
  if (up.status !== 200 && up.status !== 201) throw new Error(`Google Drive rechazó el video (${up.status})`);
  let done: Uploaded;
  try { done = JSON.parse(up.responseText) as Uploaded; } catch { throw new Error('Drive no confirmó la subida'); }
  await api('/admin/drive/uploaded', { method: 'POST', body: JSON.stringify({ fileId: done.id }) });
  return done;
}
