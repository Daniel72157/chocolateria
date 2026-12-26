import { describe, expect, it } from 'vitest';
import { idTokenEmail, pickOrigin, signState, verifyState } from '../server/lib/oauthState';

const SECRET = 'secreto-de-prueba';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

describe('state de la conexión con Google', () => {
  it('devuelve el origen de un state válido', () => {
    const s = signState('https://zurych.co', SECRET, 1_000);
    expect(verifyState(s, SECRET, 2_000)).toEqual({ origin: 'https://zurych.co' });
  });
  it('rechaza un state vencido', () => {
    const s = signState('https://zurych.co', SECRET, 0, 600_000);
    expect(verifyState(s, SECRET, 600_001)).toBeNull();
  });
  it('rechaza un state alterado o firmado con otra clave', () => {
    const s = signState('https://zurych.co', SECRET);
    const [, sig] = s.split('.');
    expect(verifyState(`${b64({ o: 'https://evil.com', e: Date.now() + 60_000, n: 'x' })}.${sig}`, SECRET)).toBeNull();
    expect(verifyState(s, 'otra-clave')).toBeNull();
  });
  it('rechaza states mal formados', () => {
    expect(verifyState('', SECRET)).toBeNull();
    expect(verifyState('abc', SECRET)).toBeNull();
    expect(verifyState('a.b.c', SECRET)).toBeNull();
  });
});

describe('pickOrigin', () => {
  it('usa el origen de la petición si está permitido o si no hay lista', () => {
    expect(pickOrigin('https://zurych.co', 'https://zurych.co, http://localhost:5173')).toBe('https://zurych.co');
    expect(pickOrigin('http://localhost:5173', undefined)).toBe('http://localhost:5173');
  });
  it('si no está permitido, usa el primero de la lista', () => {
    expect(pickOrigin('https://evil.com', 'https://zurych.co,http://localhost:5173')).toBe('https://zurych.co');
    expect(pickOrigin(undefined, 'https://zurych.co')).toBe('https://zurych.co');
    expect(pickOrigin(undefined, '')).toBeNull();
  });
});

describe('idTokenEmail', () => {
  it('lee el correo del id_token', () => {
    expect(idTokenEmail(`h.${b64({ email: 'tienda@gmail.com' })}.s`)).toBe('tienda@gmail.com');
  });
  it('devuelve null si no hay token o no trae correo', () => {
    expect(idTokenEmail(undefined)).toBeNull();
    expect(idTokenEmail('solo-una-parte')).toBeNull();
    expect(idTokenEmail(`h.${b64({ sub: '1' })}.s`)).toBeNull();
    expect(idTokenEmail('h.no-es-json.s')).toBeNull();
  });
});
