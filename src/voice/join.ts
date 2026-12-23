// Joining transcript pieces across recognizer restarts and segments, losing as few
// words as possible and never doubling them. Pure: tested in tests/voice.test.ts.

const w = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

// Appends b to a. If b starts by repeating the end of a (some Android recognizers
// re-send the last words of the previous segment), the repeated words are dropped.
export function joinText(a: string, b: string): string {
  const A = a.trim(),
    B = b.trim();
  if (!A) return B;
  if (!B) return A;
  const wa = w(A),
    wb = w(B);
  // b is just a repeat of what we already have
  if (wb.length && wb.length <= wa.length && wa.slice(-wb.length).join(' ') === wb.join(' ')) return A;
  // longest suffix of a (at least 2 words, or 1 long word) that is a prefix of b
  for (let k = Math.min(wa.length, wb.length); k >= 1; k--) {
    if (wa.slice(-k).join(' ') !== wb.slice(0, k).join(' ')) continue;
    if (k === 1 && wa[wa.length - 1].length < 5) break; // "a", "el": too common to be an overlap
    const raw = B.split(/\s+/);
    // drop the first k words of the raw text (raw words map 1:1 except for punctuation-only tokens)
    let dropped = 0,
      i = 0;
    while (i < raw.length && dropped < k) {
      if (w(raw[i]).length) dropped++;
      i++;
    }
    const rest = raw.slice(i).join(' ');
    return rest ? A + ' ' + rest : A;
  }
  return A + ' ' + B;
}

export type Platform = 'ios' | 'android' | 'web' | 'other';

// Builds the live transcript within one recognizer session.
// iOS: every result is the whole session so far. Android: a final result is a new
// segment and partials cover only the current segment.
export class Session {
  private done = ''; // finished segments (Android)
  private live = ''; // current partial (Android) or whole session (iOS)
  private platform: Platform;
  constructor(platform: Platform) {
    this.platform = platform;
  }

  result(transcript: string, isFinal: boolean) {
    if (this.platform === 'ios') {
      this.live = transcript;
      return;
    }
    if (isFinal) {
      this.done = joinText(this.done, transcript);
      this.live = '';
    } else this.live = transcript;
  }

  text() {
    return joinText(this.done, this.live);
  }
}

// The whole utterance: words kept from earlier sessions + the current one.
export const fullText = (kept: string, session: Session | null) =>
  joinText(kept, session ? session.text() : '').replace(/\s+/g, ' ').trim();

export const wordCount = (t: string) => w(t).length;
