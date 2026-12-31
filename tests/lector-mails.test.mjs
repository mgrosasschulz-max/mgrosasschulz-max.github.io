// Mails inventados con la misma estructura que los avisos reales. Ningún dato es de una persona.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lector } from './lector.mjs';
const { mailParse, mailJuntar, ocrParse } = lector(new URL('../index.html', import.meta.url));
const at = (s) => new Date(s).getTime();
const BB = 'avisos@bbva.com.ar', MP = 'info@mercadopago.com.ar', MN = 'no-responder@mercadopago.com.ar', NX = 'Naranja X <naranjax@novedades.naranjax.com>';
const tabla = (f) => '| | Hola PEREZ JUANA, detalle: | |\n\n' + f.map(([k, v]) => `| ${k} | ${v} |`).join('\n') + '\n\nLínea BBVA: [0800](080)';
const ve = (m, e, op) => { const r = mailParse(m, op); for (const k in e) assert.deepEqual(r[k], e[k], k + ': ' + JSON.stringify(r)); return r; };
const debin = (h) => ({ from: BB, su: 'Mensajes y Avisos por e-mail - AVISO DEBIN DEBITADO', at: at(h), tx: tabla([['Fecha', '03/11/2026'], ['Número cuenta', 'CA-ARS ***111/1'], ['CBU vendedor', '0000000000000000000000'], ['CUIT vendedor', '30703088534'], ['Importe', 'ARS 12.345,67']]) });

