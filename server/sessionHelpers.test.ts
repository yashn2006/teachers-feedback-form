import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClearCookieOptions,
  buildSessionCookieOptions,
  extractBearerToken,
  isAllowedCsrfRequest,
  isHttpsRequest,
  readSessionToken,
} from './sessionHelpers';

test('isHttpsRequest detects direct TLS, proxy headers, and prod mode', () => {
  assert.equal(isHttpsRequest({ secure: false, headers: {} }, false), false);
  assert.equal(isHttpsRequest({ secure: true, headers: {} }, false), true);
  assert.equal(isHttpsRequest({ secure: false, headers: {} }, true), true);
  assert.equal(
    isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': 'https, http' } }, false),
    true
  );
  assert.equal(
    isHttpsRequest({ secure: false, headers: { forwarded: 'for=1.2.3.4;proto=https' } }, false),
    true
  );
  assert.equal(
    isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': 'http' } }, false),
    false
  );
});

test('buildSessionCookieOptions uses SameSite=None Secure Partitioned on HTTPS and Lax on HTTP', () => {
  const httpsOpts = buildSessionCookieOptions(3600_000, true);
  assert.equal(httpsOpts.httpOnly, true);
  assert.equal(httpsOpts.sameSite, 'none');
  assert.equal(httpsOpts.secure, true);
  assert.equal(httpsOpts.partitioned, true);
  assert.equal(httpsOpts.path, '/');

  const httpOpts = buildSessionCookieOptions(3600_000, false);
  assert.equal(httpOpts.httpOnly, true);
  assert.equal(httpOpts.sameSite, 'lax');
  assert.equal(httpOpts.secure, false);
  assert.equal(httpOpts.partitioned, undefined);
  assert.equal(httpOpts.path, '/');

  assert.equal(buildClearCookieOptions(true).partitioned, true);
  assert.equal(buildClearCookieOptions(false).sameSite, 'lax');
});

test('extractBearerToken parses valid Bearer headers only', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('bearer token123'), 'token123');
  assert.equal(extractBearerToken('Basic abc'), null);
  assert.equal(extractBearerToken('Bearer '), null);
  assert.equal(extractBearerToken('Bearer two parts'), null);
  assert.equal(extractBearerToken(undefined), null);
});

test('readSessionToken prefers HttpOnly cookie and falls back to Bearer header', () => {
  assert.equal(
    readSessionToken(
      { cookies: { sies_admin: 'cookie-tok' }, headers: { authorization: 'Bearer header-tok' } },
      'sies_admin'
    ),
    'cookie-tok'
  );
  assert.equal(
    readSessionToken(
      { cookies: {}, headers: { authorization: 'Bearer header-tok' } },
      'sies_admin'
    ),
    'header-tok'
  );
  assert.equal(
    readSessionToken(
      { cookies: { sies_student: 'student-tok' }, headers: {} },
      'sies_admin'
    ),
    null
  );
});

test('isAllowedCsrfRequest blocks cross-site mutating requests and allows same-origin calls', () => {
  // Safe methods always allowed
  assert.equal(
    isAllowedCsrfRequest({ method: 'GET', headers: { origin: 'https://evil.example', host: 'app.sies.edu' }, cookies: {} }),
    true
  );
  // Same-origin mutation allowed
  assert.equal(
    isAllowedCsrfRequest({
      method: 'POST',
      headers: { origin: 'https://app.sies.edu', host: 'app.sies.edu', 'sec-fetch-site': 'same-origin' },
      cookies: { sies_admin: 'tok' },
    }),
    true
  );
  // Reverse-proxied same-origin mutation allowed via x-forwarded-host
  assert.equal(
    isAllowedCsrfRequest({
      method: 'DELETE',
      headers: { origin: 'https://preview.run.app', host: '127.0.0.1:3000', 'x-forwarded-host': 'preview.run.app' },
      cookies: { sies_admin: 'tok' },
    }),
    true
  );
  // Cross-origin Origin rejected
  assert.equal(
    isAllowedCsrfRequest({
      method: 'POST',
      headers: { origin: 'https://evil.example', host: 'app.sies.edu' },
      cookies: { sies_admin: 'tok' },
    }),
    false
  );
  // Null origin rejected
  assert.equal(
    isAllowedCsrfRequest({
      method: 'POST',
      headers: { origin: 'null', host: 'app.sies.edu' },
      cookies: { sies_admin: 'tok' },
    }),
    false
  );
  // Cross-site fetch metadata with cookie only rejected
  assert.equal(
    isAllowedCsrfRequest({
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site', host: 'app.sies.edu' },
      cookies: { sies_student: 'tok' },
    }),
    false
  );
  // Non-browser client without Origin / Sec-Fetch-Site allowed
  assert.equal(
    isAllowedCsrfRequest({ method: 'POST', headers: { host: '127.0.0.1:3000' }, cookies: {} }),
    true
  );
});
