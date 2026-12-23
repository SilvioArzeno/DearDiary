// Sign in with Apple server calls: exchange the authorization code for a refresh token
// (kept only to revoke it when she deletes her account) and revoke it.
// Needs APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (the .p8 contents) and
// APPLE_BUNDLE_ID. Without them both calls do nothing.
import { SignJWT, importPKCS8 } from 'npm:jose@5.10.0';
import { env } from './server.ts';

export const appleConfigured = () => !!(env('APPLE_TEAM_ID') && env('APPLE_KEY_ID') && env('APPLE_PRIVATE_KEY') && env('APPLE_BUNDLE_ID'));

async function clientSecret() {
  const key = await importPKCS8(env('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n'), 'ES256');
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: env('APPLE_KEY_ID') })
    .setIssuer(env('APPLE_TEAM_ID'))
    .setIssuedAt()
    .setExpirationTime('5m')
    .setAudience('https://appleid.apple.com')
    .setSubject(env('APPLE_BUNDLE_ID'))
    .sign(key);
}

async function post(path: string, params: Record<string, string>) {
  const body = new URLSearchParams({ client_id: env('APPLE_BUNDLE_ID'), client_secret: await clientSecret(), ...params });
  return fetch(`https://appleid.apple.com${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(10_000),
  });
}

export async function exchangeCode(code: string): Promise<string | null> {
  if (!appleConfigured()) return null;
  const r = await post('/auth/token', { code, grant_type: 'authorization_code' });
  if (!r.ok) return null;
  return ((await r.json()) as { refresh_token?: string }).refresh_token ?? null;
}

export async function revoke(refreshToken: string): Promise<boolean> {
  if (!appleConfigured()) return false;
  const r = await post('/auth/revoke', { token: refreshToken, token_type_hint: 'refresh_token' });
  return r.ok;
}
