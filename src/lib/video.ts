import { MAX_VIDEO_MB, VIDEO_TYPES } from '../../shared/schemas';

/** Convierte el enlace que pega el administrador de un video en algo que se pueda reproducir en la página. */
export type Embed = { kind: 'iframe'; src: string } | { kind: 'video'; src: string } | { kind: 'link'; src: string };

export function toEmbed(raw: string): Embed {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return { kind: 'link', src: raw }; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  if (host === 'youtu.be') return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}` };
  if (host.endsWith('youtube.com')) {
    const id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)/)?.[1];
    if (id) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` };
  }
  if (host === 'vimeo.com') {
    const id = u.pathname.match(/^\/(\d+)/)?.[1];
    if (id) return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` };
  }
  if (host === 'facebook.com' || host === 'fb.watch') return { kind: 'iframe', src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.href)}&show_text=false` };
  if (host === 'drive.google.com') {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1];
    if (id) return { kind: 'iframe', src: `https://drive.google.com/file/d/${id}/preview` };
  }
  if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { kind: 'video', src: u.href };
  return { kind: 'link', src: u.href };
}

/** Revisa que el archivo sea un video admitido y no pase del tamaño máximo. Devuelve el mensaje de error o null. */
export function checkVideo(file: { type: string; size: number }): string | null {
  if (!(VIDEO_TYPES as readonly string[]).includes(file.type)) return 'Formato no admitido: sube un video MP4, WebM o MOV.';
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) return `El video pesa más de ${MAX_VIDEO_MB} MB. Comprímelo o súbelo a YouTube y pega el enlace.`;
  return null;
}