test('BBVA: DEBIN', () => { ve(debin('2026-11-04T10:00'), { a: 12345.67, usd: false, k: 'out', d: '2026-11-03', e: 'BBVA', ent2: 'Mercado Pago' }); });
test('BBVA: transferencia recibida, y propia si el CUIT es el mío', () => {
  const m = { from: BB, su: 'Mensajes y Avisos por e-mail - AVISO TRANSFERENCIA INMEDIATA ACREDITADA', at: at('2026-11-04T10:00'), tx: tabla([['Fecha', '04/11/2026'], ['CBU origen', '0000000000000000000000'], ['CUIT origen', '27000000006'], ['Importe', 'ARS 1.200.000,00']]) };
  assert.equal(ve(m, { a: 1200000, k: 'in', d: '2026-11-04' }).propia, undefined); ve(m, { propia: 1 }, { cuits: ['27000000006'] });
});
const tb = (n) => ({ from: BB, su: 'Realizaste una transferencia', at: at('2026-11-05T12:01'), tx: `| Hola, *Perez Juana*: Te informamos que realizaste la siguiente transferencia: |\n| *Destinatario* | *Fecha y hora* |\n| ${n} | 05/11/2026 - 11:58 |\n| *CBU* | *Número de referencia* |\n| 0000000000000000000000 | 12345678901234567 |\n| *CUIL* | *Motivo* |\n| 27000000006 | VARIOS |\n| *Importe* |\n| $ 45.000,00 |` });
test('BBVA: transferencia a otra persona', () => { assert.equal(ve(tb('Gomez Pedro'), { a: 45000, k: 'out', c: 'Gomez Pedro', d: '2026-11-05', hr: '11:58', cuit: '27000000006', ref: '12345678901234567' }).propia, undefined); });
test('BBVA: transferencia a una cuenta propia', () => { ve(tb('Perez Lopez Juana Maria'), { propia: 1 }); });
test('BBVA: un familiar con el mismo apellido no es cuenta propia', () => { assert.equal(ve(tb('Perez Lopez Ana'), {}).propia, undefined); });
const fci = (su, v) => ({ from: BB, su, at: at('2026-11-05T12:01'), tx: `Hola, *PEREZ JUANA*:\n\nOrdenaste ${v} un Fondo Común de Inversión con tu cuenta custodia:\n\n| *Fondo Común de Inversión* FONDO EJEMPLO PESOS |\n| *Monto* $ 80.000,00 |\n| *Cuenta custodia* 1-1/1 |\n| *Número de referencia* 12345678901234567 |\n| *Fecha de la orden* 05/11/2026 |` });
test('BBVA: fondos, suscripción y rescate', () => { ve(fci('Ordenaste una suscripción a FCI', 'una suscripción a'), { a: 80000, k: 'out', tipo: 'inv', fondo: 'FONDO EJEMPLO PESOS' }); ve(fci('Ordenaste un rescate de FCI', 'el rescate de'), { a: 80000, k: 'in', tipo: 'inv', d: '2026-11-05' }); });
const mp = (n, monto, medio) => ({ from: MP, su: 'Pago aprobado en ' + n, at: at('2026-11-06T09:30'), tx: `Pago aprobado en ${n}\n\n| # Pagaste $ ${monto} |\n\n${medio}\n\n[detalle](https://www.mercadopago.com.ar/activities?q=123456)` });
test('Mercado Pago: compra en cuotas con tarjeta de otro banco toma el total', () => { ve(mp('TIENDA EJEMPLO', '120.000', '| BBVA Crédito **** 1234 |\n\n| 6 cuotas de $ 20.000 sin interés |'), { a: 120000, k: 'out', c: 'TIENDA EJEMPLO', e: 'BBVA', medio: 'credito', u4: '1234', cuotas: 6, cuota: 20000, ref: '123456', d: '2026-11-06' }); });
test('Mercado Pago: débito y dinero en cuenta', () => { ve(mp('Kiosco', '7.300,50', '| BBVA Débito **** 1234 |'), { a: 7300.5, e: 'BBVA', medio: 'debito' }); ve(mp('Kiosco', '900', '| Dinero disponible |'), { a: 900, e: 'Mercado Pago' }); });
test('Mercado Pago: transferencia enviada', () => { ve({ from: 'info@mercadopago.com', su: 'Tu transferencia fue enviada', at: at('2026-11-06T09:30'), tx: '| Ya enviamos tu transferencia de $ 8.642 |\n### *Datos del beneficiario* |\n| # Nombre y apellido: *Perez Juana* Entidad: *BBVA Argentina* Número de cuenta: *0000* |' }, { a: 8642, k: 'out', propia: 1, ent2: 'BBVA' }, { yo: ['Juana Perez'] }); });
const res = (h) => ({ from: MN, su: 'Pagaste el resumen de tu tarjeta de crédito', at: at(h), tx: '| Pagaste $ 12.345,67 y cubriste el total de tu resumen de noviembre |' });
test('El DEBIN y el pago del resumen son un solo movimiento', () => {
  const j = mailJuntar([mailParse(debin('2026-11-03T12:06')), mailParse(res('2026-11-03T12:06'))]); assert.equal(j.length, 1); assert.equal(j[0].e, 'BBVA'); assert.equal(j[0].tipo, 'tarjeta');
  assert.equal(mailJuntar([mailParse(debin('2026-11-03T12:06')), mailParse(res('2026-11-04T12:06'))]).length, 2);
});
test('Dos compras iguales del mismo origen no se juntan', () => { const x = mailParse(mp('Kiosco', '900', '')); assert.equal(mailJuntar([x, x]).length, 2); });
test('Naranja X: texto pegado, fecha sin año', () => {
  const m = { from: NX, su: 'Ingresó una compra en tu tarjeta crédito', at: at('2027-01-02T09:00'), tx: 'TU COMPRA$24.680,00COMERCIO EJEMPLO SA Titular - Juana Tarjeta VISA Plan 03 cuotas en PESOS Martes 29/DIC - 9:10h' };
  ve(m, { a: 24680, c: 'EJEMPLO SA', cuotas: 3, d: '2026-12-29', hr: '09:10', k: 'out' });
});
test('Lo que no es un movimiento se ignora', () => {
  for (const [from, su] of [['novedades@mail.bbva.com.ar', 'Tenés un préstamo de $ 5.000.000'], [BB, 'Ya podes descargar tu resumen de tarjeta'], [BB, 'Agregaste un contacto para hacer transferencias'], [MN, 'Debitaremos el total de tu tarjeta el 23 de diciembre'], [MN, 'Ya podés pagar los dólares de tu resumen'], [NX, 'Tu resumen vence mañana'], ['avisos@bbva.com.ar.ejemplo.com', 'Realizaste una transferencia'], ['avisos@otrobbva.com', 'Realizaste una transferencia']])
    assert.ok(mailParse({ from, su, tx: 'Importe $ 1.000,00 Pagaste $ 1.000', at: Date.now() }).no, su);
});
test('El lector de comprobantes entiende ARS', () => { const r = ocrParse('Importe\nARS 13.579,00'); assert.equal(r.a, 13579); assert.equal(r.usd, false); });
