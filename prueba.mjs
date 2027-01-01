import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'num-' + process.env.CONF; mkdirSync(D, { recursive: true });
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
sh(`adb shell cmd locale set-app-locales ${PK} --locales es-AR`); log('idioma app', sh(`adb shell cmd locale get-app-locales ${PK}`).trim()); sh(`adb shell appops set ${PK} SCHEDULE_EXACT_ALARM allow`); sh('adb logcat -c'); sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(12000);
if (!await conectar()) { log('NO CONECTA', arriba()); foto('noconecta'); process.exit(0) }
log('ua', await js('navigator.userAgent.slice(0,60)+navigator.language+(1.5).toLocaleString()'));
await js(`(localStorage.setItem('rumbo-idioma','es'),localStorage.setItem('rumbo-tour','1'),PICK=false,U.tour=null,LANG='es',render(),1)`);
for (const t of ['50.000', '1.234.567', '50.000,50', '50000,5', '1,5', '50000']) {
  await js(`(S.tx=[],U.v='fin',U.fs='res',U.nm=false,render(),U.nm=true,render(),1)`); await wait(700);
  const r = await js(`(()=>{const e=document.querySelector('form[data-f=tx] [name=a]');e.scrollIntoView({block:'center'});const t=e.getBoundingClientRect();return [(t.x+40)*devicePixelRatio,(t.y+20)*devicePixelRatio+(window.outerHeight-innerHeight)*0]})()`);
  await js(`(document.querySelector('form[data-f=tx] [name=a]').focus(),1)`);
  sh(`adb shell input tap ${Math.round(r[0])} ${Math.round(r[1])}`); await wait(1500); sh(`adb shell input text '${t}'`); await wait(900);
  if (t === '50.000') foto('numero');
  log('escribo', t, 'campo:', JSON.stringify(await js(`(()=>{const e=document.querySelector('form[data-f=tx] [name=a]');return [document.activeElement===e,e.value,e.validity.badInput]})()`)));
  await js(`(document.querySelector('form[data-f=tx]').requestSubmit(),1)`); await wait(400); log('   se guarda:', JSON.stringify(await js('S.tx.map(x=>x.a)')));
}
await js(`(U.nm=false,U.v='dia',render(),1)`); await wait(800);
await js(`(document.querySelector('form[data-f=dj] textarea').scrollIntoView({block:'center'}),1)`);
const r = await js(`(()=>{const t=document.querySelector('form[data-f=dj] textarea').getBoundingClientRect();return [(t.x+50)*devicePixelRatio,(t.y+60)*devicePixelRatio]})()`);
sh(`adb shell input tap ${Math.round(r[0])} ${Math.round(r[1])}`); await wait(3000); foto('teclado');
sh('adb shell input keyevent 4'); await wait(1500);
await js(`(U.v='fin',U.fs='res',U.nm=true,render(),1)`); await wait(1200); log('antes de atrás', arriba()); sh('adb shell input keyevent 4'); await wait(3000); log('atrás con cuadro abierto:', arriba()); foto('atras');
ws.close(); process.exit(0);
