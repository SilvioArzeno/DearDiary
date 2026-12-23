// Last check before anything leaves the phone for PostHog. Pure; tested in tests/analytics.test.ts.
// Events: only our allowlist, PostHog's own `$` events, and app lifecycle events.
// Exceptions: messages are blanked (they could quote what she said); type and stack stay.
import { EVENTS } from './events.ts';

type Ev = { event: string; properties?: Record<string, unknown> } & Record<string, unknown>;

const LIFECYCLE = new Set(['Application Installed', 'Application Updated', 'Application Opened', 'Application Became Active', 'Application Backgrounded']);
// PostHog events we never send: touch/screen autocapture (labels can be item titles) and replay.
const NEVER = new Set(['$autocapture', '$screen', '$pageview', '$snapshot']);

const allowed = (name: string) => name in EVENTS || LIFECYCLE.has(name) || (name.startsWith('$') && !NEVER.has(name));

export function scrub<E extends Ev>(e: E): E | null {
  const name = e.event;
  if (!allowed(name)) return null;
  if (name !== '$exception') return e;
  const p = { ...(e.properties || {}) };
  delete p.$exception_message;
  if (Array.isArray(p.$exception_list))
    p.$exception_list = p.$exception_list.map((x) => (x && typeof x === 'object' ? { ...(x as object), value: '' } : x));
  return { ...e, properties: p };
}
