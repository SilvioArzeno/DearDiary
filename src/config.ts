// Every default you may want to change lives here. Pure data: app.config.ts imports it too.
export const APP = {
  name: 'Mi Agenda',
  slug: 'mi-agenda',
  scheme: 'miagenda',
  bundleId: 'com.monolabs.miagenda', // iOS bundle ID and Android package
  version: '1.0.0',
};

export const DEFAULTS = {
  remindBefore: 30, // minutes before a timed item; a second notification fires at the time
  morningSummary: '08:00', // for items without a time
  eventMinutes: 60, // phone calendar event length
  calendarDaysAhead: 90, // repeated items: one event per occurrence for this many days
  maxPendingNotifications: 60, // iOS keeps 64; leave room
  undoSteps: 30,
  doubleTapMs: 600, // a second tap on the mic within this time is ignored
  understandTimeoutMs: 30_000,
};

// Speech recognition: first supported wins.
export const SPEECH_LOCALES = ['es-DO', 'es-US', 'es-MX', 'es-419', 'es-ES'];

export const LEGAL = {
  privacy: 'https://monolabs.example/miagenda/privacidad',
  terms: 'https://monolabs.example/miagenda/terminos',
  deleteAccount: 'https://monolabs.example/miagenda/borrar-cuenta',
};
