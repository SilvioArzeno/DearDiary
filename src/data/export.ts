// "Descargar mis datos": her whole agenda as a JSON file, through the share sheet.
import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { APP } from '@/config';
import * as store from './store';
import { settings } from './settings';

export async function exportData(): Promise<boolean> {
  const items = Object.values(store.items()).filter((x) => !x.del);
  const body = JSON.stringify({ app: APP.name, version: APP.version, exportedAt: new Date().toISOString(), settings: settings(), items }, null, 2);
  const name = `mi-agenda-${new Date().toISOString().slice(0, 10)}.json`;
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    a.download = name;
    a.click();
    return true;
  }
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(body);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: name, UTI: 'public.json' });
  return true;
}
