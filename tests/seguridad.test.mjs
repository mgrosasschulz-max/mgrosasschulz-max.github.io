// Cifrado de respaldos, limpieza de archivos ajenos y política de contenido.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MARCA, politica } from '../herramientas/csp.mjs';
const lee = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const SG = new Function('localStorage', 'window', 'document', lee('seguro.js') + ';return SG')({ getItem: () => null }, {}, { addEventListener() {} });

test('Respaldo cifrado: abre con la clave, no con otra, y no deja ver nada', async () => {
  const txt = JSON.stringify({ tasks: [{ t: 'Médico ñandú 😀' }] }), c = await SG.sella(txt, 'una clave bien larga'), o = JSON.parse(c);
  assert.ok(SG.cifrado(o)); assert.ok(c.startsWith('{"rumbo":2,')); assert.ok(!c.includes('Médico'));
  assert.equal(await SG.abre(o, 'una clave bien larga'), txt);
  await assert.rejects(SG.abre(o, 'una clave bien largA'));
  await assert.rejects(SG.abre({ ...o, dat: 'AAAA' + o.dat.slice(4) }, 'una clave bien larga'));
  await assert.rejects(SG.abre({ ...o, it: 1 }, 'una clave bien larga'));
});
test('La clave generada vale con o sin guiones y en minúsculas', async () => {
  const k = SG.generaClave(); assert.match(k, /^([A-HJ-NP-Z2-9]{4}-){4}[A-HJ-NP-Z2-9]{4}$/); assert.notEqual(k, SG.generaClave());
  const o = JSON.parse(await SG.sella('x', k)); assert.equal(await SG.abre(o, k.replace(/-/g, ' ').toLowerCase()), 'x');
});
test('Un respaldo armado con malicia pierde el HTML, y los textos propios quedan igual', () => {
  const m = '"><img src=x onerror=alert(1)>', r = SG.limpia(JSON.parse(JSON.stringify({ tasks: [{ id: m, t: 'a < b & "c"', d: m, tg: ['<3'] }], acc: [{ id: 'x', c: m, n: 'Caja "chica"' }], tx: [{ c: "d'or", cur: m, a: 5 }], habits: [{ log: { [m]: { s: m } } }] })));
  assert.ok(!/[<>"]/.test(r.tasks[0].id + r.tasks[0].d + r.acc[0].c + r.tx[0].cur + Object.keys(r.habits[0].log)[0] + r.habits[0].log[Object.keys(r.habits[0].log)[0]].s));
  assert.equal(r.tasks[0].t, 'a < b & "c"'); assert.equal(r.tasks[0].tg[0], '<3'); assert.equal(r.acc[0].n, 'Caja "chica"'); assert.equal(r.tx[0].c, "d'or"); assert.equal(r.tx[0].a, 5);
});
test('La política de contenido está al día con index.html (si falla: node herramientas/csp.mjs)', () => {
  const h = lee('index.html'), m = h.match(MARCA); assert.ok(m, 'falta la política');
  assert.equal(m[0].match(/content="([^"]*)"/)[1], politica(h.replace(MARCA, ''), lee('sync.js')));
});
