// Prueba la ida y vuelta con un calendario de teléfono simulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
process.env.TZ = 'America/Argentina/Buenos_Aires';
const src = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').split('\n');
const corte = (a, b) => { const i = src.findIndex(l => l.startsWith(a)), j = src.findIndex((l, k) => k > i && l.startsWith(b)); assert.ok(i >= 0 && j > i, a); return src.slice(i, j).join('\n'); };
const code = corte('let EXT=[],EXTR=[];', 'function calForm') + '\n' + corte('function rmatch(', 'function tview(') + '\n' + corte('function tview(', '// Avisos:');
const HOY = '2026-06-10', DIA = 86400000;

function mundo() {
  let n = 100, tel = new Map();
  const cals = [{ id: 1, n: 'Personal', w: true, sy: true }, { id: 2, n: 'Feriados', w: false, sy: true }];
  const N = {
    canCal: () => true, dv: 'A', w: true, fallaPut: false, puts: [], dels: [],
    calStatus: async () => ({ on: true, w: N.w, dv: N.dv }), calPedir: async () => ({ on: true, w: N.w }), calLista: async () => cals,
    calEventos: async (a, b) => [...tel.values()].flatMap(e => { const o = []; const paso = /DAILY/.test(e.rr) ? DIA : /WEEKLY/.test(e.rr) ? 7 * DIA : 0; for (let s = e.s; s < b; s += paso || Infinity) { if (s >= a) o.push({ id: e.id + '_' + s, ev: e.id, t: e.t, s, e: s + e.e - e.s, ad: e.ad, lu: e.lu, cal: 'c', ci: e.cal, r: !!e.rr, w: e.cal === 1 }); if (!paso) break; } return o; }),
    calGet: async refs => refs.map(r => { let e = tel.get(r.id); if (e && r.sy && e.sy !== r.sy) e = null; if (!e && r.sy) e = [...tel.values()].find(x => x.sy === r.sy); return e ? { ...e } : null; }),
    calPut: async (id, cal, ev) => { if (N.fallaPut) throw new Error('x'); N.puts.push({ id, ev }); if (!id) { id = ++n; tel.set(id, { id, sy: 's' + id, cal, gu: 0, w: true, desc: '' }); } Object.assign(tel.get(id), ev); return { ...tel.get(id) }; },
    calDel: async (id, sy) => { const e = tel.get(id); if (!e || (sy && e.sy !== sy)) return true; if (e.gu > 1) return false; N.dels.push(id); tel.delete(id); return true; }
  };
  const ls = new Map([['rumbo-cal-tel', '1'], ['rumbo-cal-dest', '1']]), avisos = [], S = { tasks: [] }, U = {};
  const HB = { add(d, k) { const x = new Date(d + 'T12:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); } };
  const addMin = (h, m) => { const v = (+h.slice(0, 2) * 60 + +h.slice(3) + m) % 1440; return String(v / 60 | 0).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0'); };
  const api = new Function('CF', 'S', 'U', 'HB', 'today', 'addMin', 'tr', 'toast', 'save', 'render', 'window', 'MuninNative', 'localStorage', 'document', 'natSync',
    code + ';return {calLoad,calExt,calBorrado,calSuelta,CAL,tview,ext:()=>EXT}')({ cerrado: false, on: false }, S, U, HB, HOY, addMin, (x, ...a) => a.reduce((q, v, i) => q.replace('{' + i + '}', v), x), x => avisos.push(x), () => {}, () => {}, { MuninNative: N }, N, { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, v) }, {}, () => {});
  const ts = (d, h) => new Date(d + 'T' + h).getTime();
  const pone = (o) => { const id = ++n; tel.set(id, { id, sy: 's' + id, cal: 1, gu: 0, w: true, lu: '', rr: '', ad: false, ...o }); return id; };
  return { ...api, S, U, N, tel, avisos, ls, ts, pone, ev: (o) => { const t = { id: 't' + S.tasks.length, ev: 1, d: '2026-06-12', done: false, ...o }; S.tasks.push(t); return t; }, borra(t) { api.calBorrado(t); S.tasks = S.tasks.filter(x => x !== t); } };
}

test('Un evento nuevo de Rumbo se crea una sola vez y no se ve doble', async () => {
  const m = mundo(), t = m.ev({ t: 'Dentista', h: '15:00', he: '16:00', lu: 'Centro' }); await m.calLoad(); await m.calLoad();
  assert.equal(m.tel.size, 1); const e = [...m.tel.values()][0]; assert.equal(e.s, m.ts('2026-06-12', '15:00')); assert.equal(e.lu, 'Centro'); assert.equal(m.N.puts.length, 1); assert.equal(m.tview('2026-06-12').length, 1); assert.ok(t.gc);
});
test('Todo el día, sin hora de fin y repeticiones', async () => {
  const m = mundo(); m.ev({ t: 'A' }); m.ev({ t: 'B', h: '23:30' }); m.ev({ t: 'C', h: '10:00', he: '11:00', rp: 'w' }); m.ev({ t: 'D', d: '2026-07-31', rp: 'm' }); await m.calLoad(); await m.calLoad();
  const q = Object.fromEntries([...m.tel.values()].map(e => [e.t, e])); assert.equal(q.A.s, Date.UTC(2026, 5, 12)); assert.equal(q.A.e - q.A.s, DIA); assert.equal(q.B.e, m.ts('2026-06-12', '23:59')); assert.equal(q.C.rr, 'FREQ=WEEKLY'); assert.equal(q.D, undefined); assert.equal(m.N.puts.length, 3);
});
test('Las tareas y los eventos pasados no se copian', async () => { const m = mundo(); m.ev({ t: 'T', ev: undefined }); m.ev({ t: 'V', d: '2026-06-01' }); await m.calLoad(); assert.equal(m.tel.size, 0); });
test('Un cambio en Google llega a Rumbo sin perder etiquetas', async () => {
  const m = mundo(), t = m.ev({ t: 'Reunión', h: '10:00', he: '11:00', tg: ['x'] }); await m.calLoad(); const e = m.tel.get(t.gc.id); e.s = m.ts('2026-06-13', '09:00'); e.e = m.ts('2026-06-13', '10:30'); e.t = 'Reunión nueva'; await m.calLoad();
  assert.deepEqual([t.t, t.d, t.h, t.he, t.tg[0]], ['Reunión nueva', '2026-06-13', '09:00', '10:30', 'x']); assert.equal(m.N.puts.length, 1);
});
test('Un cambio en Rumbo manda solo lo que cambió', async () => { const m = mundo(), t = m.ev({ t: 'R', h: '10:00', he: '11:00' }); await m.calLoad(); t.t = 'R2'; await m.calLoad(); await m.calLoad(); assert.deepEqual(m.N.puts[1].ev, { t: 'R2' }); assert.equal(m.N.puts.length, 2); });
test('Cambios en los dos lados se juntan; en el mismo dato queda el calendario', async () => {
  const m = mundo(), t = m.ev({ t: 'R', h: '10:00', he: '11:00' }); await m.calLoad(); const e = m.tel.get(t.gc.id); t.t = 'Mío'; e.lu = 'Sala 2'; await m.calLoad(); assert.deepEqual([t.t, t.lu, e.t], ['Mío', 'Sala 2', 'Mío']);
  t.t = 'Uno'; e.t = 'Dos'; await m.calLoad(); assert.equal(t.t, 'Dos'); assert.equal(e.t, 'Dos');
});
test('Borrar en un lado borra en el otro', async () => {
  const m = mundo(), a = m.ev({ t: 'A' }), b = m.ev({ t: 'B' }); await m.calLoad(); m.borra(a); m.tel.delete(b.gc.id); await m.calLoad(); assert.equal(m.tel.size, 0); assert.equal(m.S.tasks.length, 0); assert.equal(m.S.gdel.length, 0);
});
test('Si falta todo junto, pregunta en vez de borrar', async () => { const m = mundo(); for (let i = 0; i < 6; i++) m.ev({ t: 'E' + i }); await m.calLoad(); m.tel.clear(); await m.calLoad(); assert.equal(m.S.tasks.length, 6); assert.equal(m.U.calDuda, 6); });
test('Un "borrar todo" en Rumbo no borra nada del calendario', async () => { const m = mundo(); m.ev({ t: 'A' }); await m.calLoad(); m.S.tasks = []; await m.calLoad(); assert.equal(m.tel.size, 1); assert.equal(m.ext().length, 1); });
test('Restaurar en otro teléfono vuelve a unir, no duplica ni toca eventos ajenos con el mismo número', async () => {
  const m = mundo(), t = m.ev({ t: 'A' }), u = m.ev({ t: 'B' }); await m.calLoad(); const e = m.tel.get(t.gc.id), nA = e.id; m.tel.clear(); m.tel.set(nA, { id: nA, sy: 'otro', cal: 1, gu: 0, w: true, t: 'Ajeno', lu: '', rr: '', ad: true, s: Date.UTC(2026, 5, 20), e: Date.UTC(2026, 5, 21) }); m.tel.set(900, { ...e, id: 900 });
  m.N.dv = 'B'; m.calSuelta(); await m.calLoad(); await m.calLoad(); assert.equal(t.gc.id, 900); assert.equal(m.tel.get(nA).t, 'Ajeno'); assert.equal(m.S.tasks.length, 2); assert.equal(m.tel.size, 2); assert.equal(u.t, 'B');
});
test('Lo que Rumbo no puede representar se muestra desde el calendario y vuelve si se arregla', async () => {
  const m = mundo(), t = m.ev({ t: 'R', h: '10:00', he: '11:00' }); await m.calLoad(); const e = m.tel.get(t.gc.id); e.gu = 3; e.t = 'Con gente'; await m.calLoad(); let v = m.tview('2026-06-12'); assert.equal(v.length, 1); assert.equal(v[0].ext, 1); t.t = 'zz'; await m.calLoad(); assert.equal(e.t, 'Con gente');
  e.gu = 0; await m.calLoad(); v = m.tview('2026-06-12'); assert.equal(v.length, 1); assert.ok(!v[0].ext);
});
test('Un evento que ya estaba en los dos lados se une y no se duplica', async () => { const m = mundo(); m.pone({ t: 'dentista', s: m.ts('2026-09-30', '15:00'), e: m.ts('2026-09-30', '16:00') }); const t = m.ev({ t: 'dentista', d: '2026-09-30', h: '15:00', he: '16:00' }); await m.calLoad(); assert.equal(m.tel.size, 1); assert.ok(t.gc); });
test('Eventos nacidos en Google: se cambian y borran, salvo con invitados', async () => {
  const m = mundo(), id = m.pone({ t: 'G', s: m.ts('2026-06-12', '10:00'), e: m.ts('2026-06-12', '11:00') }), g = m.pone({ t: 'Inv', gu: 2, s: m.ts('2026-06-12', '12:00'), e: m.ts('2026-06-12', '13:00') }); await m.calLoad(); const x = i => m.ext().find(e => e.ge === i);
  await m.calExt(x(id).id, { t: 'G2', d: '2026-06-12', h: '10:00', he: '11:00', lu: '', rp: '' }); assert.deepEqual(m.N.puts[0].ev, { t: 'G2' }); await m.calExt(x(g).id, null); assert.ok(m.tel.has(g)); await m.calExt(x(id).id, null); assert.ok(!m.tel.has(id));
});
test('Un evento de varios días se ve en cada día', async () => { const m = mundo(); m.pone({ t: 'Viaje', ad: true, s: Date.UTC(2026, 5, 12), e: Date.UTC(2026, 5, 15) }); await m.calLoad(); assert.deepEqual(['11', '12', '14', '15'].map(d => m.tview('2026-06-' + d).length), [0, 1, 1, 0]); });
test('Si el teléfono rechaza el cambio, se reintenta después', async () => { const m = mundo(), t = m.ev({ t: 'A' }); m.N.fallaPut = true; await m.calLoad(); assert.ok(!t.gc); m.N.fallaPut = false; await m.calLoad(); assert.ok(t.gc); assert.equal(m.tel.size, 1); });
test('Sin permiso de escritura no se escribe nada', async () => { const m = mundo(); m.N.w = false; m.ev({ t: 'A' }); await m.calLoad(); assert.equal(m.tel.size, 0); });
test('Elegir «Solo en Rumbo» deja de copiar los nuevos', async () => { const m = mundo(); m.ls.set('rumbo-cal-dest', '0'); m.ev({ t: 'A' }); await m.calLoad(); assert.equal(m.tel.size, 0); });
