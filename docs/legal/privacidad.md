> **BORRADOR — debe revisarlo un abogado antes de publicarse.**
>
> Los textos entre corchetes, como `[RAZÓN SOCIAL]`, faltan por completar. No publique este documento con corchetes.

# Política de privacidad de Mi Agenda

**Última actualización:** [FECHA DE PUBLICACIÓN]

Mi Agenda es una agenda que puedes usar con tu voz. Aquí te explicamos, con palabras sencillas, qué datos tuyos usamos, para qué, con quién los compartimos, cuánto tiempo los guardamos y cómo puedes borrarlos.

Si algo no te queda claro, escríbenos a **[CORREO DE CONTACTO]**. Te contestamos en español.

---

## 1. Quiénes somos

Mi Agenda la hace **Monolabs** (**[RAZÓN SOCIAL]**), con domicilio en **[DIRECCIÓN]**, **[PAÍS/JURISDICCIÓN]**.

Nosotros decidimos para qué y cómo se usan tus datos en Mi Agenda. Por eso somos los **responsables** de tus datos.

- Correo para temas de privacidad: **[CORREO DE CONTACTO]**
- [SI APLICA: Representante en la Unión Europea: [NOMBRE Y DIRECCIÓN DEL REPRESENTANTE]]

---

## 2. Lo más importante, en pocas palabras

- **No grabamos ni guardamos tu voz.** El teléfono convierte lo que dices en texto.
- Para entender lo que pides, enviamos **ese texto** y las citas relacionadas de tu agenda a nuestro servidor, que se lo pasa a un servicio de inteligencia artificial (Anthropic). **Antes de hacerlo te pedimos permiso** y tú tocas "Acepto".
- **Nuestro servidor no guarda** lo que dijiste ni lo que respondió la inteligencia artificial. Solo cuenta cuántos pedidos haces y cuánto cuestan.
- **No vendemos tus datos.** No mostramos anuncios. No te seguimos en otras aplicaciones ni sitios web.
- Puedes **descargar tu agenda** y **borrar tu cuenta** desde la aplicación cuando quieras.

---

## 3. Qué datos usamos y para qué

### 3.1 Tu cuenta

Para entrar puedes usar **Iniciar sesión con Apple** (en iPhone), **Google**, o **correo y contraseña**.

| Dato | Para qué |
|---|---|
| Tu correo electrónico | Para crear tu cuenta y dejarte entrar. Si usas correo y contraseña, te enviamos un código de 6 números para confirmar que el correo es tuyo. |
| Tu contraseña (solo si entras con correo) | Para dejarte entrar. Se guarda cifrada; nadie puede leerla. |
| Tu nombre | Solo si Apple nos lo da la primera vez que entras con Apple. No lo pedimos de otra forma. [EQUIPO: CONFIRMAR. HOY EL SERVIDOR TAMBIÉN GUARDA EL NOMBRE (Y EL ENLACE A LA FOTO) QUE DA GOOGLE. O SE CAMBIA EL CÓDIGO, O ESTA FILA DEBE DECIR "si Apple o Google nos lo dan". VER docs/STORE.md.] |
| Un número de usuario | Un código interno que identifica tu cuenta. |
| La sesión abierta | Se guarda en el almacenamiento seguro de tu teléfono para que no tengas que entrar cada vez. |

Si usas "Ocultar mi correo" de Apple, recibimos un correo de reenvío de Apple, no tu correo real.

Si entras con Apple, guardamos en nuestro servidor un permiso técnico que da Apple (se llama "token"). **Lo usamos solo para avisarle a Apple cuando borras tu cuenta**, como Apple exige.

### 3.2 Tu agenda

Tus citas, recordatorios y tareas: el título, la fecha, la hora, si se repite, si ya está hecha y el aviso que elegiste.

- Se guardan **en tu teléfono**.
- También se guardan **en nuestro servidor** (Supabase), para que no las pierdas si cambias de teléfono y para verlas en varios teléfonos con la misma cuenta.

