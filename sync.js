/* Sincronización de Rumbo entre aparatos, por la carpeta privada de la app en el Google Drive de cada persona.
   - Los datos se parten en elementos sueltos (una tarea, un movimiento, un día de un hábito) y cada uno lleva la hora
     de su último cambio. Al juntar dos aparatos gana, elemento por elemento, el cambio más nuevo. Lo borrado deja una marca.
   - Antes de subir se cifra todo en el aparato (AES-GCM) con una clave que solo conoce la persona.
   - No viajan: las fotos de comprobantes, el PIN, la apariencia ni la unión con el calendario del teléfono. */
// ID de cliente web de Google Cloud. No es secreto. Vacío = la función no se muestra.
const DRIVE_CID='';
const DRIVE_SCOPE='https://www.googleapis.com/auth/drive.appdata',DRIVE_FILE='rumbo-datos.json';

/* ---- Juntar datos (sin red ni pantalla: se prueba en tests/sincronizacion.test.mjs) ---- */
const SY={
 LISTAS:['tasks','habits','tx','acc','bud','rec','goals','debt','rut','obj','nl'],
 SOLO:{tasks:['gc','gl'],tx:['im']},          // datos que valen solo en este aparato
 SUB:{habits:'log',tasks:'dn'},               // mapas por día: cada día se sincroniza por separado
 NO:['gdel','dic','tts','bor'],VIEJO:400*864e5,
 hash(s){let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
  a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return (4294967296*(2097151&b)+(a>>>0)).toString(36)},
 h(v){return v===undefined?'':this.hash(JSON.stringify(v))},
 plano(S){const F={};
  for(const k of Object.keys(S)){const v=S[k];if(v===undefined||this.NO.includes(k)||(k==='fx'&&v&&v.src==='auto'))continue;
   if(k==='notes'){for(const d in v)F['m/notes/'+d]=v[d]}
   else if(k==='focus'){const n={};v.forEach(x=>{const j=JSON.stringify(x);n[j]=(n[j]||0)+1;F['f/focus/'+j+'/'+n[j]]=x})}
   else if(this.LISTAS.includes(k)){v.forEach(x=>{const o={...x},sb=this.SUB[k],p=k+'/'+x.id;(this.SOLO[k]||[]).forEach(q=>delete o[q]);
     if(sb){for(const d in o[sb]||{})F['u/'+p+'/'+d]=o[sb][d];delete o[sb]}
     if(k==='rec'){F['u/'+p+'/last']=o.last;delete o.last}
     F['l/'+p]=o})}
   else F['s/'+k]=v}
  return F},
 // Vuelve a armar los datos. Respeta el orden y los datos propios de este aparato.
 armar(S,F){const N={};for(const k in S)if(this.NO.includes(k)||(k==='fx'&&F['s/fx']===undefined))N[k]=S[k];
  this.LISTAS.forEach(k=>N[k]=[]);N.notes={};N.focus=[];const L={},subs={};
  for(const q in F){const t=q[0],r=q.slice(2),i=r.indexOf('/');
   if(t==='s')N[r]=F[q];else if(t==='m')N.notes[r.slice(i+1)]=F[q];else if(t==='f')N.focus.push(F[q]);
   else if(t==='l')(L[r.slice(0,i)]=L[r.slice(0,i)]||{})[r.slice(i+1)]={...F[q]};
   else if(t==='u'){const [a,b,...c]=r.split('/');(subs[a+'/'+b]=subs[a+'/'+b]||{})[c.join('/')]=F[q]}}
  for(const k in L){const viejo=new Map((S[k]||[]).map(x=>[x.id,x])),pone=id=>{const o=L[k][id];if(!o)return;delete L[k][id];const v=viejo.get(id),s=subs[k+'/'+id],sb=this.SUB[k];
     if(sb&&(s||k==='habits'))o[sb]=s||{};if(k==='rec'&&s)o.last=s.last;
     if(v)(this.SOLO[k]||[]).forEach(q=>{if(v[q]!==undefined)o[q]=v[q]});(N[k]=N[k]||[]).push(o)};
   [...viejo.keys()].forEach(pone);Object.keys(L[k]).forEach(pone)}
  return N},
 // Anota la hora de lo que cambió desde la última vez. ini: hora para lo que no tenía (1 = "viejo", pierde contra Drive).
 sella(M,F,ahora,ini){let n=0;
  for(const k in F){const h=this.h(F[k]),m=M[k];if(m&&!m.x&&m.h===h)continue;n++;
   // Los movimientos fijos los crea cada aparato por su cuenta: valen desde su fecha, así no reviven uno borrado.
   const a=!m&&k.startsWith('l/tx/auto-')?Date.parse(F[k].d+'T00:00Z')||1:0;
   M[k]={t:a||(ini!==undefined&&!m?ini:Math.max(ahora,(m?m.t:0)+1)),h}}
  for(const k in M)if(!M[k].x&&!(k in F)&&k!=='s/fx'){n++;M[k]={t:Math.max(ahora,M[k].t+1),x:1}}
  return n},
 // R es lo que hay en Drive: {elemento:[hora,valor]} o [hora] si se borró. Cambia M y devuelve los datos juntos.
 junta(F,M,R,ahora){const V={...F};let cambio=false;
  const padre=k=>'l/'+k.slice(2).split('/').slice(0,2).join('/'),
   muerto=k=>{if(k[0]!=='u')return false;const p=padre(k),m=M[p],r=R[p],mt=m?m.t:0,rt=r?r[0]:0;return rt>mt?r.length<2:!!(m&&m.x)};
  for(const k in M)if(muerto(k)){delete M[k];if(k in V){delete V[k];cambio=true}}
  for(const k in R){const [t,v]=R[k];if(muerto(k)||(v===undefined&&t<ahora-this.VIEJO&&!M[k]))continue;
   const m=M[k],hr=this.h(v),hm=m?(m.x?'':m.h):null;if(m&&(t<m.t||(t===m.t&&hr<=hm)))continue;
   if(v===undefined){if(k in V)cambio=true;delete V[k];M[k]={t,x:1}}else{if(hr!==hm)cambio=true;V[k]=v;M[k]={t,h:hr}}}
  return{V,cambio}},
 doc(M,V,R,ahora){const D={};for(const k in M){const m=M[k];if(m.x){if(m.t<ahora-this.VIEJO)delete M[k];else D[k]=[m.t]}else if(k in V)D[k]=[m.t,V[k]];else if(R&&R[k])D[k]=R[k]}return D},
 falta(M,R){for(const k in M){if(!R[k]||R[k][0]<M[k].t)return true}return false},
 /* Cifrado */
 b64(u){let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)},
 de64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u},
 async clave(txt,sal){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(txt.normalize('NFC')),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:this.de64(sal),iterations:600000},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])},
 async pasa(u,T){return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new T('gzip'))).arrayBuffer())},
 async cierra(obj,key,sal){let u=new TextEncoder().encode(JSON.stringify(obj)),z=0;if(typeof CompressionStream!=='undefined'){u=await this.pasa(u,CompressionStream);z=1}
  const iv=crypto.getRandomValues(new Uint8Array(12));return JSON.stringify({rumbo:1,sal,z,iv:this.b64(iv),dat:this.b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,u)))})},
 async abre(txt,key){const o=JSON.parse(txt);let u=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:this.de64(o.iv)},key,this.de64(o.dat)));if(o.z)u=await this.pasa(u,DecompressionStream);return JSON.parse(new TextDecoder().decode(u))}
};

