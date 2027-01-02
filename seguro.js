/* Seguridad de Rumbo: cifrado, respaldos con clave y «Protección máxima» (todo cifrado, con PIN o huella para abrir).
   Se carga antes que la app. Lo que usa S, U, tr, render… está definido en index.html y se llama recién después.
   - Protección máxima existe solo en Android: una llave al azar cifra los datos (AES-256-GCM). Esa llave se guarda envuelta
     con el PIN + el chip de seguridad del teléfono, con la huella y con la clave de recuperación (ver RumboCofrePlugin.java).
   - El archivo cifrado se puede abrir en cualquier aparato con la clave de recuperación: es también el formato del respaldo. */
const SG={
 IT:600000,
 b64(u){let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)},
 de64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u},
 azar(n){return crypto.getRandomValues(new Uint8Array(n))},
 // Estira un PIN o una clave para que probar combinaciones sea lento.
 async deriva(txt,sal,it){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(String(txt).normalize('NFC')),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:this.de64(sal),iterations:it||this.IT},k,256))},
 llave(b,usos){return crypto.subtle.importKey('raw',b,'AES-GCM',false,usos||['encrypt','decrypt'])},
 async cifra(k,u){const iv=this.azar(12);return{iv:this.b64(iv),d:new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,u))}},
 async descifra(k,iv,u){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:this.de64(iv)},k,u))},
 // La clave se compara sin espacios ni guiones y sin distinguir mayúsculas solo si es una generada por Rumbo.
 normaClave(c){const t=String(c||'').trim(),g=t.toUpperCase().replace(/[\s-]/g,'');return /^[A-HJ-NP-Z2-9]{20}$/.test(g)?g:t},
 generaClave(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return [...this.azar(20)].map((x,i)=>(i&&i%4===0?'-':'')+A[x%32]).join('')},
 // Respaldo cifrado: {rumbo:2, sal, it, kiv+kw (llave envuelta con la clave), iv+dat (datos)}
 async sella(txt,clave){const sal=this.b64(this.azar(16)),K=this.azar(32),w=await this.cifra(await this.llave(await this.deriva(this.normaClave(clave),sal)),K),x=await this.cifra(await this.llave(K),new TextEncoder().encode(txt));
  return JSON.stringify({rumbo:2,sal,it:this.IT,kiv:w.iv,kw:this.b64(w.d),iv:x.iv,dat:this.b64(x.d)})},
 async abre(o,clave){const it=+o.it;if(!(it>=100000&&it<=5000000))throw new Error('formato');
  const K=await this.descifra(await this.llave(await this.deriva(this.normaClave(clave),o.sal,it)),o.kiv,this.de64(o.kw));return new TextDecoder().decode(await this.descifra(await this.llave(K),o.iv,this.de64(o.dat)))},
 cifrado:o=>!!(o&&o.rumbo===2&&typeof o.dat==='string'&&typeof o.kw==='string'),
 // Datos que vienen de afuera (un respaldo, otro aparato): en los campos que no son texto escrito por la persona no puede haber
 // caracteres de HTML. Así un archivo armado con malicia no logra meter código en la pantalla.
 TEXTO:new Set(['t','n','c','e','ti','lu','tg','a','u','x','g','w','nt','un','cat','mo','de']),
 limpia(o,k,top){const q=s=>s.replace(/[<>"'`&]/g,'');
  if(typeof o==='string')return this.TEXTO.has(k)?o:q(o);
  if(Array.isArray(o))return o.map(x=>this.limpia(x,k));
  if(o&&typeof o==='object'){const n={};for(const z of Object.keys(o)){if(z==='__proto__'||z==='constructor'||z==='prototype')continue;n[q(z)]=this.limpia(o[z],z)}
   if(k==='acc'||k==='mon')['c'].forEach(z=>{if(typeof n[z]==='string')n[z]=q(n[z])});return n}
  return o}
};

/* ---- Protección máxima ---- */
const CF={on:false,cerrado:false,bio:false,fk:null,e:null,modo:'pin',msg:'',va:false,form:null,viejas:0};
try{CF.cerrado=localStorage.getItem('rumbo-cofre')==='1'&&!!window.MuninNative}catch(e){}
const cfP=()=>(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.RumboCofre)||null;
const cfMarca=v=>{try{v?localStorage.setItem('rumbo-cofre','1'):localStorage.removeItem('rumbo-cofre')}catch(e){}};
const cfTiempo=ms=>{const s=Math.ceil(ms/1000);return s<=90?tr('{0} segundos',s):tr('{0} minutos',Math.ceil(s/60))};
// Guardado: se junta lo que cambia en un cuarto de segundo y Android lo escribe cifrado, en orden y sin dejar el archivo a medias.
let cfT=0,cfPend=false,cfUlt=Promise.resolve();
function cfGuarda(){cfPend=true;clearTimeout(cfT);cfT=setTimeout(cfYa,250)}
function cfYa(){clearTimeout(cfT);if(!cfPend||!CF.on||CF.cerrado)return cfUlt;cfPend=false;
 cfUlt=cfP().guardar({json:JSON.stringify(S)}).then(()=>{CF.falla=false;cfCopia()}).catch(()=>{cfPend=true;if(!CF.falla)toast(tr('No se pudo guardar. Rumbo lo intenta de nuevo.'));CF.falla=true;cfT=setTimeout(cfYa,3000)});return cfUlt}
document.addEventListener('visibilitychange',()=>{if(document.hidden)cfYa()});
// Copia diaria en Documentos/Rumbo: con la protección activada va cifrada y se abre con la clave de recuperación.
async function cfCopia(ya){if(!CF.on||CF.cop)return;CF.cop=true;try{const d=iso(new Date());if(!ya&&localStorage.getItem('munin-copia-dia')===d)return;
  const t=(await cfP().copia()).texto;await MuninNative.copiaTexto(d,t);localStorage.setItem('munin-copia-dia',d)}catch(e){}finally{CF.cop=false}}
// Cierra con llave: guarda, olvida la llave y recarga, así en memoria no queda nada.
function cfCierra(){if(!CF.on||CF.cerrado)return;clearTimeout(window.__calT);const g=cfYa();CF.cerrado=true;render();
 Promise.resolve(g).then(()=>cfPend?cfP().guardar({json:JSON.stringify(S)}):null).then(()=>cfP().cerrar()).then(()=>location.reload()).catch(()=>{CF.cerrado=false;toast(tr('No se pudo guardar. Rumbo lo intenta de nuevo.'));cfPend=true;cfYa();render()})}
async function cfDentro(r){const o=JSON.parse(r.json);S=Object.assign({tasks:[],habits:[],tx:[],acc:[]},o);CF.on=true;CF.cerrado=false;CF.modo='pin';CF.msg='';CF.bio=!!r.bio;CF.fk=await SG.llave(SG.de64(r.fotos));
 cfMarca(1);try{localStorage.removeItem(K)}catch(e){}MuninNative.borraClara();
 U.unl=true;U.last=Date.now();if(S.bor){U.nd=S.bor;U.dt='n'}mig();runRec();save();cfPantalla();render();imgGC();cfFotos(true);bqLoad();calLoad();fxLoad();cfMide()}
// Arranque con la protección activada.
async function cfInicio(){render();const p=cfP();try{const e=CF.e=await p.estado();
  if(!e.hay){cfMarca(0);CF.cerrado=false;return false}
  if(e.abierto){await cfDentro(await p.leer());return true}
  CF.bio=e.bio;if(!e.pin)CF.modo='clave';render();if(e.bio)cfBio();return true}
 catch(x){CF.msg=tr('No se pudieron leer los datos protegidos. Cierra Rumbo y ábrela de nuevo.');render();return true}}
// Si se perdió la marca (por ejemplo, al restaurar el teléfono) pero los datos cifrados están, se usan esos.
async function cfRescata(hay){const p=cfP();if(!p||CF.on||CF.cerrado)return CF.cerrado;try{const e=await p.estado();if(!e.hay)return false;
  if(hay&&!e.listo&&(S.tasks.length||S.habits.length||S.tx.length)){await p.olvidar();return false} // quedó a medio activar o desactivar: valen los datos sin cifrar
  cfMarca(1);CF.cerrado=true;await cfInicio();return true}catch(x){return false}}
async function cfBio(){if(CF.va)return;CF.va=true;try{await cfDentro(await cfP().abrirBio({titulo:'Rumbo',sub:tr('Desbloquear Rumbo'),no:tr('Usar PIN')}))}
 catch(x){if(String(x&&x.code)==='cambio'){CF.bio=false;CF.msg=tr('Cambiaron las huellas del teléfono. Entra con tu PIN y activa la huella de nuevo.')}}finally{CF.va=false;if(CF.cerrado)render()}}
const cfNivel=()=>CF.on||CF.cerrado?2:pinSet()?1:0;
function cfPantalla(){const p=cfP();if(p)p.pantalla({nivel:cfNivel()}).catch(()=>{})}
// Fotos de comprobantes: se cifran con una llave derivada de la misma llave.
async function cfFotos(si){let n=0;try{for(const k of await IMG.keys()){const b=await IMG.crudo(k);if(!b)continue;if(si&&b instanceof Blob)await IMG.put(k,b);else if(!si&&!(b instanceof Blob))await IMG.pone(k,await cfFoto(b));n++}}catch(e){if(!si)throw e}return n}
async function cfFoto(x){return new Blob([await SG.descifra(CF.fk,x.iv,x.d)],{type:x.ty||'image/jpeg'})}
async function cfSello(b){const c=await SG.cifra(CF.fk,new Uint8Array(await b.arrayBuffer()));return{iv:c.iv,d:c.d,ty:b.type}}
async function cfMide(){if(!(window.MuninNative&&MuninNative.copiasClaras))return;try{CF.viejas=(await MuninNative.copiasClaras()).length;if(U.v==='cfg'&&!enUso())render()}catch(e){}}

/* ---- Pantallas ---- */
const cfIn=(n,ph,x)=>`<input type="password" name="${n}" placeholder="${ph}" aria-label="${ph}" required autocomplete="off"${x===undefined?' inputmode="numeric" maxlength="12"':x}>`;
function cfPinta(){const B=document.querySelector('#app'),m=CF.modo,va=CF.va?' disabled':'';$('#ttl').textContent='Rumbo';$('#sub').textContent='';$('#act').innerHTML='';$('#nav').innerHTML='';
 const P=t=>`<div class="empty" style="padding:0 0 12px;text-align:left">${t}</div>`;let h;
 if(!CF.e&&!CF.msg){B.innerHTML='';return}
 if(m==='pin')h=`<h2>${tr('Rumbo está protegida')}</h2>${P(tr('Ingresa tu PIN para continuar.'))}<form class="add" data-cff="pin">${cfIn('p','PIN')}<button class="main"${va}>${CF.va?tr('Abriendo…'):tr('Desbloquear')}</button>${CF.bio?`<button type="button" class="chip" data-cf="bio">${tr('Usar huella')}</button>`:''}</form><button type="button" class="chip" style="margin-top:14px" data-cf="olvide">${tr('Olvidé mi PIN')}</button>`;
 else if(m==='clave')h=`<h2>${tr('Clave de recuperación')}</h2>${P(tr('Escribe la clave que anotaste al activar la Protección máxima. Después eliges un PIN nuevo.'))}<form class="add" data-cff="clave">${cfIn('c',tr('Clave de recuperación'),' autocapitalize="characters" spellcheck="false"').replace('type="password"','type="text"')}<button class="main"${va}>${CF.va?tr('Abriendo…'):tr('Abrir')}</button>${CF.e&&CF.e.pin?`<button type="button" class="chip" data-cf="volver">${tr('Volver')}</button>`:''}</form><button type="button" class="chip" style="margin-top:14px" data-cf="nada">${CF.cf?tr('Se borran todos los datos de Rumbo de este teléfono. Toca de nuevo.'):tr('No tengo la clave')}</button>${CF.cf?P('<br>'+tr('Sin el PIN ni la clave nadie puede abrir estos datos, tampoco el soporte de Rumbo.')):''}`;
 else h=`<h2>${tr('Elige un PIN nuevo')}</h2><form class="add" data-cff="nuevo">${cfIn('a',tr('Nuevo PIN (6 a 12 números)'))}${cfIn('b',tr('Repite el PIN'))}<button class="main"${va}>${tr('Guardar')}</button></form>`;
 B.innerHTML=`<div class="panel" style="margin-top:12px">${h}${CF.msg?`<div class="empty neg" role="alert" style="padding:10px 0 0;text-align:left">${esc(CF.msg)}</div>`:''}</div>`}
const PINOK=a=>/^\d{6,12}$/.test(a)&&!/^(\d)\1+$/.test(a)&&!'01234567890123456789'.includes(a)&&!'98765432109876543210'.includes(a);
const pinMal=()=>tr('El PIN debe tener de 6 a 12 números y no puede ser una serie como 123456 o 111111.');
// Sección de Ajustes > Seguridad
function cfHtml(){if(!cfP())return '';const f=CF.form,P=t=>`<div class="empty" style="padding:0 0 10px;text-align:left">${t}</div>`,va=f&&f.va?' disabled':'',M=f&&f.msg?`<div class="empty neg" role="alert" style="padding:8px 0 0;text-align:left">${esc(f.msg)}</div>`:'';
 const clave=`<label class="fl" style="flex:1 1 100%">${tr('Clave de recuperación')}<input type="text" name="c" value="${f?esc(f.clave||''):''}" required minlength="12" maxlength="100" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><label class="fl" style="flex:1 1 100%">${tr('Escribe los últimos 4 caracteres de la clave')}<input type="text" name="u" required maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>`,
  ojo=P(`<b>${tr('Anota esta clave en papel o en un gestor de contraseñas.')}</b> ${tr('Si pierdes el PIN y también la clave, tus datos no se pueden recuperar. Ni Rumbo ni Google pueden abrirlos.')}`),no=`<button type="button" class="chip" data-cf="no">${tr('Cancelar')}</button>`;
 let h=`<h2 style="margin-top:22px">${tr('Protección máxima')}</h2>`;
 if(f&&f.k==='on')h+=ojo+`<form class="add" data-cff="on">${clave}${pinSet()?cfIn('o',tr('PIN actual')):''}${cfIn('a',tr('PIN para abrir Rumbo (6 a 12 números)'))}${cfIn('b',tr('Repite el PIN'))}<button class="main"${va}>${f.va?tr('Cifrando…'):tr('Activar')}</button>${no}</form>`+M;
 else if(f&&f.k==='cla')h+=ojo+`<form class="add" data-cff="cla">${clave}${cfIn('o',tr('PIN actual'))}<button class="main"${va}>${tr('Guardar')}</button>${no}</form>`+M;
 else if(f&&f.k==='off')h+=P(tr('Los datos vuelven a guardarse sin cifrar y el PIN protege solo Finanzas y el respaldo.'))+`<form class="add" data-cff="off">${cfIn('o',tr('PIN actual'))}<button class="main"${va}>${tr('Desactivar')}</button>${no}</form>`+M;
 else if(CF.on)h+=P('✓ '+tr('Activada. Todo Rumbo está cifrado y se abre con tu PIN o tu huella. Las copias de Documentos/Rumbo también van cifradas.'))+`<div class="dots" style="gap:8px"><button class="chip" data-cf="cla">${tr('Cambiar la clave de recuperación')}</button><button class="chip" data-cf="off">${tr('Desactivar')}</button></div>`;
 else h+=P(tr('Cifra todo lo que guardas en Rumbo, también las fotos y la copia diaria, y pide tu PIN o tu huella para abrir la app. Además oculta la pantalla en apps recientes, no permite capturas y quita los detalles de los avisos y del widget.'))+`<div class="dots"><button class="main" data-cf="on">${tr('Activar Protección máxima')}</button></div>`;
 if(CF.viejas&&pinSet())h+=P('<br>'+tr('Copias anteriores sin cifrar en Documentos/Rumbo: {0}. Cualquiera que abra esa carpeta puede leerlas.',CF.viejas))+`<div class="dots"><button class="chip" data-cf="viejas">${CF.cv?tr('Se borran para siempre. Toca de nuevo.'):tr('Borrar las copias sin cifrar')}</button></div>`;
 return h}
// Respaldo cifrado en un archivo (también en la web)
function rkHtml(){const f=CF.rk;return `<h2 style="margin-top:22px">${tr('Respaldo cifrado')}</h2><div class="empty" style="padding:0 0 10px;text-align:left">${tr('Un archivo que solo se abre con la clave que elijas. Es la forma segura de guardarlo en la nube o mandarlo por mail. Para restaurarlo, usa «Abrir archivo».')}</div>${locked()?`<div class="empty" style="padding:0;text-align:left">${tr('El respaldo está protegido: desbloquea con tu PIN en Finanzas.')}</div>`:f?`<form class="add" data-cff="rk">${cfIn('a',tr('Clave (12 caracteres o más)'),' minlength="12" maxlength="100"')}${cfIn('b',tr('Repite la clave'),' maxlength="100"')}<button class="main"${f.va?' disabled':''}>${tr('Guardar archivo')}</button><button type="button" class="chip" data-cf="rkno">${tr('Cancelar')}</button></form>${f.msg?`<div class="empty neg" role="alert" style="padding:8px 0 0;text-align:left">${esc(f.msg)}</div>`:''}`:`<div class="dots"><button class="chip" data-cf="rk">${tr('Crear respaldo cifrado')}</button></div>`}${CF.ra?`<div class="scrim" data-cf="rano"></div><div class="panel float" role="dialog" aria-modal="true" aria-label="${tr('Respaldo cifrado')}"><h2>${tr('Respaldo cifrado')}</h2><div class="empty" style="padding:0 0 10px;text-align:left">${tr('Escribe la clave de este respaldo. Reemplaza todos los datos actuales.')}</div><form class="add" data-cff="ra">${cfIn('c',tr('Clave'),' maxlength="100"')}<button class="main"${CF.ra.va?' disabled':''}>${tr('Restaurar')}</button><button type="button" class="chip" data-cf="rano">${tr('Cancelar')}</button></form>${CF.ra.msg?`<div class="empty neg" role="alert">${esc(CF.ra.msg)}</div>`:''}</div>`:''}`}

/* ---- Acciones ---- */
// Con la protección cerrada, ningún toque llega a la app.
['click','submit','change','input'].forEach(t=>document.addEventListener(t,e=>{if(CF.on&&!CF.cerrado&&locked()&&t!=='input'){cfCierra();e.preventDefault();e.stopImmediatePropagation();return}
 if(CF.on&&!CF.cerrado&&Date.now()-(CF.toq||0)>20000){CF.toq=Date.now();cfP().tocar({ms:lockMs()}).catch(()=>{})}
 if(CF.cerrado&&!(e.target.closest&&e.target.closest('[data-cf],[data-cff]'))){e.preventDefault();e.stopImmediatePropagation()}},true));
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-cf]');if(!b)return;e.stopImmediatePropagation();const a=b.dataset.cf;if(a!=='nada')CF.cf=false;if(a!=='viejas')CF.cv=false;
 if(a==='bio')return cfBio();
 if(a==='olvide'){CF.modo='clave';CF.msg=''}
 else if(a==='volver'){CF.modo='pin';CF.msg=''}
 else if(a==='nada'){if(!CF.cf)CF.cf=true;else{await cfP().olvidar();cfMarca(0);await IMG.clear();try{localStorage.removeItem('munin-copia-dia')}catch(x){}location.reload();return}}
 else if(a==='on'||a==='cla')CF.form={k:a,clave:SG.generaClave()};
 else if(a==='off')CF.form={k:'off'};
 else if(a==='no')CF.form=null;
 else if(a==='rk')CF.rk={};else if(a==='rkno')CF.rk=null;else if(a==='rano'){CF.ra=null;U.bk=''}
 else if(a==='viejas'){if(!CF.cv)CF.cv=true;else{CF.cv=false;const n=await MuninNative.borraCopiasClaras();toast(tr('Copias sin cifrar borradas: {0}.',n));await cfMide()}}
 render()},true);
