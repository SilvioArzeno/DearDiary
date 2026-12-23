// Every analytics event and the properties it may carry. Anything not listed is dropped.
// Only counts, categories, durations and yes/no values: never titles, transcripts,
// prompts, replies, names or emails. Pure module: tested in tests/analytics.test.ts.

type Kind = 'number' | 'boolean' | readonly string[]; // a string list = allowed category values

const SOURCES = ['voice', 'touch', 'sync', 'undo', 'notification'] as const;
const METHODS = ['apple', 'google', 'email'] as const;
const PERMS = ['microphone', 'speech', 'notifications', 'calendar', 'exact_alarm'] as const;
const REASONS = [
  'background', 'call', 'audio', 'system', 'permission', 'unavailable', 'network', 'busy',
  'offline', 'timeout', 'limit', 'burst', 'paused', 'consent', 'signin', 'upgrade', 'notConfigured', 'generic',
] as const;

export const EVENTS = {
  app_opened: { cold: 'boolean', ms_to_agenda: 'number' },
  onboarding_step: { step: ['welcome', 'sign_in', 'consent', 'listen_on_open', 'notifications', 'done'], skipped: 'boolean' },
  sign_up: { method: METHODS },
  sign_in: { method: METHODS },
  ai_consent: { accepted: 'boolean' },
  account_deleted: {},
  screen_viewed: { screen: ['main', 'settings', 'sign_in', 'consent', 'onboarding', 'paywall', 'welcome'] },

  voice_started: { source: ['tap', 'app_open'] },
  voice_sent: { seconds: 'number', words: 'number', restarts: 'number' },
  voice_interrupted: { reason: REASONS },
  voice_failed: { reason: REASONS },
  voice_retry: {},

  ai_result: {
    added: 'number', updated: 'number', done: 'number', deleted: 'number', duplicates: 'number',
    rejected: 'number', asked: 'boolean', latency_ms: 'number',
  },
  fast_path_used: { kind: ['undo', 'list'] },
  limit_reached: {},

  undo_used: { seconds: 'number', source: ['voice', 'touch'] },
  correction_soon_after: { seconds: 'number' },

  item_added: { source: SOURCES, has_time: 'boolean', repeats: 'boolean', days_ahead: 'number' },
  item_updated: {
    source: SOURCES, has_time: 'boolean', repeats: 'boolean', days_ahead: 'number',
    f_t: 'boolean', f_d: 'boolean', f_h: 'boolean', f_rep: 'boolean', f_rem: 'boolean',
  },
  item_done: { source: SOURCES, has_time: 'boolean', repeats: 'boolean', days_ahead: 'number' },
  item_deleted: { source: SOURCES, has_time: 'boolean', repeats: 'boolean', days_ahead: 'number' },

  permission_result: { type: PERMS, granted: 'boolean' },
  notification_opened: { kind: ['before', 'at', 'summary'] },
  notification_action: { action: ['done', 'snooze'] },
  calendar_event_synced: { count: 'number' },
  sync_failed: { stage: ['push', 'pull'] },

  paywall_shown: { reason: ['limit', 'settings'] },
  paywall_closed: { purchased: 'boolean' },
  purchase_started: { period: ['monthly', 'yearly'] },
  purchase_failed: { period: ['monthly', 'yearly'], cancelled: 'boolean' },
} as const satisfies Record<string, Record<string, Kind>>;

export type EventName = keyof typeof EVENTS;
type PropType<K> = K extends 'number' ? number : K extends 'boolean' ? boolean : K extends readonly (infer U)[] ? U : never;
export type EventProps<E extends EventName> = { [P in keyof (typeof EVENTS)[E]]?: PropType<(typeof EVENTS)[E][P]> };

// Keeps only known events and known properties with values of the right kind.
export function clean(name: string, props: Record<string, unknown>): Record<string, string | number | boolean> | null {
  const spec = (EVENTS as Record<string, Record<string, Kind>>)[name];
  if (!spec) return null;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(props ?? {})) {
    const kind = spec[k];
    if (!kind) continue;
    if (kind === 'number' && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (kind === 'boolean' && typeof v === 'boolean') out[k] = v;
    else if (Array.isArray(kind) && typeof v === 'string' && kind.includes(v)) out[k] = v;
  }
  return out;
}
