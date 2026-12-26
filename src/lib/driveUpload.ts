import { api } from './api';
import { MAX_DRIVE_VIDEO_GB, type DriveKind } from '../../shared/schemas';

/** Revisa que el archivo se pueda subir a Drive. Devuelve el mensaje de error o null. */
export function checkDriveVideo(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith('video/')) return 'Elige un archivo de video (MP4, MOV, WebM…).';
  if (file.size > MAX_DRIVE_VIDEO_GB * 1024 ** 3) return `El video pesa más de ${MAX_DRIVE_VIDEO_GB} GB.`;
  return null;
}

/** Sube un video a la carpeta de Drive de su tipo: el servidor abre la subida con la cuenta conectada
 *  y el navegador manda el archivo directo a Google (no pasa por Vercel ni Supabase). `onProgress` recibe 0–1. */
export async function uploadToDrive(kind: DriveKind, file: File, onProgress: (p: number) => void): Promise<{ id: string; name: string }> {
  const { uploadUrl } = await api<{ uploadUrl: string }>('/admin/drive/upload', {
    method: 'POST', body: JSON.stringify({ kind, name: file.name, mimeType: file.type, size: file.size }),
  });
  const up = await new Promise<{ id: string; name: string }>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', uploadUrl);
    x.setRequestHeader('Content-Type', file.type);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) {
        try { resolve(JSON.parse(x.responseText) as { id: string; name: string }); } catch { reject(new Error('Drive no confirmó la subida')); }
      } else reject(new Error(`Google Drive rechazó el video (${x.status})`));
    };
    x.onerror = () => reject(new Error('Se cortó la conexión mientras subía el video. Intenta de nuevo.'));
    x.send(file);
  });
  await api('/admin/drive/uploaded', { method: 'POST', body: JSON.stringify({ fileId: up.id }) });
  return up;
}
