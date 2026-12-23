// Speaking is only for when she asks ("léeme lo de mañana") or turned on
// "Leer respuestas en voz alta". Never repeats back what she said.
import * as Speech from 'expo-speech';

let voice: string | undefined;
let picked = false;

async function pickVoice() {
  if (picked) return;
  picked = true;
  try {
    const v = (await Speech.getAvailableVoicesAsync()).filter((x) => /^es/i.test(x.language));
    const by = (re: RegExp) => v.find((x) => re.test(x.language.replace('_', '-')));
    voice = (by(/-DO$/i) || by(/-(US|MX|419)$/i) || v[0])?.identifier;
  } catch {}
}

export async function speak(text: string): Promise<void> {
  await pickVoice();
  return new Promise((done) => {
    const guard = setTimeout(done, 3000 + text.length * 110);
    const end = () => {
      clearTimeout(guard);
      done();
    };
    Speech.speak(text, { language: 'es-US', voice, rate: 0.97, onDone: end, onStopped: end, onError: end });
  });
}

export function stopSpeaking() {
  Speech.stop();
}
