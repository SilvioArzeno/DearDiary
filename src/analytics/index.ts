// The only way to send analytics. See events.ts for the allowlist.
import { clean, type EventName, type EventProps } from './events';

type Sink = (name: string, props: Record<string, string | number | boolean>) => void;
let sink: Sink | null = null;

// Set by the PostHog module when analytics is configured and allowed.
export const setSink = (f: Sink | null) => (sink = f);

export function track<E extends EventName>(name: E, props: EventProps<E>) {
  const p = clean(name, props as Record<string, unknown>);
  if (p && sink) sink(name, p);
}
