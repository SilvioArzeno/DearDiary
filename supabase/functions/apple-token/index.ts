// POST /functions/v1/apple-token {code} — right after Sign in with Apple, the app sends
// Apple's one-time authorization code; we keep the refresh token only to revoke it later.
import { exchangeCode } from '../_shared/apple.ts';
import { admin, json, userFromToken } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { code: 'method' });
  const user = await userFromToken((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!user) return json(401, { code: 'unauthorized' });
  const { code } = (await req.json().catch(() => ({}))) as { code?: unknown };
  if (typeof code !== 'string' || code.length > 2000) return json(400, { code: 'bad_input' });
  const token = await exchangeCode(code);
  if (!token) return json(200, { stored: false });
  await admin.from('apple_tokens').upsert({ user_id: user.id, refresh_token: token });
  return json(200, { stored: true });
});
