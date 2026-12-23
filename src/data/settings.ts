// Her preferences, stored in SQLite (kv table) and readable from React with useSettings().
import { useSyncExternalStore } from 'react';
import { DEFAULTS } from '@/config';
import * as db from './db';

export type Settings = {
  readAloud: boolean; // "Leer respuestas en voz alta"
  listenOnOpen: boolean; // "Empezar a escuchar al abrir"
  remindBefore: number; // minutes
  morningSummary: string; // HH:MM
  hideOnLockScreen: boolean; // "Ocultar detalles en la pantalla bloqueada"
  calendar: boolean; // write timed items to the phone calendar
  calendarAsked: boolean;
  notificationsAsked: boolean;
  analytics: boolean; // product analytics choice
  onboarded: boolean;
};

const defaults: Settings = {
  readAloud: false,
  listenOnOpen: false,
  remindBefore: DEFAULTS.remindBefore,
  morningSummary: DEFAULTS.morningSummary,
  hideOnLockScreen: false,
  calendar: false,
  calendarAsked: false,
  notificationsAsked: false,
  analytics: true,
  onboarded: false,
};

let current: Settings = { ...defaults };
const listeners = new Set<() => void>();

export async function loadSettings() {
  const raw = await db.getKV('settings');
  try {
    current = { ...defaults, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    current = { ...defaults };
  }
  listeners.forEach((f) => f());
}

export const settings = () => current;

export async function setSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  listeners.forEach((f) => f());
  await db.setKV('settings', JSON.stringify(current));
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => current,
  );
}
