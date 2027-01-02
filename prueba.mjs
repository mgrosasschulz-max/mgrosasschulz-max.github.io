import { execSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const D = 'seg-' + process.env.CONF; mkdirSync(D, { recursive: true });
const out = []; const log = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); out.push(s); writeFileSync(D + '/log.txt', out.join('\n')) };
const sh = (c, t = 20000) => { try { return execSync(c, { timeout: t, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 5e7 }) } catch (e) { return 'ERR ' + (e.stdout || '') + (e.stderr || e.message) } };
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
    const pid = sh(`adb shell pidof ${PK}`).trim(), todos = [...new Set(sh('adb shell cat /proc/net/unix').match(/webview_devtools_remote_\d+/g) || [])], s = todos.find(x => x === 'webview_devtools_remote_' + pid); if (todos.length > 1) log('otros webview abiertos', todos.length - 1);
    if (s) { sh(`adb forward tcp:9333 localabstract:${s}`);
      try { const l = await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(8000) })).json(), p = l.find(x => /localhost/.test(x.url)); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; setTimeout(() => ko(new Error('ws')), 8000) }); ws.onmessage = m => { const d = JSON.parse(m.data); if (esp[d.id]) { esp[d.id](d); delete esp[d.id] } }; return true } } catch (e) { log('reintento de conexión', i, String(e).slice(0, 80)) } }
    await wait(2000);
  } log('NO CONECTÓ', arriba()); foto('noconecto'); return false;
}
const js = (e, ms = 40000) => new Promise(r => { const id = ++n; const t = setTimeout(() => r('SIN RESPUESTA'), ms); esp[id] = d => { clearTimeout(t); r(d.result?.exceptionDetails ? 'EXC ' + (d.result.exceptionDetails.exception?.description || '') : d.result?.result?.value) }; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true, userGesture: true } })) });
const d = n => `HB.add(today,${n})`;
// registro continuo: si el simulador se cuelga, queda lo último que pasó
const reg = spawn('sh', ['-c', `adb logcat -v time | grep --line-buffered -vi secreto > /tmp/registro.txt`]);
setTimeout(() => { log('TIEMPO AGOTADO', arriba()); foto('tiempo'); process.exit(0) }, 14 * 60000);
let mudo = 0; const pulso = () => { const r = sh('adb shell echo vivo', 8000); if (/^vivo/.test(r)) { mudo = 0; return } log('SIMULADOR NO CONTESTA', new Date().toISOString(), r.slice(0, 120)); if (++mudo >= 3) { log('CORTO: simulador colgado', sh('free -m').trim(), sh('ps aux --sort=-%cpu | head -5 | cut -c1-150')); process.exit(0) } };
log('instalar 55', sh('adb install vieja.apk', 180000).trim().slice(-80));
sh(`adb shell pm grant ${PK} android.permission.POST_NOTIFICATIONS`);
log('webview', sh('adb shell dumpsys webviewupdate').match(/Current WebView.*/)?.[0]);
sh(`adb shell cmd locale set-app-locales ${PK} --locales es-AR`);
log('versión', sh(`adb shell dumpsys package ${PK}`).match(/versionCode=\d+/)?.[0]);
const vivo = () => sh(`adb shell pidof ${PK}`).trim();
const abrir = async () => { for (let i = 0; i < 4; i++) { const r = sh(`adb shell monkey -p ${PK} -c android.intent.category.LAUNCHER 1`); await wait(9000); if (/^\d+$/.test(vivo()) && sh('adb shell dumpsys activity activities').split('\n').some(l => /ResumedActivity/.test(l) && l.includes(PK))) return; log('NO ABRIÓ', i, 'proceso:', vivo() || 'ninguno', r.trim().slice(-200)); log(sh('adb logcat -d -b crash').slice(-2500)); log(sh('adb logcat -d -b system,main').split('\n').filter(l => /ActivityTaskManager|ActivityManager|lowmemorykiller|Fatal signal/.test(l) && /rumbo|Fatal|lowmem/i.test(l)).slice(-15).map(l => l.slice(0, 260)).join('\n')) } };
const P = (n, v) => log(v === true ? 'BIEN' : 'MAL ', n, v === true ? '' : JSON.stringify(v));
const priv = c => sh(`adb shell run-as ${PK} sh -c "'${c}'"`);
const reabrir = async () => { log('reabrir', new Date().toISOString()); pulso(); try { ws.close() } catch (e) {} sh(`adb shell am force-stop ${PK}`); await wait(1500); pulso(); await abrir(); pulso(); pulso(); pulso(); return conectar() };
const foco = () => sh('adb shell dumpsys window');
await abrir(); if (!await conectar()) { log('NO CONECTA'); foto('noconecta'); process.exit(0) }
for (let i = 0; i < 20 && await js(`document.readyState==='complete'&&typeof S==='object'&&!!S.tasks&&typeof IMG==='object'`) !== true; i++) await wait(1000);
log('siembra', await js(`(async()=>{localStorage.setItem('rumbo-idioma','es');localStorage.setItem('rumbo-tour','1');PICK=false;U.tour=null;S.pais='AR';S.tasks.push({id:'t1',t:'SecretoTarea',d:today,h:'23:58',done:false});S.tx.push({id:'x1',d:today,k:'out',a:777,c:'SecretoGasto',cur:'ARS',ac:'efe',im:1});await IMG.put('x1',new Blob(['fotosecreta'],{type:'image/jpeg'}));const s='abc';localStorage.setItem('rumbo-pin',JSON.stringify({s,h:await pinHash('1234',s)}));save();render();return 1})()`));
await wait(4000); log('copia que deja la 55:', sh('adb shell ls /sdcard/Documents/Rumbo').trim());

