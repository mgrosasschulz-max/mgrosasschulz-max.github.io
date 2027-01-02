// Política de contenido (CSP): la página solo puede ejecutar los scripts de Rumbo. Los que van dentro de index.html se permiten
// por su huella, así que hay que correr esto cada vez que cambia index.html:  node herramientas/csp.mjs
// (tests/seguridad.test.mjs avisa si quedó vieja).
import fs from 'node:fs';
import { createHash } from 'node:crypto';
export const MARCA = /<meta http-equiv="Content-Security-Policy" content="[^"]*">\n?/;
export function politica(html, sync) {
  const h = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  const drive = !/const DRIVE_CID='';/.test(sync); // la sincronización con Drive necesita hablar con Google
  return ["default-src 'none'", `script-src 'self' ${h.join(' ')}${drive ? ' https://accounts.google.com/gsi/client' : ''}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com${drive ? ' https://accounts.google.com/gsi/style' : ''}`, 'font-src https://fonts.gstatic.com', "img-src 'self' data: blob:",
    `connect-src 'self' https://dolarapi.com https://*.dolarapi.com https://open.er-api.com${drive ? ' https://www.googleapis.com https://accounts.google.com/gsi/' : ''}`,
    `frame-src ${drive ? 'https://accounts.google.com/gsi/' : "'none'"}`, "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"].join('; ');
}
if (import.meta.url === 'file://' + process.argv[1]) {
  const p = new URL('../index.html', import.meta.url), s = new URL('../sync.js', import.meta.url);
  let t = fs.readFileSync(p, 'utf8').replace(MARCA, '');
  const m = `<meta http-equiv="Content-Security-Policy" content="${politica(t, fs.readFileSync(s, 'utf8'))}">\n`;
  t = t.replace(/(<meta charset="[^"]*">\n?)/i, (x) => x.replace(/\n?$/, '\n') + m);
  if (!MARCA.test(t)) throw new Error('No encontré <meta charset> en index.html');
  fs.writeFileSync(p, t); console.log(m);
}
