import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'res-' + process.env.CONF; mkdirSync(D, { recursive: true });
const out = []; const log = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); out.push(s); writeFileSync(D + '/log.txt', out.join('\n')) };
const sh = (c, t = 60000) => { try { return execSync(c, { timeout: t, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 5e7 }) } catch (e) { return 'ERR ' + (e.stdout || '') + (e.stderr || e.message) } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PK = 'io.github.mgrosasschulz_max.rumbo';
const foto = n => sh(`adb exec-out screencap -p > ${D}/${n}.png`);
const arriba = () => (sh('adb shell dumpsys activity activities').match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)[=:].*/) || ['?'])[0].trim();
const ui = () => { sh('adb shell uiautomator dump /sdcard/u.xml'); const x = sh('adb shell cat /sdcard/u.xml'); return [...x.matchAll(/<node [^>]*>/g)].map(m => { const g = k => (new RegExp(' ' + k + '="([^"]*)"').exec(m[0]) || [])[1] || '', b = g('bounds').match(/\d+/g) || [0, 0, 0, 0]; return { id: g('resource-id'), t: g('text'), d: g('content-desc'), c: g('clickable'), x: (+b[0] + +b[2]) >> 1, y: (+b[1] + +b[3]) >> 1 } }) };
const tocar = async re => { const n = ui().find(n => re.test(n.id) || re.test(n.t) || re.test(n.d)); if (n) { sh(`adb shell input tap ${n.x} ${n.y}`); await wait(1500) } return n && (n.id || n.t || n.d) };
let ws, n = 0, esp = {};
async function conectar() {
  for (let i = 0; i < 30; i++) {
    if (!/\tdevice/.test(sh('adb devices'))) { log('emulador caido', sh('ps aux | grep -c qemu').trim(), sh('free -m; df -h /').trim()); return false }
    const s = (sh('adb shell cat /proc/net/unix').match(/webview_devtools_remote_\d+/g) || []).pop();
    if (s) { sh(`adb forward tcp:9333 localabstract:${s}`);
      try { const l = await (await fetch('http://127.0.0.1:9333/json')).json(), p = l.find(x => /localhost/.test(x.url)); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko }); ws.onmessage = m => { const d = JSON.parse(m.data); if (esp[d.id]) { esp[d.id](d); delete esp[d.id] } }; return true } } catch (e) {} }
    await wait(2000);
  } return false;
}
const js = (e, ms = 40000) => new Promise(r => { const id = ++n; const t = setTimeout(() => r('SIN RESPUESTA'), ms); esp[id] = d => { clearTimeout(t); r(d.result?.exceptionDetails ? 'EXC ' + (d.result.exceptionDetails.exception?.description || '') : d.result?.result?.value) }; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true, userGesture: true } })) });
const atras = async () => { sh('adb shell input keyevent 4'); await wait(5000) };
const d = n => `HB.add(today,${n})`;
log('instalar', sh('adb install Rumbo-debug.apk', 180000).trim().slice(-80));
sh(`adb shell pm grant ${PK} android.permission.POST_NOTIFICATIONS`);
log('webview', sh('adb shell dumpsys webviewupdate').match(/Current WebView.*/)?.[0]);
sh('adb logcat -c'); sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(12000);
if (!await conectar()) { log('NO CONECTA', arriba()); foto('noconecta'); process.exit(0) }
log('ua', await js('navigator.userAgent')); foto('0-inicio');
await js(`(localStorage.setItem('rumbo-idioma','es'),localStorage.setItem('rumbo-tour','1'),PICK=false,U.tour=null,LANG='es',render(),1)`);
await wait(3000); log('1 sin tareas:', arriba());
log('permiso alarma', sh(`adb shell appops get ${PK} SCHEDULE_EXACT_ALARM`).trim());
await js(`(S.tasks.push({id:'p1',t:'Turno médico',d:${d(1)},h:'09:00',he:'09:30',ev:1}),save(),render(),1)`);
for (let i = 0; i < 8; i++) { await wait(1000); const a = arriba(); if (!/MainActivity/.test(a)) { log('cambió de pantalla a los', i + 1, 's') ; break } }
await wait(2000); log('2 con un evento con hora:', arriba()); foto('1-con-evento');
for (let i = 1; i <= 4; i++) { await atras(); log('atrás', i, arriba()); foto('2-atras-' + i) }
// si salió de la app, volver
sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(7000); log('3 reabrir:', arriba()); foto('3-reabrir');
await atras(); log('atrás', arriba()); sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(1200);
log('tocar algo'); await js(`(document.querySelector('#nav [data-v=hab]').click(),1)`, 5000); await wait(6000); log('4 tras tocar una pestaña:', arriba()); foto('4-tocar');
log('logs', sh('adb logcat -d').split('\n').filter(l => /xact|LocalNotif|FATAL|AlarmManager.*rumbo/i.test(l)).slice(-10).join('\n'));
// con permiso
sh(`adb shell appops set ${PK} SCHEDULE_EXACT_ALARM allow`); await wait(2000); sh(`adb shell am force-stop ${PK}`); sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(10000);
log('reconecta', await conectar()); log('5 con permiso:', arriba());
log('prueba de aviso', await js('MuninNative.testNotif()')); await wait(9000); sh('adb shell cmd statusbar expand-notifications'); await wait(2500); foto('5-aviso'); log('aviso llegó', /Así te van/.test(sh('adb shell dumpsys notification --noredact'))); sh('adb shell cmd statusbar collapse'); await wait(1500);
log('alarmas', (sh('adb shell dumpsys alarm').match(new RegExp('tag=.*' + PK + '.*', 'g')) || []).length);
// botón atrás con un cuadro abierto
await js(`(U.v='fin',U.fs='res',U.nm=true,render(),1)`); await wait(1500); foto('6-cuadro'); await atras(); log('6 atrás con cuadro abierto:', arriba(), 'cuadro sigue:', await js('U.nm', 4000)); foto('6-atras');
sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(4000); log('vuelve:', arriba(), await js('U.nm', 6000));
// teclado
await js(`(U.nm=false,U.v='dia',render(),1)`); await wait(1000); const r = await js(`(()=>{const t=document.querySelector('form[data-f=dj] textarea').getBoundingClientRect();return [(t.x+50)*devicePixelRatio,(t.y+30)*devicePixelRatio]})()`); log('textarea', r);
sh(`adb shell input tap ${Math.round(r[0])} ${Math.round(r[1])}`); await wait(4000); foto('7-teclado'); log('alto visible', await js('[innerHeight,visualViewport.height]')); await atras();
log('FATALES', (sh('adb logcat -d').match(/FATAL EXCEPTION|ANR in/g) || []).length);
ws.close(); process.exit(0);
