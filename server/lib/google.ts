/** Cliente mínimo de Google (OAuth + Drive API v3) para subir videos desde el panel a Drive.
 *  Permiso `drive.file`: la página solo puede escribir en archivos y carpetas que ella misma creó. */
export const SCOPES = 'openid email https://www.googleapis.com/auth/drive.file';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const TIMEOUT = 8000;

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const redirectUri = (origin: string) => `${origin}/api/drive/oauth/callback`;

/** Error de Google con el código HTTP; `revoked` = la cuenta quitó el permiso o el token ya no sirve. */
export class GoogleError extends Error {
  constructor(public status: number, message: string, public revoked = false) { super(message); }
}

export function authUrl(origin: string, state: string): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? '', redirect_uri: redirectUri(origin), response_type: 'code',
    scope: SCOPES, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  })}`;
}

type TokenResponse = { access_token: string; refresh_token?: string; id_token?: string };

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID ?? '', client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '', ...params }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    throw new GoogleError(r.status, `Google token ${r.status}: ${text}`, text.includes('invalid_grant'));
  }
  return (await r.json()) as TokenResponse;
}

export const exchangeCode = (code: string, origin: string) =>
  tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri(origin) });

export async function accessToken(refreshToken: string): Promise<string> {
  return (await tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' })).access_token;
}

export async function revoke(token: string): Promise<void> {
  await fetch(`https://oauth2.googleapis.com/revoke?${new URLSearchParams({ token })}`, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT) }).catch(() => undefined);
}

async function drive(path: string, token: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${DRIVE}${path}`, {
    ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers }, signal: AbortSignal.timeout(TIMEOUT),
  });
}

async function check(r: Response, what: string): Promise<Response> {
  if (!r.ok) throw new GoogleError(r.status, `Drive ${what} ${r.status}: ${await r.text().catch(() => '')}`);
  return r;
}

/** Comparte un archivo o carpeta como «Cualquier persona con el enlace» (Lector). */
export async function makePublic(token: string, id: string): Promise<void> {
  await check(await drive(`/files/${encodeURIComponent(id)}/permissions?supportsAllDrives=true`, token, {
    method: 'POST', body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  }), 'permiso');
}

/** Devuelve `currentId` si la página puede subir ahí; si no (no existe, está en la papelera o la creó otra persona),
 *  crea una carpeta nueva compartida como Lector y devuelve su ID. */
export async function ensureFolder(token: string, currentId: string | null, name: string): Promise<string> {
  if (currentId) {
    const r = await drive(`/files/${encodeURIComponent(currentId)}?fields=id,trashed,capabilities(canAddChildren)&supportsAllDrives=true`, token);
    if (r.ok) {
      const f = (await r.json()) as { trashed?: boolean; capabilities?: { canAddChildren?: boolean } };
      if (!f.trashed && f.capabilities?.canAddChildren) return currentId;
    }
  }
  const r = await check(await drive('/files?fields=id&supportsAllDrives=true', token, {
    method: 'POST', body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder' }),
  }), 'crear carpeta');
  const { id } = (await r.json()) as { id: string };
  await makePublic(token, id);
  return id;
}

/** Abre una subida reanudable en Drive y devuelve su URL: el navegador sube el archivo directo a Google
 *  (no pasa por Vercel, que corta a los 4,5 MB). `origin` habilita CORS para el navegador de ese sitio. */
export async function startUpload(token: string, f: { name: string; mimeType: string; size: number; parent: string; origin: string }): Promise<string> {
  const r = await check(await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': f.mimeType, 'X-Upload-Content-Length': String(f.size), Origin: f.origin,
    },
    body: JSON.stringify({ name: f.name, parents: [f.parent] }),
    signal: AbortSignal.timeout(TIMEOUT),
  }), 'subida');
  const url = r.headers.get('location');
  if (!url) throw new GoogleError(502, 'Drive no devolvió la URL de subida');
  return url;
}