/* ---- Conexión y pantalla ---- */
if(typeof window!=='undefined'&&DRIVE_CID)(()=>{
 const nat=()=>!!(window.MuninNative&&MuninNative.driveToken),lee=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}},pone=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
 let C=lee('rumbo-sync',{}),M=lee('rumbo-sync-m',{}),llave=null,est='',form=null,ocupado=false,otra=false,tSel=0,tSync=0,aplica=false,vacio=false;
 const guardaC=()=>pone('rumbo-sync',C),err=(c,m)=>{const e=new Error(m||c);e.code=c;return e};
 const DB=(m,f)=>new Promise((ok,ko)=>{const r=indexedDB.open('rumbo-sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>ko(r.error);r.onsuccess=()=>{const t=r.result.transaction('k',m),q=f(t.objectStore('k'));t.oncomplete=()=>{r.result.close();ok(q.result)};t.onerror=()=>ko(t.error)}});
 // --- permiso de Google
 let gis=null,cli=null,espera=null;
 const tok=lee('rumbo-sync-t',{});
 function gisCarga(){if(nat())return Promise.resolve();return gis||(gis=new Promise((ok,ko)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;
   s.onload=()=>{cli=google.accounts.oauth2.initTokenClient({client_id:DRIVE_CID,scope:DRIVE_SCOPE,callback:r=>{const w=espera;espera=null;if(!w)return;if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,DRIVE_SCOPE))return w.ko(err('permiso',r.error));tok.v=r.access_token;tok.e=Date.now()+(+r.expires_in-120)*1000;pone('rumbo-sync-t',tok);w.ok(tok.v)},error_callback:e=>{const w=espera;espera=null;if(w)w.ko(err(e&&e.type==='popup_failed_to_open'?'ventana':'permiso'))}});ok()};
   s.onerror=()=>{gis=null;s.remove();ko(err('red'))};document.head.appendChild(s)}))}
 // pide=true solo cuando la persona tocó un botón: Google puede mostrar una ventana.
 async function token(pide){
  if(nat()){const r=await MuninNative.driveToken(!!pide);if(!r||!r.token)throw err(pide?'permiso':'pausa');return r.token}
  if(tok.v&&tok.e>Date.now())return tok.v;if(!pide)throw err('pausa');
  if(!cli)await gisCarga();if(espera)espera.ko(err('permiso'));
  return new Promise((ok,ko)=>{espera={ok,ko};cli.requestAccessToken(C.mail?{prompt:'',login_hint:C.mail}:{prompt:'select_account'})})}
 async function api(url,o,seg){const t=await token(false);let r;try{r=await fetch('https://www.googleapis.com/'+url,{...o,headers:{...(o&&o.headers),Authorization:'Bearer '+t}})}catch(e){throw err('red')}
  if(r.status===401){if(nat())await MuninNative.driveOlvida(t);tok.v='';tok.e=0;pone('rumbo-sync-t',tok);if(!seg)return api(url,o,true);throw err('pausa')}
  if(r.status===403){const x=await r.text();throw err(/insufficient|scope/i.test(x)?'permiso':/storageQuota/i.test(x)?'lleno':'red',x)}
  if(!r.ok)throw err(r.status===404?'nohay':'red','HTTP '+r.status);return r}
 const CAMPOS='id,createdTime,headRevisionId';
 const lista=async()=>((await (await api(`drive/v3/files?spaces=appDataFolder&orderBy=createdTime&pageSize=20&fields=files(${CAMPOS})&q=${encodeURIComponent(`name='${DRIVE_FILE}' and trashed=false`)}`)).json()).files||[]);
 const baja=async id=>(await api(`drive/v3/files/${id}?alt=media`)).text();
 async function sube(id,txt){if(id)return (await api(`upload/drive/v3/files/${id}?uploadType=media&fields=${CAMPOS}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:txt})).json();
  const b='rumbo'+Math.random().toString(36).slice(2),cu=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name:DRIVE_FILE,parents:['appDataFolder']})}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${txt}\r\n--${b}--`;
  return (await api(`upload/drive/v3/files?uploadType=multipart&fields=${CAMPOS}`,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body:cu})).json()}
 const borra=id=>api(`drive/v3/files/${id}`,{method:'DELETE'}).catch(e=>{if(e.code!=='nohay')throw e});
 // --- cambios de este aparato
 const vivos=()=>S.tasks.length+S.habits.length+S.tx.length+(S.nl||[]).length+Object.keys(S.notes||{}).length;
 function sellar(ini){clearTimeout(tSel);tSel=0;if(CF.cerrado)return{};const F=SY.plano(S);
  // Si de golpe no queda nada y nadie lo borró a propósito, es que el aparato perdió los datos: se recuperan de Drive.
  if(ini===undefined&&!vivos()&&Object.keys(M).filter(k=>!M[k].x&&/^(l\/(tasks|habits|tx|nl)|m)\//.test(k)).length>3){M={};ini=1;vacio=true}
  if(SY.sella(M,F,Date.now(),ini)){C.d=1;guardaC();pone('rumbo-sync-m',M)}return F}
 function aplicar(V){const antes=S,pais=[S.pais,S.mon].join();const N=SY.armar(S,V),ids=new Set(N.tasks.map(t=>t.id));
  antes.tasks.forEach(t=>{if(t.gc&&!ids.has(t.id))calBorrado(t)});if(S.gdel)N.gdel=S.gdel;S=N;mig();
  // Lo que se completa solo al abrir los datos no cuenta como un cambio hecho acá.
  const F=SY.plano(S);for(const k in F){const h=SY.h(F[k]);if(!M[k]||M[k].x)M[k]={t:1,h};else M[k].h=h}
  pone('rumbo-sync-m',M);aplica=true;try{save()}finally{aplica=false}
  if(pais!==[S.pais,S.mon].join()&&!enUso()){location.reload();return}bgRender()}
 const poneEst=e=>{if(est===e)return;est=e;if(U.v==='cfg'||e==='pausa'||e==='')bgRender()};
 async function sincro(){if(!C.on||CF.cerrado)return;if(ocupado){otra=true;return}if(!navigator.onLine)return poneEst('red');ocupado=true;
  try{if(!llave)llave=await DB('readonly',s=>s.get('llave'));if(!llave)throw err('clave');
   await token(false);if(U.v==='cfg')poneEst('va');
   for(let vuelta=0;vuelta<4;vuelta++){
    sellar();const L=await lista(),rev=L.map(f=>f.id+':'+f.headRevisionId).join();if(rev&&rev===C.rev&&!C.d)break;
    let R={};if(rev!==C.rev||!L.length||C.d)for(const f of L){const tx=await baja(f.id);let o;try{o=JSON.parse(tx);if(o.sal!==C.sal)throw 0;o=await SY.abre(tx,llave)}catch(e){throw err('clave')}
      for(const k in o.i)if(!R[k]||o.i[k][0]>R[k][0])R[k]=o.i[k]}
    // Desde acá hasta aplicar no hay esperas: lo que se tocó mientras bajaba queda anotado y no se pierde.
    const F=sellar(),J=SY.junta(F,M,R,Date.now());if(J.cambio)aplicar(J.V);else pone('rumbo-sync-m',M);
    if(!L.length||L.length>1||SY.falta(M,R)){
     C.d=0;const D=SY.doc(M,SY.plano(S),R,Date.now()),txt=await SY.cierra({v:1,i:D},llave,C.sal);
     const L2=await lista();if(L2.map(f=>f.id+':'+f.headRevisionId).join()!==rev){C.d=1;continue}
     let z;try{z=await sube(L.length?L[0].id:null,txt)}catch(e){C.d=1;throw e}
     for(const f of L.slice(1))await borra(f.id);C.rev=z.id+':'+z.headRevisionId}
    else{C.rev=rev;C.d=0}
    break}
   C.ult=Date.now();vacio=false;guardaC();poneEst('ok')}
  catch(e){guardaC();poneEst(e.code||'red');if(!e.code)console.error(e)}
  finally{ocupado=false;if(U.v==='cfg')bgRender();if(otra){otra=false;pronto(1500)}}}
 function pronto(ms){if(!C.on)return;clearTimeout(tSync);tSync=setTimeout(sincro,ms||5000)}
 // --- conectar
 async function conectar(){form=null;est='va';render();
  try{await gisCarga();await token(true);const L=await lista();let mail='';try{mail=((await (await api('drive/v3/about?fields=user(emailAddress)')).json()).user||{}).emailAddress||''}catch(e){}
   form={nuevo:!L.length,mail};est=''}catch(e){est=e.code||'red'}render()}
 async function activar(d){const a=String(d.get('a')||''),f=form;f.msg='';
  if(f.nuevo){if(a.length<8){f.msg=tr('La clave debe tener al menos 8 caracteres.');return render()}if(a!==d.get('b')){f.msg=tr('Las claves no coinciden.');return render()}}
  f.va=true;render();
  try{const L=await lista();let sal,k;
   if(L.length&&!f.nuevo){const tx=await baja(L[0].id);sal=JSON.parse(tx).sal;k=await SY.clave(a,sal);try{await SY.abre(tx,k)}catch(e){f.va=false;f.msg=tr('Esa no es la clave. Es la que elegiste al conectar el primer aparato.');return render()}}
   else if(L.length&&!f.pisa){f.va=false;f.nuevo=false;f.msg=tr('Otro aparato ya activó la sincronización. Escribe la clave que elegiste ahí.');return render()}
   else{for(const x of L)await borra(x.id);sal=SY.b64(crypto.getRandomValues(new Uint8Array(16)));k=await SY.clave(a,sal)}
   await DB('readwrite',s=>s.put(k,'llave'));llave=k;const sigue=C.on;C={on:1,mail:f.mail,sal,d:1};if(!sigue){M={};sellar(f.nuevo?Date.now():1)}guardaC();form=null;est='';toast(tr('Sincronización activada.'));render();sincro()}
  catch(e){f.va=false;f.msg=msj(e.code||'red');render()}}
 function apagar(){C={};M={};llave=null;est='';form=null;clearTimeout(tSync);clearTimeout(tSel);tSel=0;['rumbo-sync','rumbo-sync-m','rumbo-sync-t'].forEach(k=>pone(k,null));tok.v='';tok.e=0;DB('readwrite',s=>s.delete('llave')).catch(()=>{})}
 const msj=e=>({red:tr('No se pudo conectar con Google Drive. Se reintenta solo.'),pausa:tr('Google pide que confirmes tu cuenta. Toca «Sincronizar ahora».'),permiso:tr('Falta el permiso de Google Drive. Toca el botón y acéptalo.'),ventana:tr('El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para este sitio.'),lleno:tr('Tu Google Drive no tiene espacio.'),clave:tr('La clave de sincronización cambió. Escríbela de nuevo.')}[e]||tr('No se pudo conectar con Google Drive. Se reintenta solo.'));
 window.driveHtml=()=>{const T=`<h2>${tr('Sincronización')}</h2>`,p=t=>`<div class="empty" style="padding:0 0 10px;text-align:left">${t}</div>`;
  if(form){const f=form;return T+p(f.nuevo?tr('Elige una clave para cifrar tus datos antes de subirlos. Te la va a pedir una vez en cada aparato. Anótala: si la olvidas, nadie puede recuperarla.'):tr('Ya hay datos de Rumbo en tu Drive. Escribe la clave que elegiste en el otro aparato. Lo que tengas cargado aquí se suma.'))
    +`<form class="add" data-syf><label class="fl" style="flex:1 1 100%">${tr('Clave de sincronización')}<input type="password" name="a" required autocomplete="${f.nuevo?'new-password':'current-password'}"></label>${f.nuevo?`<label class="fl" style="flex:1 1 100%">${tr('Repite la clave')}<input type="password" name="b" required autocomplete="new-password"></label>`:''}<button class="main"${f.va?' disabled':''}>${f.va?tr('Conectando…'):tr('Activar')}</button><button type="button" class="chip" data-sy="no">${tr('Cancelar')}</button>${f.nuevo?'':`<button type="button" class="chip" data-sy="olvide">${f.ol?tr('Se borra la copia de Drive y se sube lo de este aparato. Toca de nuevo.'):tr('Olvidé la clave')}</button>`}</form>${f.msg?`<div class="empty neg" role="alert">${f.msg}</div>`:''}`}
  if(!C.on)return T+p(tr('Usa Rumbo en el celular y en la compu con los mismos datos. Se guardan cifrados en una carpeta privada de tu propio Google Drive: Rumbo no puede ver tus otros archivos y nadie puede leer los tuyos sin tu clave.'))+`<div class="dots"><button class="main" data-sy="con"${est==='va'?' disabled':''}>${est==='va'?tr('Conectando…'):tr('Conectar con Google Drive')}</button></div>${est&&est!=='va'?`<div class="empty neg" role="alert">${msj(est)}</div>`:''}`;
  const mal=est&&est!=='ok'&&est!=='va';
  return T+`<div class="panel" style="padding:12px 14px"><b>${est==='va'?tr('Sincronizando…'):mal?tr('En pausa'):tr('Activada')}</b>${C.mail?`<div><small>${esc(C.mail)}</small></div>`:''}${C.ult?`<div><small>${tr('Última vez:')} ${new Date(C.ult).toLocaleString(DL,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small></div>`:''}</div>${mal?`<div class="empty neg" role="alert">${msj(est)}</div>`:''}
   <div class="dots" style="gap:8px">${est==='clave'?`<button class="main" data-sy="con">${tr('Escribir la clave')}</button>`:`<button class="main" data-sy="ya">${tr('Sincronizar ahora')}</button>`}<button class="chip" data-sy="off">${U.cf==='syoff'?tr('Tus datos quedan en este aparato. Toca de nuevo.'):tr('Desconectar')}</button><button class="chip" data-sy="del">${U.cf==='sydel'?tr('Los demás aparatos dejan de sincronizar. Toca de nuevo.'):tr('Borrar la copia de Drive')}</button></div>`+p(`<br>${tr('Se sincroniza al abrir Rumbo y después de cada cambio. Las fotos de comprobantes, el PIN y la apariencia quedan en cada aparato.')}`)};
 // Botón a la vista cuando hace falta un toque para seguir (en la web, el permiso de Google dura una hora).
 window.syBtn=()=>C.on&&['pausa','permiso','ventana'].includes(est)?`<button class="gear" data-sy="ya" style="width:auto;padding:0 12px;font:inherit;font-weight:600">⟳ ${tr('Sincronizar')}</button>`:'';
 window.syPronto=()=>{if(!C.on||aplica)return;clearTimeout(tSel);tSel=setTimeout(()=>sellar(),700);pronto()};
 window.syRestaura=()=>{if(C.on){M={};sellar(Date.now())}};   // una copia restaurada gana, y no borra lo que no trae
 window.syApaga=apagar;
 document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-sy]');if(!b)return;const a=b.dataset.sy;
  if(a==='con')return conectar();
  if(a==='no'){form=null;est='';return render()}
  if(a==='olvide'){if(!form.ol){form.ol=true;return render()}form={...form,nuevo:true,pisa:true,ol:false,msg:''};return render()}
  if(a==='ya'){try{await token(true);est='';render();return sincro()}catch(x){est=x.code||'red';return render()}}
  if(a==='off'||a==='del'){const q='sy'+a;if(U.cf!==q){U.cf=q;return render()}U.cf=null;
   if(a==='del'){try{await token(true);for(const f of await lista())await borra(f.id)}catch(x){est=x.code||'red';return render()}}
   apagar();toast(a==='del'?tr('Se borró la copia de Drive.'):tr('Sincronización desconectada.'));render()}});
 document.addEventListener('submit',e=>{if(e.target.dataset.syf===undefined)return;e.preventDefault();e.stopImmediatePropagation();if(!form.va)activar(new FormData(e.target))},true);
 document.addEventListener('visibilitychange',()=>{if(!C.on)return;if(!document.hidden)pronto(400);else{if(tSel)sellar();if(C.d)sincro()}});
 window.addEventListener('online',()=>pronto(1000));
 setInterval(()=>{if(C.on&&!document.hidden)sincro()},60000);
 if(C.on){gisCarga().catch(()=>{});pronto(900)}
 render();
})();
