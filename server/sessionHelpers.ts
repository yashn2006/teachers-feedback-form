import type { CookieOptions, Request } from 'express';

function firstHeaderValue(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? '').split(',')[0].trim().toLowerCase();
}

function forwardedProto(value: string | string[] | undefined): string {
  const first = firstHeaderValue(value);
  if (!first) return '';
  for (const part of first.split(';')) {
    const [key, val] = part.split('=').map((s) => s.trim().toLowerCase());
    if (key === 'proto' && val) return val.replace(/^"|"$/g, '');
  }
  return '';
}

/**
 * True when the client reached the server over HTTPS (directly or through a reverse proxy).
 * Used to select SameSite=None; Secure; Partitioned cookies for embedded HTTPS iframes
 * while keeping SameSite=Lax on plain HTTP localhost/test servers.
 */
export function isHttpsRequest(
  req: Pick<Request, 'secure' | 'headers'>,
  isProd = false
): boolean {
  if (isProd || req.secure) return true;
  if (firstHeaderValue(req.headers['x-forwarded-proto']) === 'https') return true;
  if (forwardedProto(req.headers.forwarded) === 'https') return true;
  return false;
}

export function buildSessionCookieOptions(maxAgeMs: number, https: boolean): CookieOptions {
  if (https) {
    return {
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      partitioned: true,
      maxAge: maxAgeMs,
      path: '/',
    };
  }
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: maxAgeMs,
    path: '/',
  };
}

export function buildClearCookieOptions(https: boolean): CookieOptions {
  if (https) {
    return {
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      partitioned: true,
      path: '/',
    };
  }
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: '/',
  };
}

export function extractBearerToken(authorization: string | string[] | undefined): string | null {
  const raw = Array.isArray(authorization) ? authorization[0] : authorization;
  if (!raw) return null;
  const match = raw.match(/^Bearer\s+(\S+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function readSessionToken(
  req: Pick<Request, 'cookies' | 'headers'>,
  cookieName: string
): string | null {
  const cookieToken = req.cookies?.[cookieName];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) return cookieToken;
  return extractBearerToken(req.headers.authorization);
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function requestHost(req: Pick<Request, 'headers'>): string {
  const forwarded = firstHeaderValue(req.headers['x-forwarded-host']);
  if (forwarded) return forwarded;
  return firstHeaderValue(req.headers.host);
}

/**
 * Blocks cross-site state-changing requests (CSRF) while allowing same-origin
 * browser calls, embedded same-origin iframe fetches, and non-browser clients
 * that do not attach cross-site Origin / Sec-Fetch-Site headers.
 */
export function isAllowedCsrfRequest(
  req: Pick<Request, 'method' | 'headers' | 'cookies'>
): boolean {
  if (SAFE_METHODS.has((req.method || 'GET').toUpperCase())) return true;

  const hasBearer = extractBearerToken(req.headers.authorization) !== null;
  const hasSessionCookie =
    typeof req.cookies?.sies_admin === 'string' ||
    typeof req.cookies?.sies_student === 'string';

  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.trim().length > 0) {
    if (originHeader.trim().toLowerCase() === 'null') return false;
    let originHost = '';
    try {
      originHost = new URL(originHeader).host.toLowerCase();
    } catch {
      return false;
    }
    const host = requestHost(req);
    if (!host || originHost !== host) return false;
  }

  const fetchSite = firstHeaderValue(req.headers['sec-fetch-site']);
  if (fetchSite === 'cross-site' && hasSessionCookie && !hasBearer) {
    return false;
  }

  return true;
}

