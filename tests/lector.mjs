// Carga el lector de avisos y mails desde index.html, sin el resto de la app.
import fs from 'node:fs';
export function lector(html, hoy = '2026-12-31') {
  const s = fs.readFileSync(html, 'utf8').split('\n');
  const a = s.findIndex(l => l.startsWith('const OCR_MES')), b = s.findIndex(l => l.startsWith('function bqDup'));
  const iso = d => d.toISOString().slice(0, 10);
  const HB = { add(d, n) { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return iso(x); } };
  return new Function('tr', 'iso', 'today', 'HB', 'BASE', s.slice(a, b).join('\n') + ';return {mailParse,mailJuntar,bqParse,ocrParse}')(x => x, iso, hoy, HB, 'ARS');
}
