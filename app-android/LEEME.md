# Rumbo para Android (Capacitor)

Esta carpeta convierte la app web de la raíz del repo (`index.html`) en una app Android.
La app va **adentro** del APK, así que no depende de Chrome ni de internet para abrir.

## Cómo conseguir el APK (sin instalar nada)

1. En GitHub, entrá a **Actions** > **APK de Rumbo (Android)**.
2. Abrí la última ejecución con tilde verde (o tocá **Run workflow** para generar una nueva).
3. Abajo, en **Artifacts**, descargá **Rumbo-apk**. Es un `.zip` con `Rumbo-debug.apk` adentro.
4. Pasá el `.apk` al celular e instalalo (permitir instalar desde esa fuente).

Cada vez que cambia `index.html` (o algo de esta carpeta), GitHub vuelve a compilar el APK solo.

## Importante

- **Es una app distinta de la web.** Los datos no pasan solos: en la versión web usá
  Ajustes > Respaldo > Generar y Copiar, y en el APK, Ajustes > Respaldo > Restaurar.
- Si tenés instalado el APK de PWABuilder, desinstalalo antes: usan otro ID y no se pisan, pero evita confusiones.
- Los APK nuevos se instalan **encima** del anterior y conservan los datos (usan siempre la misma llave de prueba, `android/app/debug-prueba.keystore`).
- Este APK está firmado con una llave de **prueba** (debug). Sirve para tu celular y para testers.
  Para Play Store hace falta una llave propia y un `.aab`; eso es el paso siguiente.
- ID de la app: `io.github.mgrosasschulz_max.munin` (en `capacitor.config.json`). Se puede cambiar
  hasta que se publique en Play Store; después queda fijo.

## Qué cambia respecto de la web

- Exportar CSV o calendario abre el menú **Compartir** de Android (Drive, WhatsApp, mail, Archivos).
- **Desbloqueo con huella:** en Ajustes > Seguridad, con un PIN creado, tocá *Desbloquear con huella > Activar*.
  Desde ahí, Finanzas, el patrimonio de Hoy y el borrado de datos aceptan la huella. El PIN sigue sirviendo siempre.
- **Dictado:** `RumboVozPlugin.java` usa el reconocedor de voz del teléfono sin abrir otra ventana. Sigue escuchando en las pausas.
- **Comprobantes:** «Foto» abre la cámara; ML Kit lee el texto en el teléfono. `RumboImagenPlugin.java` convierte las fotos HEIC y borra las copias de la cámara.

## Para quien programe

```bash
cd app-android
npm ci
npm run sync          # copia ../index.html a www/ y sincroniza Android
npm run icons         # regenera íconos desde ../munin-maskable-512.png (ImageMagick)
cd android && ./gradlew assembleDebug
```

Requiere Node 24+ y JDK 21.

## Idiomas

La app está en español, inglés, portugués, italiano y francés. El texto en español va en `index.html` dentro de `tr('…')` y las traducciones en `i18n.js` (en la raíz). Si se agrega o cambia un texto, hay que sumar su línea en `i18n.js`; si falta, se ve en español. Los identificadores internos (`'hoy'`, `'blue'`, etc.) no llevan `tr`. Al final de `i18n.js` está `rumboVoz`, que adapta los comandos de voz de cada idioma.
