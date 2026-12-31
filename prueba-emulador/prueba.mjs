import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'prueba-emulador/resultado-' + process.env.CONF; mkdirSync(D, { recursive: true });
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
const ESTADO = `(()=>{const f=document.querySelector('form[data-f="tx"]');return f?{monto:f.elements.a.value,tipo:f.elements.k.value,cat:f.elements.c.value,fecha:f.elements.d.value,foto:f.elements.im.files.length,peso:f.elements.im.files[0]&&f.elements.im.files[0].size,msg:document.getElementById('ocr-st').textContent}:null})()`;
const ABRIR = `(()=>{PICK=false;U.tour=null;try{tourDone()}catch(e){};U.v='fin';U.fs='res';U.nm=true;render();return 1})()`;
async function version(v) {
  log(`\n===== VERSION ${v}`);
  sh(`adb uninstall ${PK}`); log('instalar', sh(`adb install apk${v}/Rumbo-debug.apk`, 120000).trim().slice(-200));
  sh(`adb shell pm grant ${PK} android.permission.RECORD_AUDIO`); sh(`adb shell pm grant ${PK} android.permission.POST_NOTIFICATIONS`);
  log('antes de abrir', sh('adb devices').trim(), sh('adb shell getprop ro.product.cpu.abilist').trim()); sh('adb logcat -c'); sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(9000);
  if (!await conectar()) { log('NO CONECTA', arriba()); foto(v + '-noconecta'); log(sh('adb logcat -d -t 80 AndroidRuntime:E *:S')); return }
  log('plugins', await js('Object.keys(Capacitor.Plugins).join()')); await js(ABRIR);
  for (const f of ['ticket.png', 'ticket.jpg', 'ticket.heic', 'ticket420.heic', 'ticketj.heic']) {
    sh('adb logcat -c'); let b = ''; try { b = readFileSync(f).toString('base64') } catch (e) { log(f, 'no existe'); continue }
    log('convertir', f, b.length, await js(`Capacitor.Plugins.RumboImagen.jpeg({data:'${b}'}).then(r=>'ok '+r.data.length,e=>'error '+e.message)`));
    log(sh('adb logcat -d').split('\n').filter(l => /heif|heic|hevc|ImageDecoder|skia|RumboImagen|codec2|MediaCodec/i.test(l)).slice(-12).join('\n'));
  }
  ws.close();
}
for (const v of ['36']) { try { await version(v) } catch (e) { log('FALLO', v, String(e.stack)) } }
process.exit(0);