document.addEventListener('submit',e=>{const k=e.target.dataset&&e.target.dataset.cff;if(!k)return;e.preventDefault();e.stopImmediatePropagation();cfEnvia(k,new FormData(e.target))},true);
async function cfEnvia(k,d){const g=n=>String(d.get(n)||''),p=cfP();
 if(k==='pin'||k==='clave'||k==='nuevo'){if(CF.va)return;CF.va=true;CF.msg='';render();
  try{
   if(k==='pin'){const r=await p.abrir({kek:SG.b64(await SG.deriva(g('p'),CF.e.pinSal))});if(r.ok)await cfDentro(r);else CF.msg=r.espera?tr('Demasiados intentos. Espera {0}.',cfTiempo(r.espera)):r.llave?tr('Este teléfono ya no reconoce tu PIN. Entra con la clave de recuperación.'):tr('PIN incorrecto.')}
   else if(k==='clave'){const r=await p.abrirClave({kek:SG.b64(await SG.deriva(SG.normaClave(g('c')),CF.e.sal,CF.e.it))});if(r.ok){CF.r=r;CF.modo='nuevo'}else CF.msg=tr('Esa no es la clave de recuperación.')}
   else if(!PINOK(g('a')))CF.msg=pinMal();else if(g('a')!==g('b'))CF.msg=tr('Los PIN no coinciden.');
   else{const sal=SG.b64(SG.azar(16));await p.cambiarPin({kek:SG.b64(await SG.deriva(g('a'),sal)),sal});const r=CF.r;CF.r=null;await cfDentro(r);toast(tr('PIN guardado.'))}
  }catch(x){CF.msg=tr('No se pudieron leer los datos protegidos. Cierra Rumbo y ábrela de nuevo.')}
  CF.va=false;if(CF.cerrado)render();return}
 if(k==='rk'){const f=CF.rk;if(f.va)return;if(g('a').trim().length<12)f.msg=tr('La clave debe tener al menos 12 caracteres.');else if(g('a')!==g('b'))f.msg=tr('Las claves no coinciden.');
  else{f.va=true;render();try{await saveFile('rumbo-respaldo-cifrado-'+today+'.json',await SG.sella(JSON.stringify(S),g('a')),'application/json');CF.rk=null}catch(x){f.va=false;f.msg=tr('No se pudo crear el respaldo.')}}return render()}
 if(k==='ra'){const f=CF.ra;if(f.va)return;f.va=true;f.msg='';render();let o=null;try{o=JSON.parse(await SG.abre(f.o,g('c')))}catch(x){}
  f.va=false;if(!o){f.msg=tr('La clave no abre este respaldo.');return render()}CF.ra=null;if(!respPone(o))U.msg=tr('El respaldo no es válido.');return render()}
 const f=CF.form;if(!f||f.va)return;f.msg='';if(d.has('c'))f.clave=g('c');const mal=m=>{f.va=false;f.msg=m;render()};
 if(k==='on'||k==='cla'){const c=f.clave.trim();if(c.length<12)return mal(tr('La clave debe tener al menos 12 caracteres.'));if(g('u').trim().toUpperCase()!==c.slice(-4).toUpperCase())return mal(tr('Los últimos 4 caracteres no coinciden con la clave.'))}
 if(k==='on'){if(!PINOK(g('a')))return mal(pinMal());if(g('a')!==g('b'))return mal(tr('Los PIN no coinciden.'))}
 f.va=true;render();
 if(d.has('o')){const r=await tryPin(g('o'));if(r!==true)return mal(pinBad(r))}
 try{const sal=SG.b64(SG.azar(16)),kc=f.clave?SG.b64(await SG.deriva(SG.normaClave(f.clave),sal)):'';
  if(k==='on'){const ps=SG.b64(SG.azar(16)),kp=SG.b64(await SG.deriva(g('a'),ps));
   if(U.nd)S.bor=U.nd;
   // Android escribe el archivo cifrado, lo vuelve a leer y lo compara. Recién entonces se borra lo que estaba sin cifrar.
   const antes=JSON.stringify(S),r=await p.crear({kek:kp,sal:ps,kekClave:kc,salClave:sal,it:SG.IT,json:antes});
   CF.fk=await SG.llave(SG.de64(r.fotos));CF.on=true;cfMarca(1);['rumbo-pin','rumbo-bio','rumbo-pin-f','rumbo-nd',K].forEach(x=>localStorage.removeItem(x));await MuninNative.borraClara();
   CF.bio=false;CF.form=null;U.unl=true;U.last=Date.now();p.tocar({ms:lockMs()}).catch(()=>{});await cfFotos(true);save();await cfYa();await p.listo();await cfCopia(true);cfPantalla();await cfMide();toast(tr('Protección máxima activada.'))}
  else if(k==='cla'){await p.cambiarClave({kek:kc,sal,it:SG.IT});CF.form=null;await cfCopia(true);toast(tr('Clave de recuperación cambiada.'))}
  else if(k==='off'){clearTimeout(cfT);await cfFotos(false);delete S.bor;const j=JSON.stringify(S);localStorage.setItem(K,j);if(localStorage.getItem(K)!==j)throw new Error('espacio');
   await pinPone(g('o'));await MuninNative.persistYa(j); // en disco antes de borrar lo cifrado
   CF.on=false;CF.fk=null;CF.bio=false;cfMarca(0);await p.quitar();CF.form=null;cfPend=false;save();cfPantalla();toast(tr('Protección máxima desactivada.'))}
  render()}catch(x){if(k==='off'){try{localStorage.removeItem(K)}catch(y){}}mal(tr('No se pudo completar. Tus datos siguen como estaban.'))}}
