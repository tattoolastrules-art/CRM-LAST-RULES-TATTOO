# Cómo hacer un video tutorial del CRM (Last Rules OS 2.0)

Proceso probado el 8-dic-2026 con los tutoriales de **Administradores** (5:42) y **Artistas** (3:40).
Formato: vertical 1080×1920, 30 fps, voz en español de Colombia, música de fondo, intro PRODY-G STUDIOS
(agujero negro + infinito) y cierre con prodygstudios.com.

## Quién hace qué
| Paso | Quién |
|---|---|
| Guion nuevo (qué decir y mostrar) | Claude (con el OK de Chato) |
| Voz en ElevenLabs | Navegador «Chrome · Prody-G Studios», sesión de Chato, gasta créditos |
| Intro nueva en Google Flow | Solo si Chato la pide; cada aprobación gasta 20 créditos. Hoy se reutiliza la intro actual |
| Grabar el CRM, armar y renderizar | INFINITUM / Claude, con los scripts (mecánico) |
| Revisar que quedó bien (hojas de contacto) | Claude |
| Subir a Drive y enviar | Con el OK de Chato para cada envío; el envío queda en seguimiento (rutina #3697) |

## Archivos
- `scripts/tutorial/guion.json` (admin) y `guion-artistas.json`: escenas con id y texto narrado.
- `scripts/tutorial/tandas.json` y `tandas-artistas.json`: el guion partido en 2 tandas de ~1.550 caracteres
  para ElevenLabs. Va con la etiqueta `[warm, clear, friendly Colombian presenter, calm explanatory pace, smiling]`
  y `[long pause]` entre escenas.
- `scripts/tutorial/graba.mjs`: graba cada escena del CRM local en Chrome headless (CDP) a 390×844.
  Las acciones de cada escena están en los objetos `ESCENAS` (admin) y `ARTISTAS`.
- `scripts/tutorial/cortar-voz.mjs`: corta las tandas de voz en un mp3 por escena y mide las duraciones.
- `scripts/tutorial/cuadros-a-video.mjs`: convierte los cuadros grabados en mp4 por escena y escribe
  `tutorial-video/editor/src/escenas*.json`.
- `scripts/tutorial/hoja.mjs`: hojas de contacto (jpg) para revisar cada escena sin ver el video entero.
- `scripts/tutorial/render-partes.sh`: render por tramos de 1.800 cuadros con reintentos, unidos sin recodificar.
- `tutorial-video/editor/`: proyecto Remotion 4.0.549. Composiciones `TutorialAdmin` y `TutorialArtistas`
  en `src/Root.tsx`; plantilla en `src/Tutorial.tsx` (`variante` = "admin" | "artistas").
  Intro: `public/prodyg-logo.mp4`.
- Variante: la variable `TUT` (vacía = admin; `TUT=artistas`) cambia carpetas y archivos (`voz-artistas`,
  `cuadros-artistas`, `escenas-artistas`…).

## Pasos
1. **CRM de demo local.** Arrancar `node scripts/dev-local.mjs` (puerto 3005, `LR_LOCAL=1`), luego
   `node scripts/demo-tutorial.mjs`. Esto reinicia usuarios, leads, chats, citas y planner de prueba; no toca
   `content.json`. La clave de prueba está en `data/.demo-clave`: nunca se escribe en chats ni en mensajes.
   Usuarios: chato y alejandro son admin; jose y fabian son artista.
2. **Guion.** Editar o crear `guion[-x].json` y `tandas[-x].json`. Lo que muestra cada escena debe coincidir con
   lo que el rol realmente puede hacer en el CRM.
3. **Voz (ElevenLabs, voz «Last Rules OS», Eleven v4).**
   - Para limpiar el editor: clic real y luego ctrl+a y suprimir; el selectAll por JS no borra.
   - Para pegar: un evento de pegado (ClipboardEvent).
   - Para descargar: clic real en el ícono de descarga de «Generación 1». La descarga por enlace blob no funciona.
   - Guardar como `tutorial-video/voz[-x]/tanda1.mp3` y `tanda2.mp3`.
4. **Cortar la voz:** `TUT=x node scripts/tutorial/cortar-voz.mjs`.
5. **Grabar el CRM:** `TUT=x node scripts/tutorial/graba.mjs` (o con ids de escena para regrabar una sola).
   Usa el usuario del rol (artistas: jose). La duración de cada escena sale de la voz.
6. **Cuadros a video:** `TUT=x node scripts/tutorial/cuadros-a-video.mjs`. Es largo: correrlo en segundo plano.
7. **Revisar:** `TUT=x node scripts/tutorial/hoja.mjs <ids>` y mirar las hojas de contacto.
8. **Composición:** si es una variante nueva, agregarla en `Tutorial.tsx` (LISTAS, SUF, PARA, TITULO) y en
   `Root.tsx` con su duración.
9. **Render:** `bash scripts/tutorial/render-partes.sh TutorialArtistas "tutorial-video/Tutorial Last Rules OS 2.0 - Artistas.mp4"`.
10. **Verificar** que el mp4 decodifica completo (ffmpeg `-v error -f null -`) y revisar 3–4 cuadros.
11. **Entregar.** Drive de Last Rules (tattoolastrules@gmail.com, «Chrome · Last Rules»):
    `Administrador › Tutoriales` y `Artistas › Tutoriales`, compartidas por enlace como Lector.
    Para subir: Nuevo › Subir archivo (o alt+c y luego u). En el cuadro «Abrir», pegar la ruta y Enter.

## Errores ya resueltos
- **Disco C: lleno:** Chrome se queda sin memoria, aparece EPIPE del compositor y WhatsApp abre en blanco.
  Usar TEMP en `E:\render-tmp` (el script ya lo hace) y borrar `tutorial-video/cuadros*` después del render.
  Antes de empezar, revisar el espacio libre con `df -h /c`.
- **FFmpeg se cae al 80 % en render completo** (código 3221225794): por eso se renderiza por tramos.
- **Tarjetas que parpadean en la grabación:** la función `tarjeta` de graba.mjs actualiza el innerHTML en vez de
  recrear el elemento.
- **WhatsApp de escritorio en blanco:** al reiniciarlo pidió volver a vincular con QR, y eso lo hace Chato con el
  celular. Antes de pegar, verificar el nombre del chat arriba: puede quedar abierta una difusión de 181 personas.
- **Variantes horizontales:** la intro va en franja 16:9 dentro del video vertical; Chato aprobó dejarla así.

## Cómo pedirlo
«Haz un tutorial de [rol/módulo] del CRM como el de artistas». Claude o INFINITUM proponen el guion, Chato lo
aprueba, y luego se siguen los pasos 3 a 11.