Lo que escribas o digas en tu agenda puede incluir datos personales (por ejemplo, "cita con el cardiólogo"). Te recomendamos no anotar datos muy delicados si no hace falta. Solo usamos tu agenda para darte el servicio.

### 3.3 Tu voz y lo que dices

Cuando tocas el micrófono, el teléfono escucha hasta que vuelves a tocar.

- **El reconocimiento de voz lo hace tu teléfono**: en iPhone, el reconocimiento de voz de **Apple**; en Android, el servicio de voz de **Google** (u otro que tengas instalado). Según tu teléfono, tu voz puede procesarse en el mismo teléfono o en los servidores de Apple o de Google. Ellos lo hacen según sus propias políticas de privacidad.
- **Mi Agenda no graba ni guarda el audio** y no lo envía a nuestro servidor.
- Lo que recibimos es **el texto** de lo que dijiste.

Cuando Mi Agenda te lee algo en voz alta, usa la voz del propio teléfono.

### 3.4 Lo que enviamos a la inteligencia artificial (solo con tu permiso)

Para entender lo que pides ("ponme el médico el martes a las 10"), Mi Agenda usa un modelo de inteligencia artificial llamado **Claude** (de la empresa **Anthropic**).

**Antes de la primera vez te mostramos qué se envía y te pedimos permiso.** Solo si tocas **"Acepto"** se envía algo. Guardamos la fecha y la versión del texto que aceptaste.

Cada vez que haces un pedido, enviamos a nuestro servidor, y nuestro servidor a Anthropic:

- El **texto** de lo que dijiste o escribiste.
- Tu **fecha y hora** y tu **zona horaria**, para entender "mañana" o "el martes".
- Las **últimas 8 frases** de la conversación (lo que dijiste y lo que respondió la aplicación), para entender cosas como "no, mejor a las 11".
- Las **citas de tu agenda que tienen que ver con el pedido**: título, fecha, hora y cómo se repiten.

**No enviamos** tu nombre, tu correo ni tu audio.

**Nuestro servidor no guarda ni anota** ese texto, ni lo que se envía a Anthropic, ni lo que responde. Solo guarda **números**: cuántos pedidos hiciste cada día, cuántas "palabras" (tokens) se usaron y cuánto costó.

Anthropic recibe esos datos como proveedor nuestro. Según sus reglas para clientes empresariales, **no los usa para entrenar sus modelos** y **los borra de sus sistemas en un máximo de 30 días**, salvo que deba guardarlos más tiempo por ley o para revisar un posible mal uso de su servicio. [VERIFICAR CONDICIONES VIGENTES DEL CONTRATO CON ANTHROPIC ANTES DE PUBLICAR.]

**Si no aceptas**, puedes seguir viendo tu agenda y usarla tocando la pantalla, pero no podrás pedir cosas con la voz. Puedes retirar tu permiso cuando quieras en **Ajustes** [CONFIRMAR NOMBRE EXACTO DE LA OPCIÓN] o escribiéndonos. Retirar el permiso no afecta lo que ya se hizo antes.

### 3.5 Estadísticas de uso (puedes apagarlas)

Usamos **PostHog** para saber cómo se usa la aplicación y arreglar problemas. Por ejemplo: qué pantallas se abren, cuántas citas se crean, cuánto tarda una respuesta o si algo falló.

- **Nunca enviamos** el título de tus citas, lo que dijiste, lo que se envió a la inteligencia artificial, sus respuestas, tu nombre ni tu correo. Solo **números, categorías, tiempos y respuestas de sí o no**.
- Las estadísticas van unidas a tu **número de usuario** (no a tu nombre ni a tu correo).
- PostHog también puede registrar **grabaciones de la pantalla** de la aplicación para ver dónde se traba la gente. En esas grabaciones **todo el texto, lo que escribes y las imágenes se tapan** antes de salir del teléfono.
- Registramos **errores** de la aplicación para poder arreglarlos.
- Usamos PostHog para encender o apagar funciones de la aplicación.
- Nuestro servidor también envía a PostHog datos técnicos de cada pedido a la inteligencia artificial (cuánto tardó, cuántos tokens usó, cuánto costó), **sin el contenido**.

