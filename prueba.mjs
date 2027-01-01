import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'm55-' + process.env.CONF; mkdirSync(D, { recursive: true });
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
// montos con el teclado
for (const [t, v] of [['50.000', 50000], ['1.234.567', 1234567], ['50.000,50', 50000.5], ['1,5', 1.5], ['50000', 50000]]) {
  await js(`(S.tx=[],U.v='fin',U.fs='res',U.nm=false,render(),U.nm=true,render(),(f=>{f.elements.c.value='Comida'})(document.querySelector('form[data-f=tx]')),1)`); await wait(700);
  const r = await js(`(()=>{const e=document.querySelector('form[data-f=tx] [name=a]');const t=e.getBoundingClientRect();return [(t.x+40)*devicePixelRatio,(t.y+20)*devicePixelRatio+(+(navigator.userAgent.match(/Chrome\\/(\\d+)/)||[])[1]<140?${process.env.CONF >= 35 ? 128 : 128}:0)]})()`);
  sh(`adb shell input tap ${Math.round(r[0])} ${Math.round(r[1])}`); await wait(1800); sh(`adb shell input text '${t}'`); let val='';for(let q=0;q<20;q++){await wait(700);val=await js(`document.querySelector('form[data-f=tx] [name=a]').value`);if(val===t)break}log('   campo:',val); if (t === '50.000') foto('3-monto');
  await js(`(document.querySelector('form[data-f=tx]').requestSubmit(),1)`); await wait(500); const g = await js('S.tx.map(x=>x.a)'); P('monto ' + t, JSON.stringify(g) === JSON.stringify([v]) || g);
}
// montos con el teclado
for (const [t, v] of [['2.500', 2500], ['1.234.567', 1234567], ['50.000,50', 50000.5], ['1,5', 1.5], ['50000', 50000]]) {
  await js(`(S.tx=[],U.v='fin',U.fs='res',U.nm=false,render(),U.nm=true,render(),(f=>{f.elements.c.value='Comida'})(document.querySelector('form[data-f=tx]')),1)`); await wait(700);
  const r = await js(`(()=>{const e=document.querySelector('form[data-f=tx] [name=a]');const t=e.getBoundingClientRect();return [(t.x+40)*devicePixelRatio,(t.y+20)*devicePixelRatio+(+(navigator.userAgent.match(/Chrome\\/(\\d+)/)||[])[1]<140?${process.env.CONF >= 35 ? 128 : 128}:0)]})()`);
  sh(`adb shell input tap ${Math.round(r[0])} ${Math.round(r[1])}`); await wait(1800); sh(`adb shell input text '${t}'`); let val='';for(let q=0;q<20;q++){await wait(700);val=await js(`document.querySelector('form[data-f=tx] [name=a]').value`);if(val===t)break}log('   campo:',val); if (t === '50.000') foto('3-monto');
  await js(`(document.querySelector('form[data-f=tx]').requestSubmit(),1)`); await wait(500); const g = await js('S.tx.map(x=>x.a)'); P('monto ' + t, JSON.stringify(g) === JSON.stringify([v]) || g);
}
process.exit(0);
