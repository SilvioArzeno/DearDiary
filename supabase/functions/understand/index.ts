// POST /functions/v1/understand — see ../_shared/understand.ts for the handler.
import Anthropic from 'npm:@anthropic-ai/sdk@1.24.0';
import { handleUnderstand, type Config } from '../_shared/understand.ts';
import { admin, capture, env, userFromToken } from '../_shared/server.ts';

const anthropic = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), maxRetries: 1 });

Deno.serve((req) =>
  handleUnderstand(req, {
    userFromToken,
    profile: async (id) => {
      const { data } = await admin.from('profiles').select('ai_consent_at, analytics').eq('id', id).maybeSingle();
      return data;
    },
    config: async () => {
      const { data, error } = await admin.from('app_config').select('*').eq('id', 1).single();
      if (error) throw error;
      return data as Config;
    },
    beginRequest: async (user, day) => {
      const { data, error } = await admin.rpc('begin_request', { p_user: user, p_day: day });
      return error ? 'error' : (data as string);
    },
    refund: async (user, day) => {
      await admin.rpc('refund_request', { p_user: user, p_day: day });
    },
    recordUsage: async (user, day, u, usd) => {
      const { data } = await admin.rpc('record_usage', {
        p_user: user,
        p_day: day,
        p_in: u.input_tokens,
        p_out: u.output_tokens,
        p_cache_read: u.cache_read_input_tokens ?? 0,
        p_cache_write: u.cache_creation_input_tokens ?? 0,
        p_cost: usd,
      });
      return data === true;
    },
    // The params object is built in _shared/claude.ts; the SDK types may lag behind the API.
    claude: (params, signal) => anthropic.messages.create(params as never, { signal }) as never,
    capture,
    log: (m) => console.log(m), // codes only, never content
  }),
);