**Puedes apagar las estadísticas** en **Ajustes**. [CONFIRMAR SI LAS ESTADÍSTICAS VIENEN ENCENDIDAS O APAGADAS AL EMPEZAR, Y SI SE PIDE PERMISO ANTES. VER NOTA EN docs/STORE.md.]

No usamos identificadores de publicidad. No te seguimos en otras aplicaciones ni sitios web.

### 3.6 Suscripción (si la compras)

Si compras **Mi Agenda Pro**, el pago lo hace **Apple (App Store)** o **Google (Google Play)**. **Nosotros nunca vemos tu tarjeta.**

Usamos **RevenueCat** para saber si tu suscripción está activa. RevenueCat recibe tu número de usuario y la información de la compra que le dan Apple o Google (qué plan, cuándo empieza y cuándo vence). RevenueCat nos avisa de los cambios y también envía a PostHog datos de ingresos (por ejemplo, "se renovó un plan anual"), unidos a tu número de usuario.

En nuestro servidor guardamos tu **plan** (gratis o Pro) y la **fecha en que vence**.

### 3.7 Datos que se quedan en tu teléfono

- Tu agenda (en una base de datos del teléfono) y tus ajustes.
- **Avisos**: los recordatorios los programa el propio teléfono. No usamos un servidor de notificaciones.
- **Calendario del teléfono (opcional)**: si lo activas, Mi Agenda crea un calendario propio llamado "Mi Agenda" y escribe ahí tus citas con hora. **Solo escribe en ese calendario. No lee tus otros calendarios** y no envía nada de tu calendario a nuestro servidor.
- En Android, Mi Agenda usa **alarmas exactas** para que los avisos suenen a la hora justa, y vuelve a programarlos si apagas y prendes el teléfono.

### 3.8 Datos técnicos

Como cualquier servicio en internet, cuando tu teléfono se conecta a nuestros proveedores, ellos reciben datos técnicos como la **dirección IP**, el tipo de teléfono y la versión del sistema. Los usan para que el servicio funcione y sea seguro, y los guardan por poco tiempo en sus registros [PLAZO SEGÚN PLAN DE SUPABASE/POSTHOG]. [DECIDIR SI SE DESACTIVA LA UBICACIÓN APROXIMADA POR IP EN POSTHOG. VER docs/STORE.md.]

---

## 4. Por qué podemos usar tus datos (bases legales)

- **Para darte el servicio que pediste** (tu cuenta, tu agenda, la sincronización, los avisos y tu suscripción).
- **Con tu permiso** (enviar tus pedidos a la inteligencia artificial; las estadísticas, donde la ley pide permiso). Puedes retirar el permiso cuando quieras.
- **Por un interés legítimo** (mantener el servicio seguro, evitar abusos, arreglar errores), siempre que no pese más tu derecho a la privacidad.
- **Para cumplir la ley** (por ejemplo, guardar registros de compras cuando la ley lo exige).

---

## 5. Con quién compartimos tus datos

**No vendemos ni alquilamos tus datos.** Solo los compartimos con estas empresas, que trabajan para nosotros y solo pueden usarlos para darte el servicio:

