// Copia la app web de la raíz del repo a www/ para empaquetarla en Android.
// La raíz sigue siendo la fuente única: GitHub Pages y el APK usan el mismo index.html.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..');
const root = join(app, '..');
const www = join(app, 'www');

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });

for (const f of ['i18n.js', 'sync.js', 'seguro.js', 'privacidad.html', 'manifest.webmanifest', 'munin-192.png', 'munin-512.png', 'munin-maskable-512.png']) {
  cpSync(join(root, f), join(www, f));
}
cpSync(join(app, 'native.js'), join(www, 'native.js'));
cpSync(join(root, 'est'), join(www, 'est'), { recursive: true }); // fondos de los estilos

let html = readFileSync(join(root, 'index.html'), 'utf8');
// Dentro del APK no hace falta el service worker: la app ya viaja adentro.
const sw = /<script>if\('serviceWorker' in navigator[\s\S]*?<\/script>/;
if (!sw.test(html)) throw new Error('No encontré el registro del service worker en index.html');
html = html.replace(sw, '');
// El puente nativo tiene que cargarse antes que la app.
if (!html.includes('<head>')) throw new Error('index.html no tiene <head>');
html = html.replace('<head>', '<head>\n<script src="native.js"></script>');
writeFileSync(join(www, 'index.html'), html);
console.log('www/ listo');
