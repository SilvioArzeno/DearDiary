// System permission texts (Spanish). Pure data: app.config.ts imports it.
// They must match what the app really does; see docs/STORE.md.
export const PERMISSIONS = {
  microphone:
    'Mi Agenda usa el micrófono solo mientras tú lo enciendes con un toque, para escuchar lo que quieres anotar. No graba ni guarda el audio.',
  speech:
    'Mi Agenda convierte lo que dices en texto con el reconocimiento de voz del teléfono. Apple puede procesar tu voz para hacerlo. El texto se usa para entender qué anotar en tu agenda.',
  calendar:
    'Mi Agenda crea un calendario propio llamado “Mi Agenda” y escribe ahí tus citas con hora, para que también las veas en el calendario del teléfono. Necesita poder cambiarlas y borrarlas cuando tú las cambias. No lee ni toca tus otros calendarios.',
};