| Empresa | Qué recibe | Para qué |
|---|---|---|
| **Supabase** (alojamiento, base de datos y cuentas) | Tu correo, nombre (si Apple lo dio), número de usuario, contraseña cifrada, tu agenda, tu plan, tu zona horaria, la fecha de tu permiso, tu elección sobre estadísticas, los contadores de uso, el token de Apple, y datos técnicos de conexión. El texto de tus pedidos pasa por nuestro servidor en Supabase, pero no se guarda. | Guardar tu cuenta y tu agenda, y hacer funcionar nuestro servidor. |
| **Anthropic** (inteligencia artificial Claude) | Solo con tu permiso: el texto de tu pedido, tu fecha, hora y zona horaria, las últimas 8 frases de la conversación y las citas relacionadas. | Entender lo que pides y preparar los cambios en tu agenda. |
| **PostHog** (estadísticas) | Tu número de usuario, eventos de uso (números, categorías, tiempos, sí/no), errores, grabaciones de pantalla con el texto tapado, datos técnicos del teléfono, datos técnicos de los pedidos a la inteligencia artificial sin contenido, y datos de ingresos que envía RevenueCat. | Entender cómo se usa la aplicación, arreglar errores y encender o apagar funciones. |
| **RevenueCat** (suscripciones) | Tu número de usuario y la información de tus compras. | Saber si tienes Mi Agenda Pro activa. |
| **Apple** | Si entras con Apple: lo necesario para iniciar sesión. Si compras en el App Store: tu compra. En iPhone, tu voz para convertirla en texto (lo hace el sistema del teléfono). | Iniciar sesión, cobrar y reconocer tu voz. |
| **Google** | Si entras con Google: lo necesario para iniciar sesión. Si compras en Google Play: tu compra. En Android, tu voz para convertirla en texto (lo hace el servicio de voz del teléfono). | Iniciar sesión, cobrar y reconocer tu voz. |

Apple y Google también tratan tus datos según sus propias políticas de privacidad, porque tú usas sus servicios directamente.

Exigimos a nuestros proveedores, por contrato, que protejan tus datos **al menos tanto como se explica en esta política**, y que solo los usen siguiendo nuestras instrucciones.

También podríamos entregar datos si una ley o un juez nos obliga, o si la empresa cambia de dueño (en ese caso te avisaremos, y esta política seguirá protegiendo tus datos).

---

## 6. Datos que salen de tu país

Nuestros proveedores pueden guardar o tratar tus datos fuera de tu país, sobre todo en **Estados Unidos** [Y/O: [REGIÓN DEL PROYECTO DE SUPABASE], [REGIÓN DE POSTHOG: EE. UU. O UNIÓN EUROPEA]].

Cuando eso pasa, usamos las protecciones que pide la ley, como las **cláusulas contractuales tipo** aprobadas por la Comisión Europea u otros acuerdos de protección de datos con cada proveedor. Puedes pedirnos una copia escribiendo a [CORREO DE CONTACTO].

---

## 7. Cuánto tiempo guardamos tus datos

| Dato | Cuánto tiempo |
|---|---|
| Cuenta, perfil y agenda en nuestro servidor | Mientras tengas tu cuenta. Al borrar la cuenta se borran. |
| Copias de seguridad del servidor | Se borran solas en un máximo de [NÚMERO] días. |
| Texto de tus pedidos y respuestas en nuestro servidor | **No se guardan.** Solo pasan por el servidor mientras se atiende el pedido. |
| Texto de tus pedidos en Anthropic | Hasta 30 días, salvo las excepciones del punto 3.4. |
| Contadores de uso diario | Mientras tengas tu cuenta. Al borrarla se borran. Podemos guardar **totales generales** (por ejemplo, "cuántos pedidos hubo ayer en total") que **no te identifican**. |
| Estadísticas en PostHog | [PLAZO DE RETENCIÓN CONFIGURADO EN POSTHOG]. [CONFIRMAR SI SE BORRAN AL BORRAR LA CUENTA.] |
| Información de compras (RevenueCat, Apple, Google) | El tiempo que exijan las leyes de impuestos y contabilidad. [CONFIRMAR PLAZO.] |
| Token de Apple | Hasta que borras tu cuenta. En ese momento se lo devolvemos a Apple para anularlo y lo borramos. |
| Registros técnicos (IP) de los proveedores | Poco tiempo, normalmente unos días. [CONFIRMAR.] |
| Datos en tu teléfono | Hasta que los borres o desinstales la aplicación. |
| Calendario "Mi Agenda" en tu teléfono | Queda en tu teléfono hasta que lo borres desde la aplicación o desde el calendario del teléfono. [CONFIRMAR COMPORTAMIENTO AL BORRAR LA CUENTA.] |

---

## 8. Cómo descargar o borrar tus datos

### Descargar tu agenda

En **Ajustes → Descargar mis datos**, la aplicación crea un archivo con toda tu agenda (en formato JSON) que puedes guardar o enviar.

