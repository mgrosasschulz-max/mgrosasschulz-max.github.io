// Prueba cómo se juntan los datos de dos aparatos, sin red.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../sync.js', import.meta.url), 'utf8');
const SY = new Function(src + ';return SY')();
const clon = x => JSON.parse(JSON.stringify(x));
let reloj = 1e12;
const vacio = () => ({ tasks: [], habits: [], tx: [], acc: [], notes: {}, focus: [], nl: [], rec: [], goals: [], bud: [], debt: [], rut: [], obj: [] });
const nube = { d: null };
function aparato(S = vacio(), ini) { const a = { S, M: {} }; if (ini !== undefined) SY.sella(a.M, SY.plano(a.S), 0, ini);
  a.toca = f => { f(a.S); SY.sella(a.M, SY.plano(a.S), ++reloj); };
  a.sync = () => { SY.sella(a.M, SY.plano(a.S), ++reloj); const R = nube.d ? clon(nube.d) : {}, J = SY.junta(SY.plano(a.S), a.M, R, reloj); if (J.cambio) a.S = SY.armar(a.S, J.V); if (SY.falta(a.M, R)) { nube.d = clon(SY.doc(a.M, SY.plano(a.S), R, reloj)); return 'sube'; } return J.cambio ? 'baja' : 'nada'; };
  return a; }
const orden = S => JSON.stringify(SY.plano(S), Object.keys(SY.plano(S)).sort());
const iguales = (a, b) => assert.deepEqual(SY.plano(a.S), SY.plano(b.S));
const dos = S => { nube.d = null; const a = aparato(clon(S || vacio()), 5), b = aparato(vacio(), 1); a.sync(); b.sync(); return [a, b]; };
const base = () => ({ ...vacio(), pais: 'AR', tasks: [{ id: 't1', t: 'Uno', d: '2026-06-10', done: false, dn: { '2026-06-09': 1 } }], habits: [{ id: 'h1', n: 'Leer', cd: '2026-06-01', log: { '2026-06-08': { s: 'done' } } }], tx: [{ id: 'x1', a: 10, d: '2026-06-01', im: 1 }], acc: [{ id: 'efe', n: 'Efectivo', ini: 5 }], notes: { '2026-06-01': { t: 'hola' } }, focus: [{ d: '2026-06-01', m: 25, t: '' }, { d: '2026-06-01', m: 25, t: '' }], nl: [{ id: 'n1', ti: 'a', t: 'b' }] });

