// Prueba el conteo del día, el toque único y los recordatorios de hábitos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').split('\n');
const corte = (a, b) => { const i = src.findIndex(l => l.startsWith(a)), j = src.findIndex((l, k) => k > i && l.startsWith(b)); assert.ok(i >= 0 && j > i, a); return src.slice(i, j).join('\n'); };
const code = corte('const HB={', 'const FQN=') + '\n' + corte('const hbCant=', 'function hbFiesta(');
const HOY = '2026-06-10'; // miércoles
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const S = { habits: [] };
const api = new Function('S', 'today', 'iso', 'tr', code + ';return{HB,hbDia,hbToque,hbAvisa}')(S, HOY, iso, x => x);
const h = o => ({ id: o.n, log: {}, cd: '2026-06-01', fq: 'd', wd: [], q: 1, u: 'c', g: 1, h: '', r: false, ...o });
const pon = (...L) => { S.habits = L; };

test('El día se completa con los hábitos que tocan hoy', () => {
  const a = h({ n: 'a' }), b = h({ n: 'b' }), c = h({ n: 'c', fq: 's', wd: [1] }); pon(a, b, c); // c es de los lunes
  api.hbToque(a, HOY); let D = api.hbDia(HOY); assert.deepEqual([D.n, D.tot, D.ok], [1, 2, false]);
  api.hbToque(b, HOY); D = api.hbDia(HOY); assert.deepEqual([D.n, D.tot, D.ok], [2, 2, true]);
});
test('Un hábito semanal sin hacer hoy no impide completar el día', () => {
  const a = h({ n: 'a' }), g = h({ n: 'g', fq: 'w', q: 3 }); pon(a, g); api.hbToque(a, HOY);
  let D = api.hbDia(HOY); assert.equal(D.ok, true); assert.equal(D.L.length, 2);
  api.hbToque(g, HOY); D = api.hbDia(HOY); assert.deepEqual([D.n, D.tot], [2, 2]);
});
test('Un semanal ya cumplido deja de aparecer, y sin hábitos no hay festejo', () => {
  pon(h({ n: 'g', fq: 'w', q: 1, log: { '2026-06-08': { s: 'done' } } })); assert.equal(api.hbDia(HOY).L.length, 0); assert.equal(api.hbDia(HOY).ok, false);
  pon(); assert.equal(api.hbDia(HOY).ok, false);
});
test('Tocar dos veces deja todo como estaba, incluso con cantidad cargada', () => {
  const a = h({ n: 'agua', u: 'q', g: 8, log: { [HOY]: { s: 'part', v: 3 } } });
  api.hbToque(a, HOY); assert.equal(a.log[HOY].s, 'done'); assert.equal(a.log[HOY].v, 8);
  api.hbToque(a, HOY); assert.deepEqual(a.log[HOY], { s: 'part', v: 3 });
  const b = h({ n: 'b' }); api.hbToque(b, HOY); api.hbToque(b, HOY); assert.deepEqual(b.log, {});
});
test('La racha sube al marcar', () => {
  const a = h({ n: 'a' }); for (let i = 1; i < 10; i++) a.log['2026-06-0' + i] = { s: 'done' };
  assert.equal(api.HB.runs(a).cur, 9); api.hbToque(a, HOY); assert.equal(api.HB.runs(a).cur, 10);
});
test('Recordatorios: solo si toca, tiene hora y no está hecho', () => {
  const a = h({ n: 'a', r: true, h: '08:00' }); assert.equal(api.hbAvisa(a, HOY), true); api.hbToque(a, HOY);
  assert.equal(api.hbAvisa(a, HOY), false); assert.equal(api.hbAvisa(a, '2026-06-11'), true);
  assert.equal(api.hbAvisa(h({ n: 'b', r: false, h: '08:00' }), HOY), false); assert.equal(api.hbAvisa(h({ n: 'c', r: true }), HOY), false);
  const l = h({ n: 'l', r: true, h: '08:00', fq: 's', wd: [1] }); assert.equal(api.hbAvisa(l, HOY), false); assert.equal(api.hbAvisa(l, '2026-06-15'), true);
});
test('Recordatorios semanales y mensuales paran al cumplir la cantidad y vuelven en el período siguiente', () => {
  const w = h({ n: 'w', r: true, h: '08:00', fq: 'w', q: 2, log: { '2026-06-08': { s: 'done' }, '2026-06-09': { s: 'done' } } });
  assert.equal(api.hbAvisa(w, '2026-06-12'), false); assert.equal(api.hbAvisa(w, '2026-06-15'), true);
  const m = h({ n: 'm', r: true, h: '08:00', fq: 'm', q: 1, log: { '2026-06-02': { s: 'done' } } });
  assert.equal(api.hbAvisa(m, '2026-06-30'), false); assert.equal(api.hbAvisa(m, '2026-07-01'), true);
});