Si quieres una copia de **todos** los datos que tenemos de ti (no solo la agenda), escríbenos a [CORREO DE CONTACTO].

### Borrar tu cuenta

En **Ajustes → Borrar mi cuenta**. Al confirmar:

- Borramos tu cuenta, tu perfil, tu agenda y tus contadores de uso de nuestro servidor.
- Si entraste con Apple, le pedimos a Apple que anule el permiso de Mi Agenda.
- **Esto no se puede deshacer.**

Si ya no tienes la aplicación, puedes pedir que borremos tu cuenta en: **[URL DE BORRAR CUENTA]** o escribiendo a [CORREO DE CONTACTO].

**Importante:** borrar la cuenta **no cancela tu suscripción** en el App Store o en Google Play. Debes cancelarla allí (ver los Términos de uso).

---

## 9. Tus derechos

Según dónde vivas, la ley te da estos derechos. **Te los damos a todas las personas, vivas donde vivas:**

- **Saber** qué datos tenemos de ti y recibir una copia (**acceso**).
- **Corregir** datos equivocados (**rectificación**).
- **Borrar** tus datos (**supresión** o **cancelación**).
- **Oponerte** a ciertos usos, o pedir que los **limitemos**.
- **Llevarte** tus datos en un formato que se pueda usar en otro lugar (**portabilidad**).
- **Retirar tu permiso** cuando quieras.
- **No ser tratada de forma distinta** por usar estos derechos.

**República Dominicana:** la **Ley No. 172-13**, que tiene por objeto la protección integral de los datos personales asentados en archivos, registros públicos, bancos de datos u otros medios técnicos de tratamiento de datos destinados a dar informes, sean estos públicos o privados (promulgada el 13 de diciembre de 2013), te da derecho a acceder, rectificar, cancelar y oponerte al uso de tus datos, y a la acción judicial de **hábeas data**. [ABOGADO: CONFIRMAR SI HAY REFORMA O LEY NUEVA VIGENTE Y AJUSTAR.]

**Unión Europea, Espacio Económico Europeo y Reino Unido:** tienes los derechos del Reglamento General de Protección de Datos (RGPD), y puedes reclamar ante la autoridad de protección de datos de tu país.

**California (EE. UU.) y otros estados:** tienes derecho a saber, borrar, corregir y a que no "vendamos" ni "compartamos" tus datos. **No vendemos ni compartimos tus datos** para publicidad. No usamos datos sensibles para hacer perfiles sobre ti.

**Cómo pedirlo:** escribe a **[CORREO DE CONTACTO]** desde el correo de tu cuenta. Puede que te pidamos confirmar que eres tú. Contestamos en un máximo de **[30] días** [AJUSTAR AL PLAZO LEGAL MÁS CORTO QUE APLIQUE]. Es gratis.

---

## 10. Niños

Mi Agenda **no está hecha para niños**. Está pensada para personas adultas. No recogemos a propósito datos de menores de 13 años (o de la edad mínima que diga la ley de tu país). Si crees que un niño nos dio datos, escríbenos y los borramos.

---

## 11. Seguridad

- Todo lo que sale de tu teléfono viaja **cifrado** (HTTPS).
- Tu sesión se guarda en el **almacenamiento seguro** del teléfono.
- En nuestro servidor, cada persona **solo puede ver sus propios datos**.
- Nuestro servidor no guarda el contenido de tus pedidos.

Ningún sistema es 100 % seguro. Si pasara algo grave con tus datos, te avisaremos como manda la ley.

---

## 12. Cambios a esta política

Si cambiamos esta política, pondremos la fecha nueva arriba. Si el cambio es importante (por ejemplo, si enviamos datos nuevos a la inteligencia artificial), **te avisaremos en la aplicación** y, si hace falta, **te volveremos a pedir permiso**.

---

## 13. Contacto

**Monolabs** ([RAZÓN SOCIAL])
[DIRECCIÓN]
[PAÍS/JURISDICCIÓN]
Correo: **[CORREO DE CONTACTO]**