test('Un aparato nuevo recibe todo y después no hay nada más que subir', () => {
  const [a, b] = dos(base()); iguales(a, b); assert.equal(b.S.focus.length, 2); assert.equal(b.S.tx[0].im, undefined); assert.equal(a.S.tx[0].im, 1);
  assert.equal(b.sync(), 'nada'); assert.equal(a.sync(), 'nada');
});
test('Cambios en cosas distintas se suman, incluso en el mismo hábito', () => {
  const [a, b] = dos(base());
  a.toca(S => { S.habits[0].log['2026-06-09'] = { s: 'done' }; S.tasks.push({ id: 't2', t: 'Celu', d: '2026-06-10' }); });
  b.toca(S => { S.habits[0].log['2026-06-10'] = { s: 'done' }; S.habits[0].n = 'Leer más'; S.tasks[0].done = true; });
  a.sync(); b.sync(); a.sync(); iguales(a, b); assert.deepEqual(Object.keys(a.S.habits[0].log).sort(), ['2026-06-08', '2026-06-09', '2026-06-10']); assert.equal(a.S.habits[0].n, 'Leer más'); assert.equal(a.S.tasks.length, 2); assert.equal(a.S.tasks[0].done, true);
});
test('Si cambian lo mismo, queda el último', () => {
  const [a, b] = dos(base()); a.toca(S => { S.tasks[0].t = 'primero'; }); b.toca(S => { S.tasks[0].t = 'segundo'; }); b.sync(); a.sync(); b.sync(); iguales(a, b); assert.equal(a.S.tasks[0].t, 'segundo');
});
test('Lo borrado no vuelve, salvo que se haya cambiado después', () => {
  const [a, b] = dos(base()); a.toca(S => { S.tx = []; S.habits = []; delete S.notes['2026-06-01']; }); b.toca(S => { S.nl[0].t = 'nuevo'; }); a.sync(); b.sync(); a.sync(); iguales(a, b);
  assert.deepEqual([a.S.tx.length, a.S.habits.length, Object.keys(a.S.notes).length, b.S.nl[0].t], [0, 0, 0, 'nuevo']); assert.equal(b.sync(), 'nada'); assert.equal(a.sync(), 'nada');
  a.toca(S => { S.tasks = []; }); b.toca(S => { S.tasks[0].t = 'sigue'; }); a.sync(); b.sync(); a.sync(); assert.equal(a.S.tasks[0].t, 'sigue');
});
test('Marcar un hábito que el otro aparato borró no deja restos', () => {
  const [a, b] = dos(base()); a.toca(S => { S.habits = []; }); b.toca(S => { S.habits[0].log['2026-06-10'] = { s: 'done' }; }); a.sync(); b.sync(); a.sync(); iguales(a, b); assert.equal(b.S.habits.length, 0); assert.equal(b.sync(), 'nada'); assert.equal(a.sync(), 'nada'); assert.ok(!Object.keys(nube.d).some(k => k.startsWith('u/habits')));
});
test('Al conectar un aparato con datos propios, se suman y Drive gana los repetidos', () => {
  nube.d = null; const a = aparato(base(), 5); a.sync(); const S = vacio(); S.pais = 'US'; S.acc = [{ id: 'efe', n: 'Efectivo', ini: 0 }]; S.tasks = [{ id: 'w1', t: 'De la web', d: '2026-06-11' }];
  const b = aparato(S, 1); b.sync(); a.sync(); iguales(a, b); assert.equal(b.S.acc[0].ini, 5); assert.equal(b.S.pais, 'AR'); assert.equal(a.S.tasks.length, 2);
});
test('Si dos subidas se pisan, la siguiente vuelta lo arregla', () => {
  const [a, b] = dos(base()), antes = clon(nube.d); a.toca(S => { S.nl.push({ id: 'n2', ti: '', t: 'a' }); }); a.sync(); nube.d = antes; b.toca(S => { S.nl.push({ id: 'n3', ti: '', t: 'b' }); }); b.sync(); a.sync(); b.sync(); iguales(a, b); assert.equal(a.S.nl.length, 3);
});
test('Un movimiento fijo creado en los dos lados no se duplica ni revive', () => {
  const [a, b] = dos({ ...base(), rec: [{ id: 'r1', a: 100, day: 1, last: '2026-05' }] }); const crea = S => { S.tx.push({ id: 'auto-r1-2026-06', a: S.rec[0].a, d: '2026-06-01', rc: 'r1' }); S.rec[0].last = '2026-06'; };
  a.toca(crea); a.sync(); a.toca(S => { S.tx = S.tx.filter(x => x.id !== 'auto-r1-2026-06'); S.rec[0].a = 200; }); a.sync(); b.toca(crea); b.sync(); a.sync(); iguales(a, b); assert.equal(b.S.tx.length, 1); assert.equal(b.S.rec[0].a, 200); assert.equal(b.S.rec[0].last, '2026-06');
});
test('La unión con el calendario del teléfono y las cotizaciones automáticas no viajan', () => {
  const S = base(); S.tasks[0].gc = { id: 7 }; S.fx = { src: 'auto', USD: 1, at: 1 }; const [a, b] = dos(S); assert.equal(b.S.tasks[0].gc, undefined); assert.equal(b.S.fx, undefined);
  b.toca(S => { S.tasks[0].t = 'Otro'; }); b.sync(); a.sync(); assert.deepEqual(a.S.tasks[0].gc, { id: 7 }); assert.equal(a.S.tasks[0].t, 'Otro'); assert.equal(a.S.fx.USD, 1); a.S.fx = { ...a.S.fx, at: 2 }; assert.equal(a.sync(), 'nada');
});
test('Cambios al azar en tres aparatos terminan iguales en todos', () => {
  let s = 7; const az = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  nube.d = null; const L = [aparato(base(), 5), aparato(vacio(), 1), aparato(vacio(), 1)];
  for (let i = 0; i < 600; i++) { const a = L[az(3)]; if (az(3) === 0) { a.sync(); continue; }
    a.toca(S => { const q = az(6), T = S.tasks, H = S.habits; if (q === 0) T.push({ id: 'z' + i, t: 'n' + i, d: '2026-06-10' }); else if (q === 1 && T.length) T.splice(az(T.length), 1); else if (q === 2 && T.length) T[az(T.length)].t = 'c' + i; else if (q === 3 && H.length) H[az(H.length)].log['2026-06-' + (10 + az(9))] = { s: ['done', 'no', 'rest'][az(3)] }; else if (q === 4) { if (H.length > 2) H.splice(az(H.length), 1); else H.push({ id: 'h' + i, n: 'h', log: {} }); } else S.notes['2026-06-' + (10 + az(5))] = { t: 'x' + i }; }); }
  for (let v = 0; v < 2; v++) L.forEach(a => a.sync()); iguales(L[0], L[1]); iguales(L[1], L[2]); L.forEach(a => assert.equal(a.sync(), 'nada'));
});
test('Cifrado: ida y vuelta, y con otra clave no abre', async () => {
  const sal = SY.b64(crypto.getRandomValues(new Uint8Array(16))), k = await SY.clave('una clave larga ñ', sal), o = { v: 1, i: { a: [1, 'secreto ñandú'] } }, t = await SY.cierra(o, k, sal);
  assert.ok(!t.includes('secreto')); assert.deepEqual(await SY.abre(t, k), o); await assert.rejects(SY.abre(t, await SY.clave('otra clave', sal)));
});
