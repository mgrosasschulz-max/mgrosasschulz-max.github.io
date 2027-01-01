// Montos con punto y coma según el país, y horas «de X a Y» dichas por voz.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const s = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = s.indexOf('const decS='), b = s.indexOf("document.addEventListener('change',e=>{const el=e.target;if(el&&el.dataset&&el.dataset.n");
const con = loc => new Function('LOC', s.slice(a, b) + ';return {num,nv}')(loc);
test('Argentina: el punto separa miles y la coma, decimales', () => {
  const { num, nv } = con('es-AR');
  for (const [t, v] of [['50.000', 50000], ['1.234', 1234], ['1.234.567', 1234567], ['50.000,50', 50000.5], ['1.234.567,89', 1234567.89], ['50000', 50000], ['1,5', 1.5], ['1.5', 1.5], ['12.50', 12.5], ['0.125', 0.125], ['0,005', 0.005], ['1,234', 1.234], ['$ 50.000', 50000], ['-2.000', -2000], ['50,000.50', 50000.5], ['', NaN], ['hola', NaN], ['1.2.3,4,5', NaN]]) assert.deepEqual(num(t), v, t);
  assert.equal(nv(50000), '50.000'); assert.equal(nv(1234.5), '1.234,5');
  for (const v of [0, 1, 0.00012345, 1.234, 999, 1000, 1234567.89, -2500]) assert.equal(num(nv(v)), v, 'ida y vuelta ' + v);
});
test('Estados Unidos: al revés', () => {
  const { num, nv } = con('en-US');
  for (const [t, v] of [['50,000', 50000], ['1,234,567.89', 1234567.89], ['1.5', 1.5], ['1.234', 1.234], ['50.000,50', 50000.5]]) assert.equal(num(t), v, t);
  for (const v of [1.234, 1000, 1234567.89]) assert.equal(num(nv(v)), v);
});
