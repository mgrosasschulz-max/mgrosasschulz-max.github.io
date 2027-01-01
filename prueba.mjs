import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'v55-' + process.env.CONF; mkdirSync(D, { recursive: true });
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
sh(`adb shell cmd locale set-app-locales ${PK} --locales es-AR`);
log('versión', sh(`adb shell dumpsys package ${PK}`).match(/versionCode=\d+/)?.[0]);
const abrir = async () => { sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(6000) }, enApp = () => /MainActivity/.test(arriba());
const P = (n, v) => log(v === true ? 'BIEN' : 'MAL ', n, v === true ? '' : JSON.stringify(v));
sh('adb logcat -c'); await abrir(); await wait(6000); if (!await conectar()) { log('NO CONECTA', arriba()); foto('noconecta'); process.exit(0) }
await js(`(localStorage.setItem('rumbo-idioma','es'),localStorage.setItem('rumbo-tour','1'),PICK=false,U.tour=null,LANG='es',S.pais='AR',render(),1)`);
await wait(2000); P('permiso de alarmas apagado de entrada', await js('U.ex') === false);
await js(`(U.v='hoy',U.ca=true,render(),(f=>{f.elements.t.value='Turno médico';f.elements.d.value=HB.add(today,1);f.elements.h.value='09:00';f.requestSubmit()})(document.querySelector('form[data-f=task]')),1)`);
let fuera = 0; for (let i = 0; i < 10; i++) { await wait(1000); if (!enApp()) fuera++ } P('guardar con hora no saca de la app (10 s)', fuera === 0 || arriba());
foto('1-ofrece'); P('ofrece el permiso una vez', await js('U.exq'));
await js(`(document.querySelector('[data-a=exn]').click(),1)`); await wait(800); P('Ahora no lo cierra', !(await js('!!document.querySelector(".panel.float")')));
log('alarmas programadas', (sh('adb shell dumpsys alarm').match(new RegExp('tag=.*' + PK, 'g')) || []).length);
await js(`(S.tasks.push({id:'p2',t:'Otra',d:HB.add(today,1),h:'11:00',ev:1}),save(),render(),1)`); await wait(5000); P('guardar otra vez tampoco', enApp() || arriba());
sh('adb shell input keyevent 3'); await wait(3000); await abrir(); P('reabrir vuelve a Rumbo', enApp() || arriba());
await js('MuninNative.testNotif()'); let lleg = 0; for (let i = 0; i < 24 && !lleg; i++) { await wait(5000); if (/Así te van/.test(sh('adb shell dumpsys notification --noredact'))) lleg = (i + 1) * 5 } P('aviso sin el permiso, a los ' + lleg + ' s', lleg > 0);
await js(`(exPide(),1)`); await wait(4000); P('Permitir abre el ajuste', /settings/.test(arriba()) || arriba()); foto('2-ajuste'); sh('adb shell input keyevent 4'); await wait(5000); P('atrás vuelve y no insiste', enApp() || arriba());
// atrás
const atras = async () => { sh('adb shell input keyevent 4'); await wait(2500) };
await js(`(U.v='fin',U.fs='res',U.nm=true,render(),1)`); await wait(1000); await atras(); P('atrás cierra el cuadro', enApp() && (await js('U.nm')) === false); await atras(); P('atrás vuelve a Hoy', enApp() && (await js('U.v')) === 'hoy'); await atras(); P('atrás desde Hoy sale', !enApp()); await abrir(); P('y al volver sigue todo', enApp() && (await js('S.tasks.length')) === 2);
// PIN
await js(`(U.v='cfg',U.cs='sec',U.sp='new',render(),1)`); await wait(1000); await atras(); P('PIN: atrás lo cierra', (await js('U.sp')) === null);
// montos con el teclado
for (const [t, v] of [['50.000', 50000], ['1.234.567', 1234567], ['50.000,50', 50000.5], ['1,5', 1.5], ['50000', 50000]]) {
  await js(`(S.tx=[],U.v='fin',U.fs='res',U.nm=false,render(),U.nm=true,render(),(f=>{f.elements.c.value='Comida'})(document.querySelector('form[data-f=tx]')),1)`); await wait(700);
  const r = await js(`(()=>{const e=document.querySelector('form[data-f=tx] [name=a]');const t=e.getBoundingClientRect();return [(t.x+40)*devicePixelRatio,(t.y+20)*devicePixelRatio+(+(navigator.userAgent.match(/Chrome\\/(\\d+)/)||[])[1]<140?${process.env.CONF >= 35 ? 128 : 128}:0)]})()`);
  sh(`adb shell input tap ${Math.round(r[0])} ${Math.round(r[1])}`); await wait(1800); sh(`adb shell input text '${t}'`); await wait(900); if (t === '50.000') foto('3-monto');
  await js(`(document.querySelector('form[data-f=tx]').requestSubmit(),1)`); await wait(500); const g = await js('S.tx.map(x=>x.a)'); P('monto ' + t, JSON.stringify(g) === JSON.stringify([v]) || g);
}
// enfoque en segundo plano, con permiso
sh(`adb shell appops set ${PK} SCHEDULE_EXACT_ALARM allow`); await wait(1000); await abrir(); await conectar();
await js(`(U.nm=false,U.v='hoy',U.pom='w',U.pol=25,U.por=true,U.poe=Date.now()+25000,save(),render(),1)`); await wait(4000); sh('adb shell input keyevent 3'); await wait(28000); P('enfoque avisa en segundo plano', /Bloque de enfoque terminado/.test(sh('adb shell dumpsys notification --noredact')));
sh('adb shell cmd statusbar expand-notifications'); await wait(2000); foto('4-avisos');
log('FATALES', (sh('adb logcat -d').match(/FATAL EXCEPTION|ANR in io.github/g) || []).length);
process.exit(0);
