import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** `state` de la conexión con Google: lleva el origen del sitio (a dónde volver) y vence a los 10 minutos.
 *  Va firmado con HMAC para que nadie pueda inventarse uno ni cambiar el origen (evita redirecciones abiertas). */
const mac = (payload: string, secret: string) => createHmac('sha256', secret).update(payload).digest('base64url');

export function signState(origin: string, secret: string, now = Date.now(), ttlMs = 600_000): string {
  const payload = Buffer.from(JSON.stringify({ o: origin, e: now + ttlMs, n: randomBytes(8).toString('hex') })).toString('base64url');
  return `${payload}.${mac(payload, secret)}`;
}

/** Devuelve el origen guardado en el `state` o null si está alterado, mal formado o vencido. */
export function verifyState(state: string, secret: string, now = Date.now()): { origin: string } | null {
  const parts = state.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payload, sig] = parts;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(payload, secret));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { o?: unknown; e?: unknown };
    if (typeof d.o !== 'string' || typeof d.e !== 'number' || d.e < now) return null;
    return { origin: d.o };
  } catch {
    return null;
  }
}

/** Origen del sitio para volver de Google: el de la petición si está en ALLOWED_ORIGIN (o si no hay lista), si no el primero de la lista. */
export function pickOrigin(requestOrigin: string | undefined, allowed: string | undefined): string | null {
  const list = (allowed ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (requestOrigin && (list.length === 0 || list.includes(requestOrigin))) return requestOrigin;
  return list[0] ?? null;
}

/** Correo de la cuenta conectada, leído del id_token que Google devuelve junto al token (llega directo de Google por HTTPS). */
export function idTokenEmail(idToken: string | undefined): string | null {
  const payload = idToken?.split('.')[1];
  if (!payload) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { email?: unknown };
    return typeof d.email === 'string' ? d.email : null;
  } catch {
    return null;
  }
}
