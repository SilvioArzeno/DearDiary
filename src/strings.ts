// Every user-facing string. Spanish, addressing the user as "tú".
// To add a language, copy this object, translate it, and pick it in `s` below.
// Strings shared with the server (core.ts: month/day names, list replies) stay in core.ts.

const es = {
  // Main screen
  weekOf: (from: string, to: string) => `Semana del ${from} al ${to}`,
  monthHint: 'Toca un día para ver su semana.',
  prev: 'Anterior',
  next: 'Siguiente',
  prevWeek: 'Semana anterior',
  nextWeek: 'Semana siguiente',
  prevMonth: 'Mes anterior',
  nextMonth: 'Mes siguiente',
  today: 'Hoy',
  week: 'Semana',
  month: 'Mes',
  free: 'Libre',
  settings: 'Ajustes',
  weekdaysShort: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
  more: (n: number) => `y ${n} más`,
  dayLabel: (day: string, n: number) => `${day}, ${n} ${n === 1 ? 'punto' : 'puntos'}`,
  dayHeader: (day: string, isToday: boolean) => (isToday ? `Hoy, ${day}` : day),
  markDone: (t: string) => `Hecho: ${t}`,
  markPending: (t: string) => `Marcar pendiente: ${t}`,
  remove: (t: string) => `Quitar ${t}`,
  doneState: 'hecho',
  recentChanges: 'Últimos cambios',

  // What can I say
  helpTitle: 'Qué puedo decir',
  help: [
    ['La semana completa', '“El 26 tengo dentista a las tres, el 27 almuerzo con Ana, y el 28 pagar la luz”'],
    ['Cosas que se repiten', '“Pagar el alquiler el primero de cada mes”. O después de anotar algo: “ponlo todos los meses”'],
    ['Cambiar algo que ya está', '“Cambia pago apartamento Punta Cana al 28”, “El almuerzo es a la una, no a las doce”'],
    ['Marcar como hecho', '“Marca pago apartamento Punta Cana como hecho”'],
    ['Quitar uno o todos', '“Quita solo el de este viernes”, “Ya no quiero ese más nunca”'],
    ['Avisos', '“Avísame una hora antes”, “Ese sin aviso”'],
    ['Preguntar', '“¿Qué tengo esta semana?”, “¿Cuándo me toca el dentista?”, “Léeme lo de mañana”'],
    ['El micrófono', 'Un toque lo enciende y otro lo apaga y envía. Puedes hacer pausas: no se apaga solo.'],
  ] as [string, string][],

  // Dock
  hello: 'Toca una vez y háblame normal.',
  status: {
    off: 'Toca para hablar',
    listening: 'Te escucho. Toca otra vez para enviar.',
    thinking: 'Un momento',
    speaking: 'Toca para callar',
  },
  tapToAnswer: 'Toca para contestar',
  micLabel: { off: 'Hablar', listening: 'Terminar y enviar', thinking: 'Un momento', speaking: 'Callar' },
  listeningEmpty: 'Dime, te escucho.',
  understanding: 'Entendiendo…',
  you: (t: string) => `Tú: “${t}”`,
  nothingHeard: 'No escuché nada. Toca y prueba otra vez.',
  notUnderstood: 'No entendí qué anotar. Toca y dímelo otra vez.',
  undo: 'Deshacer',
  undone: 'Listo, lo deshice.',
  nothingToUndo: 'No hay nada que deshacer.',
  stop: 'Apagar',
  discard: 'Borrar',
  discarded: 'Listo, lo borré. Toca para empezar otra vez.',
  stoppedKept: 'Apagué el micrófono. No perdí lo que dijiste: toca para seguir, o envíalo.',
  send: 'Enviar',
  retry: 'Reintentar',
  someNotSaved: (n: number) =>
    n === 1 ? 'Una cosa no la pude guardar. Dímela otra vez.' : `${n} cosas no las pude guardar. Dímelas otra vez.`,
  keptSuffix: ' No perdí lo que dijiste: toca para seguir.',
  interrupted: {
    background: 'El micrófono se apagó porque saliste de la agenda.',
    call: 'El micrófono se apagó por una llamada.',
    audio: 'El micrófono se apagó porque otro sonido lo interrumpió.',
    system: 'El teléfono apagó el micrófono.',
  },
  voiceErrors: {
    permission: 'No tengo permiso para usar el micrófono. Permítelo en Ajustes del teléfono.',
    unavailable: 'Este teléfono no tiene reconocimiento de voz. En Android, instala o activa “Google” o “Speech Services by Google”.',
    network: 'No puedo escuchar sin internet en este teléfono.',
    busy: 'El micrófono está ocupado. Toca otra vez.',
    generic: 'No pude encender el micrófono. Toca otra vez.',
  },

  // Understanding failures. Never "saved" anything when these show.
  fail: {
    offline: 'Sin internet no puedo entender cosas nuevas. Lo que ves en la agenda sí funciona. No anoté nada.',
    timeout: 'Claude tardó demasiado. No anoté nada.',
    limit: 'Llegaste al límite de hoy. Mañana puedes seguir. No anoté nada.',
    burst: 'Vas muy rápido. Espera un momento y toca Reintentar. No anoté nada.',
    paused: 'El servicio está en pausa por hoy. No anoté nada.',
    consent: 'Necesito tu permiso para usar Claude. No anoté nada.',
    signin: 'Tienes que entrar a tu cuenta para que te entienda. No anoté nada.',
    upgrade: 'Hay una versión nueva de la agenda. Actualízala para seguir. No anoté nada.',
    notConfigured: 'Esta copia de la agenda no está conectada al servidor. No anoté nada.',
    generic: 'Algo falló y no anoté nada. Toca Reintentar.',
  },

  // Log entries in the dock (core.ts LogKind -> shown as is)
  logLine: (k: string, t: string, day: string, time: string | null, rep: string | null) =>
    `${t}, ${day}${time ? ', ' + time : ''}${rep ? ' (' + rep + ')' : ''}`,
};

export type Strings = typeof es;
export const s: Strings = es;