ws.close(); log('actualizar', sh('adb install -r nueva.apk', 180000).trim().slice(-80)); sh('adb logcat -c'); await abrir(); await conectar();
P('al actualizar siguen los datos', await js(`S.tasks.length===1&&S.tx[0].a===777&&S.tx.length===1`)); P('y la foto', await js(`IMG.get('x1').then(b=>b.text()).then(t=>t==='fotosecreta')`));
P('política de contenido activa', await js(`new Promise(r=>{const s=document.createElement('script');s.textContent='window.__malo=1';document.head.appendChild(s);setTimeout(()=>r(!window.__malo),300)})`));
P('complementos de Android responden', await js(`Promise.all([Capacitor.Plugins.Filesystem.readdir({path:'',directory:'DATA'}),cfP().estado()]).then(r=>!r[1].hay)`));
P('PIN de 4 de la 55 entra', await js(`tryPin('1234')`)); P('cuesta (ms)', await js(`(async()=>{const t=Date.now();await tryPin('1234');const d=Date.now()-t;return d>50?true:d})()`));
for (let i = 0; i < 5; i++) await js(`tryPin('9999')`); await reabrir(); P('bloqueo por intentos sigue tras cerrar la app', await js(`tryPin('1234').then(r=>r.espera>0)`)); await js(`(localStorage.removeItem('rumbo-pin-f'),cfP().intentoOk().then(()=>1))`);
foto('1-seguridad');
await js(`(U.v='cfg',U.cs='sec',render(),document.querySelector('[data-cf=on]').click(),1)`); await wait(500);
const clave = await js(`document.querySelector('[name=c]').value`); foto('2-activar');
await js(`(f=>{f.elements.u.value=f.elements.c.value.slice(-4);f.elements.o.value='1234';f.elements.a.value='482913';f.elements.b.value='482913';f.requestSubmit();return 1})(document.querySelector('[data-cff=on]'))`);
for (let i = 0; i < 20 && !await js('CF.on'); i++) await wait(1000); await wait(4000);
P('Protección máxima activada', await js(`CF.on&&!CF.cerrado`)); P('mensaje', await js(`CF.form?CF.form.msg:true`));
const f1 = priv('cat files/cofre/datos.json'); P('archivo cifrado en el teléfono', f1.startsWith('{"rumbo":2') && !/Secreto/.test(f1)); P('sin copia clara interna', !/munin-datos/.test(priv('ls files')));
P('capturas bloqueadas', /FLAG_SECURE|fl=[^\n]*SECURE/.test(foco())); foto('3-captura-bloqueada');
const hoy = await js('today'), cop = sh(`adb shell cat /sdcard/Documents/Rumbo/rumbo-respaldo-${hoy}.json`); P('copia de hoy cifrada', cop.startsWith('{"rumbo":2') || cop.slice(0, 80)); P('la copia abre con la clave', await js(`cfP().copia().then(r=>SG.abre(JSON.parse(r.texto),'${clave}')).then(t=>JSON.parse(t).tx[0].a===777)`));
await wait(2500); const not = sh(`adb shell dumpsys alarm`), wid = priv('cat shared_prefs/rumbo_widget.xml') + priv('cat shared_prefs/NOTIFICATION_STORE.xml'); P('widget y avisos sin detalles', !/Secreto/.test(wid) && wid.length > 50);
await js(`(S.tasks.push({id:'t2',t:'Segunda',d:today}),save(),1)`); await wait(1200); await reabrir(); await wait(1500);
P('al abrir pide PIN y no muestra nada', await js(`CF.cerrado&&!S.tasks.length&&!!document.querySelector('[data-cff=pin]')`));
const pon = (f, o) => js(`(f=>{for(const [k,v] of Object.entries(${JSON.stringify(o)}))f.elements[k].value=v;f.requestSubmit();return 1})(document.querySelector('[data-cff=${f}]'))`);
await pon('pin', { p: '111222' }); await wait(5000); P('PIN malo no abre', await js(`CF.cerrado&&/incorrecto/.test(CF.msg)`));
await pon('pin', { p: '482913' }); await wait(6000); P('PIN bueno abre con todo', await js(`!CF.cerrado&&S.tasks.length===2&&S.tx[0].a===777`)); P('foto', await js(`IMG.get('x1').then(b=>b.text()).then(t=>t==='fotosecreta')`));
// muchos intentos
await reabrir(); await wait(1500); for (let i = 0; i < 5; i++) { await pon('pin', { p: '11122' + i }); await wait(3500) } await reabrir(); await wait(1500); await pon('pin', { p: '482913' }); await wait(4000); P('bloqueo por intentos también tras cerrar', await js(`CF.cerrado&&/Demasiados/.test(CF.msg)`));
await js(`document.querySelector('[data-cf=olvide]').click()`); await wait(300); await pon('clave', { c: clave.toLowerCase() }); await wait(5000); await pon('nuevo', { a: '730518', b: '730518' }); await wait(6000); P('la clave de recuperación abre', await js(`!CF.cerrado&&S.tasks.length===2`));
// segundo plano vencido
await js(`(localStorage.setItem('rumbo-lockmin','1'),U.last=Date.now()-120000,1)`); sh('adb shell input keyevent HOME'); await wait(2000); ws.close(); await abrir(); await conectar(); P('vencida en segundo plano: bloquea', await js('CF.cerrado')); await pon('pin', { p: '730518' }); await wait(6000); P('PIN nuevo abre', await js('!CF.cerrado&&S.tasks.length===2'));
// huella (mejor esfuerzo): registrar una en el simulador y usarla
sh('adb shell locksettings set-pin 1111'); sh('adb shell am start -a android.settings.FINGERPRINT_ENROLL'); await wait(4000); sh('adb shell input text 1111'); sh('adb shell input keyevent 66'); await wait(3000);
for (let i = 0; i < 6; i++) { await tocar(/^(more|i agree|agree|next|start|continue|accept)$/i); await wait(800) } for (let i = 0; i < 12; i++) { sh('adb -e emu finger touch 1'); await wait(900) } await tocar(/^done$/i);
ws.close(); await abrir(); await conectar(); if (await js('CF.cerrado')) { await pon('pin', { p: '730518' }); await wait(6000) }
const av = await js(`MuninNative.bioAvail()`); log('huella registrada en el simulador:', av);
if (av) { js(`(U.bav=true,bioGo('on'),1)`); await wait(2500); sh('adb -e emu finger touch 1'); await wait(3000); P('huella activada', await js('CF.bio')); await reabrir(); await wait(2500); sh('adb -e emu finger touch 1'); await wait(5000); P('huella abre Rumbo', await js('!CF.cerrado&&S.tasks.length===2')) }
if (await js('CF.cerrado')) { await pon('pin', { p: '730518' }); await wait(6000) }
// desactivar
await js(`(U.v='cfg',U.cs='sec',render(),document.querySelector('[data-cf=off]').click(),1)`); await wait(500); await pon('off', { o: '730518' }); for (let i = 0; i < 60 && await js('CF.on'); i++) await wait(150); await wait(400); P('desactivar devuelve todo', await js(`!CF.on&&JSON.parse(localStorage['rumbo-v1']).tasks.length===2`)); await reabrir(); P('y sigue al reiniciar', await js(`!CF.on&&S.tasks.length===2&&S.tx.length===1`)); P('sin datos en el registro de Android', (l=>l.length?l.slice(0,3).map(x=>x.slice(0,160)):true)(sh('adb logcat -d').split('\n').filter(x=>/Secreto/.test(x)))); P('foto al final', await js(`IMG.get('x1').then(b=>b.text()).then(t=>t==='fotosecreta')`));
foto('4-final'); log('errores', sh('adb logcat -d').split('\n').filter(l => /FATAL|AndroidRuntime.*rumbo/.test(l)).slice(0, 15).join('\n')); process.exit(0);
