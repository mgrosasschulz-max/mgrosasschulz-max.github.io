// Puente entre Rumbo y Android. Solo se carga dentro del APK.
(function () {
  var P = function () { return (window.Capacitor && window.Capacitor.Plugins) || {}; };
  function b64(blob) {
    return new Promise(function (ok, ko) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1] || ''); };
      r.onerror = ko;
      r.readAsDataURL(blob);
    });
  }
  // Textos en el idioma elegido: tr y RUMBO_VOZ los define index.html, que carga después que este archivo.
  function tx(t) { return window.tr ? window.tr.apply(null, arguments) : t; }
  var tPersist = 0;
  function hoy() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  async function copiaDelDia(json) {
    if (localStorage.getItem('rumbo-pin')) return; // con PIN no se deja una copia que cualquiera pueda leer
    // Una copia por día en Documentos/Rumbo: sobrevive aunque se desinstale la app.
    var fs = P().Filesystem; if (!fs) return;
    var d = hoy();
    try { if (localStorage.getItem('munin-copia-dia') === d) return; } catch (e) {}
    await fs.writeFile({ path: 'Rumbo/rumbo-respaldo-' + d + '.json', data: json, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    try { localStorage.setItem('munin-copia-dia', d); } catch (e) {}
  }
  var tNotif = 0, canalListo = false;
  function idDe(k) { var h = 0; for (var i = 0; i < k.length; i++) { h = (h * 31 + k.charCodeAt(i)) | 0; } return (Math.abs(h) % 2000000000) + 1; }
  async function canal() {
    if (canalListo) return; var ln = P().LocalNotifications;
    try { await ln.createChannel({ id: 'agenda2', name: tx('Agenda'), description: tx('Avisos de tareas y eventos'), importance: 4, visibility: 0, vibration: true }); } catch (e) {}
    try { await ln.createChannel({ id: 'habitos2', name: tx('Hábitos'), description: tx('Avisos de tus hábitos'), importance: 4, visibility: 0, vibration: true }); } catch (e) {}
    for (var v of ['agenda', 'habitos']) { try { await ln.deleteChannel({ id: v }); } catch (e) {} }
    canalListo = true;
  }
  async function permisoAvisos(pedir) {
    var ln = P().LocalNotifications; if (!ln) return false;
    var p = await ln.checkPermissions();
    if (p.display === 'granted') return true;
    if (!pedir || p.display === 'denied') return false;
    p = await ln.requestPermissions();
    return p.display === 'granted';
  }
  // «Alarmas y recordatorios»: si falta, hay que programar sin hora exacta; si no, el plugin abre ese ajuste de Android en cada aviso.
  async function hayExacto() { try { return (await P().LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch (e) { return false; } }
  // Una escucha puede tener varios tramos: Android corta en cada pausa, así que se sigue escuchando
  // hasta que no se habla por 2,5 segundos o se toca para terminar.
  var voz = null, vozOido = false, vozN = 0;
  function vozErr(c) { var e = new Error('voz ' + c); e.code = c; return e; }
  function vozTexto() { return [voz.acum, voz.parcial].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(); }
  function vozFin(err) {
    var s = voz, t = vozTexto(); clearTimeout(s.t); voz = null;
    P().RumboVoz.cancelar().catch(function () {});
    if (err) s.ko(err); else if (t) s.ok(t); else s.ko(vozErr('nada'));
  }
  function vozEscuchar() {
    var s = voz; s.id = ++vozN;
    clearTimeout(s.t); // por si el servicio de voz no contesta
    s.t = setTimeout(function () { if (voz === s) vozFin(vozTexto() ? null : vozErr('otro')); }, s.acum ? 4000 : 10000);
    P().RumboVoz.escuchar({ id: s.id, idioma: s.idioma }).catch(function () { if (voz === s) vozFin(vozTexto() ? null : vozErr('otro')); });
  }
  function vozEvento(e) {
    var s = voz; if (!s || e.id !== s.id) return;
    if (e.tipo === 'listo') { if (s.parado) return; clearTimeout(s.t); if (s.acum) { s.t = setTimeout(function () { if (voz === s) vozFin(); }, 2500); } return; }
    if (!s.parado) clearTimeout(s.t);
    if (e.tipo === 'parcial') { s.parcial = e.texto; if (s.onPart) s.onPart(vozTexto()); return; }
    if (e.tipo === 'final') {
      if (e.texto) s.parcial = e.texto; // si el final llega vacío, vale lo último que se entendió
      var nuevo = !!s.parcial; s.acum = vozTexto(); s.parcial = '';
      if (nuevo && s.onPart) s.onPart(s.acum);
      if (s.parado || !nuevo) return vozFin();
      return vozEscuchar();
    }
    if (e.tipo !== 'error') return;
    if (vozTexto() || s.parado) return vozFin();
    var c = e.codigo;
    if ((c === 5 || c === 8 || c === 11) && !s.reint) { s.reint++; s.t = setTimeout(function () { if (voz === s) vozEscuchar(); }, 400); return; }
    if ((c === 12 || c === 13) && s.idioma) { s.idioma = ''; return vozEscuchar(); }
    vozFin(vozErr({ 1: 'red', 2: 'red', 4: 'red', 3: 'audio', 6: 'nada', 7: 'nada', 8: 'ocupado', 10: 'ocupado', 9: 'google', 99: 'cancel' }[c] || 'otro'));
  }
  // ML Kit devuelve el texto por bloques: en un ticket, «TOTAL» y su importe pueden venir separados.
  // Acá se rearma cada renglón con la posición de las líneas, corrigiendo si la foto salió torcida.
  function renglones(r) {
    var L = [];
    ((r && r.blocks) || []).forEach(function (b) { (b.lines || []).forEach(function (l) {
      var x = l.boundingBox; if (!x || !l.text) return;
      var c = l.cornerPoints, a = c && c.length > 1 ? Math.atan2(c[1].y - c[0].y, c[1].x - c[0].x) : 0;
      var alto = c && c.length > 3 ? Math.hypot(c[3].x - c[0].x, c[3].y - c[0].y) : x.bottom - x.top;
      L.push({ t: l.text, x: (x.left + x.right) / 2, y: (x.top + x.bottom) / 2, h: alto, w: x.right - x.left, a: a });
    }); });
    if (!L.length) return (r && r.text) || '';
    var anchas = L.slice().sort(function (p, q) { return q.w - p.w; }).slice(0, Math.max(1, Math.ceil(L.length / 2)));
    var ang = anchas.map(function (l) { return l.a; }).sort(function (p, q) { return p - q; })[Math.floor(anchas.length / 2)];
    L.forEach(function (l) { l.yy = l.y * Math.cos(ang) - l.x * Math.sin(ang); l.xx = l.x * Math.cos(ang) + l.y * Math.sin(ang); });
    L.sort(function (p, q) { return p.yy - q.yy; });
    var F = [];
    L.forEach(function (l) {
      var f = F[F.length - 1];
      if (f && Math.abs(l.yy - f.y) < Math.min(l.h, f.h) * 0.55) { f.l.push(l); f.y = f.l.reduce(function (s, z) { return s + z.yy; }, 0) / f.l.length; f.h = Math.min(f.h, l.h); }
      else F.push({ y: l.yy, h: l.h, l: [l] });
    });
    return F.map(function (f) { return f.l.sort(function (p, q) { return p.xx - q.xx; }).map(function (z) { return z.t; }).join('  '); }).join('\n');
  }
  window.MuninNative = {
    // Copia de los datos en el almacenamiento interno de la app (además del navegador interno).
    persist: function (S) {
      clearTimeout(tPersist);
      tPersist = setTimeout(async function () {
        var fs = P().Filesystem; if (!fs) return;
        var json = JSON.stringify(S);
        try { await fs.writeFile({ path: 'munin-datos.json', data: json, directory: 'DATA', encoding: 'utf8' }); } catch (e) {}
        var vacio = !(S.tasks.length || S.habits.length || S.tx.length || S.acc.some(function (a) { return (a.id !== 'efe' && a.id !== 'ban') || a.ini; }));
        if (!vacio) { try { await copiaDelDia(json); } catch (e) {} }
      }, 800);
    },
    persistYa: async function (json) { await P().Filesystem.writeFile({ path: 'munin-datos.json', data: json, directory: 'DATA', encoding: 'utf8' }); },
    // Protección máxima: borra lo que esté sin cifrar dentro de la app, y guarda o lista las copias de Documentos/Rumbo.
    borraClara: async function () { clearTimeout(tPersist); try { await P().Filesystem.deleteFile({ path: 'munin-datos.json', directory: 'DATA' }); } catch (e) {} },
    copiaTexto: async function (d, t) { await P().Filesystem.writeFile({ path: 'Rumbo/rumbo-respaldo-' + d + '.json', data: t, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true }); },
    copiasClaras: async function () {
      var fs = P().Filesystem, out = []; if (!fs) return out;
      for (var dir of ['Rumbo', 'Munin']) { try {
        var l = await fs.readdir({ path: dir, directory: 'DOCUMENTS' });
        for (var f of l.files || []) { var n = typeof f === 'string' ? f : f.name; if (!/^(rumbo|munin)-respaldo-[\d-]+\.json$/.test(n)) continue;
          try { var x = await fs.readFile({ path: dir + '/' + n, directory: 'DOCUMENTS', encoding: 'utf8' }); if (!/^\{"rumbo":2,/.test(String(x.data))) out.push(dir + '/' + n); } catch (e) {} }
      } catch (e) {} }
      return out;
    },
    borraCopiasClaras: async function () {
      var n = 0; for (var p of await this.copiasClaras()) { try { await P().Filesystem.deleteFile({ path: p, directory: 'DOCUMENTS' }); n++; } catch (e) {} } return n;
    },
    // Devuelve la última copia guardada: primero la interna, si no la más nueva de Documentos/Rumbo (o Munin).
    restore: async function () {
      var fs = P().Filesystem; if (!fs) return null;
      try { var r = await fs.readFile({ path: 'munin-datos.json', directory: 'DATA', encoding: 'utf8' }); if (r && r.data) return String(r.data); } catch (e) {}
      var dirs = ['Rumbo', 'Munin']; // Munin: nombre anterior de la app
      for (var k = 0; k < dirs.length; k++) {
        try {
          var l = await fs.readdir({ path: dirs[k], directory: 'DOCUMENTS' });
          var names = (l.files || []).map(function (f) { return typeof f === 'string' ? f : f.name; }).filter(function (n) { return /^(rumbo|munin)-respaldo-.*\.json$/.test(n); }).sort(function (a, b) { return a.slice(-15) < b.slice(-15) ? -1 : 1; });
          for (var i = names.length - 1; i >= 0; i--) {
            try { var x = await fs.readFile({ path: dirs[k] + '/' + names[i], directory: 'DOCUMENTS', encoding: 'utf8' }); if (x && x.data) return String(x.data); } catch (e) {}
          }
        } catch (e) {}
      }
      return null;
    },
    // Guarda el archivo (CSV, .ics) y abre el menú Compartir de Android
    // para mandarlo a Drive, WhatsApp, mail o Archivos.
    saveFile: async function (name, blob) {
      var fs = P().Filesystem, sh = P().Share;
      if (!fs || !sh) throw new Error('sin plugins');
      var w = await fs.writeFile({ path: name, data: await b64(blob), directory: 'CACHE' });
      await sh.share({ title: name, files: [w.uri], dialogTitle: tx('Guardar {0}', name) });
    },
    // Dictado por voz con el reconocedor de Android, dentro de la app (RumboVozPlugin).
    canListen: function () { return !!P().RumboVoz; },
    canOcr: function () { return !!(P().TextRecognition && P().Filesystem); },
    // onPart recibe lo que se va entendiendo. Devuelve todo lo dicho; si falla, el error trae un code.
    listen: async function (onPart) {
      var v = P().RumboVoz;
      if (!v) throw vozErr('nodisp');
      var e = await v.estado();
      if (!e.disponible) throw vozErr('nodisp');
      if (!e.permiso) { e = await v.pedir(); if (!e.permiso) throw vozErr('permiso'); }
      if (!vozOido) { vozOido = true; v.addListener('voz', vozEvento); }
      if (voz) vozFin(vozErr('cancel'));
      return new Promise(function (ok, ko) {
        voz = { ok: ok, ko: ko, onPart: onPart, acum: '', parcial: '', idioma: window.RUMBO_VOZ || 'es-AR', reint: 0, parado: false, t: 0, id: 0 };
        vozEscuchar();
      });
    },
    // Terminar: se queda con lo dicho hasta ahora.
    stopListen: function () {
      var s = voz; if (!s) return;
      s.parado = true; clearTimeout(s.t);
      P().RumboVoz.parar().catch(function () {});
      s.t = setTimeout(function () { if (voz === s) vozFin(); }, 2000);
    },
    // Cortar y descartar (al cerrar el asistente).
    cancelListen: function () { if (voz) vozFin(vozErr('cancel')); },
    // Lee el texto de una foto o captura con ML Kit (Capawesome), sin internet. Recibe base64 sin encabezado.
    // Devuelve el texto tal como viene y también armado por renglones.
    ocr: async function (b64) {
      var t = P().TextRecognition, fs = P().Filesystem;
      if (!t || !fs) throw new Error('sin lector');
      var w = await fs.writeFile({ path: 'comprobante-ocr.jpg', data: b64, directory: 'CACHE' });
      try {
        var r = await t.processImage({ path: w.uri });
        return { texto: (r && r.text) || '', filas: renglones(r) };
      } finally { fs.deleteFile({ path: 'comprobante-ocr.jpg', directory: 'CACHE' }).catch(function () {}); }
    },
    // Pasa a JPEG una foto que el navegador interno no puede abrir (HEIC).
    jpeg: async function (blob) {
      var p = P().RumboImagen; if (!p) throw new Error('sin conversor');
      var r = await p.jpeg({ data: await b64(blob) }), s = atob(r.data), u = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return new Blob([u], { type: 'image/jpeg' });
    },
    limpiarFotos: function () { var p = P().RumboImagen; if (p) p.limpiar().catch(function () {}); },
    // Widget de inicio y avisos programados del calendario.
    sync: function (widget, notifs) {
      var w = P().RumboWidget, ln = P().LocalNotifications;
      if (w) w.update({ data: JSON.stringify(widget) }).catch(function () {});
      if (!ln) return;
      clearTimeout(tNotif);
      tNotif = setTimeout(async function () {
        try {
          var ok = await permisoAvisos(notifs.length > 0);
          var pend = await ln.getPending();
          if (pend && pend.notifications && pend.notifications.length)
            await ln.cancel({ notifications: pend.notifications.map(function (x) { return { id: x.id }; }) });
          if (!ok || !notifs.length) return;
          await canal(); var ex = await hayExacto();
          await ln.schedule({ notifications: notifs.map(function (x) {
            return { id: idDe(x.key), title: x.title, body: x.body, channelId: (x.ch || 'agenda') + '2', smallIcon: 'ic_stat_rumbo', isExactNotification: ex, schedule: { at: new Date(x.at), allowWhileIdle: true } };
          }) });
        } catch (e) {}
      }, 300);
    },
    // ¿Puede avisar a la hora exacta? Con pedir=true abre ese ajuste de Android, solo cuando la persona lo toca.
    exacto: async function (pedir) {
      var ln = P().LocalNotifications; if (!ln) return true;
      if (pedir) await ln.changeExactNotificationSetting();
      return await hayExacto();
    },
    testNotif: async function () {
      var ln = P().LocalNotifications; if (!ln) return false;
      if (!(await permisoAvisos(true))) return false;
      await canal();
      await ln.schedule({ notifications: [{ id: 2147000000, title: 'Rumbo', body: tx('Así te van a llegar los avisos de tus tareas y eventos.'), channelId: 'agenda2', smallIcon: 'ic_stat_rumbo', isExactNotification: await hayExacto(), schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
      return true;
    },
    // Movimientos del banco leídos de las notificaciones del teléfono.
    canBanco: function () { return !!P().RumboBanco; },
    bancoPend: async function () { var b = P().RumboBanco; if (!b) return { on: false, items: [] }; return await b.pending(); },
    bancoAbrir: function () { var b = P().RumboBanco; if (b) return b.openSettings(); },
    bancoClear: function (ids) { var b = P().RumboBanco; if (b && ids.length) return b.clear({ ids: ids }); },
    // Calendarios del teléfono: lectura y, si se elige un calendario de destino, también escritura.
    canCal: function () { return !!P().RumboCalendario; },
    calStatus: async function () { var c = P().RumboCalendario; if (!c) return { on: false }; return await c.status(); },
    calPedir: async function (w) { var c = P().RumboCalendario; if (!c) return { on: false }; return await c.request({ w: !!w }); },
    calLista: async function () { var c = P().RumboCalendario; if (!c) return []; return (await c.calendars()).items || []; },
    calEventos: async function (from, to) { var c = P().RumboCalendario; if (!c) return []; return (await c.events({ from: from, to: to })).items || []; },
    calGet: async function (refs) { return (await P().RumboCalendario.get({ refs: refs })).items || []; },
    calPut: async function (id, cal, ev) { return (await P().RumboCalendario.put({ id: id || 0, cal: cal || 0, ev: ev })).item || null; },
    calDel: async function (id, sy) { return !!(await P().RumboCalendario.del({ id: id || 0, sy: sy || '' })).ok; },
    // Permiso de Google Drive (solo la carpeta privada de Rumbo). Sin pedir=true nunca muestra una pantalla.
    driveToken: async function (pedir) { var d = P().RumboDrive; if (!d) return null; return await d.token({ pedir: !!pedir }); },
    driveOlvida: async function (t) { var d = P().RumboDrive; if (d) try { await d.olvidar({ token: t }); } catch (e) {} },
    // ¿El celular tiene huella (u otra biometría) configurada?
    bioAvail: async function () {
      var b = P().NativeBiometric;
      if (!b) return false;
      var r = await b.isAvailable({ useFallback: false });
      return !!(r && r.isAvailable);
    },
    // Muestra el lector de huella de Android. Se resuelve si la huella es válida y falla si no.
    bioVerify: async function (why) {
      var b = P().NativeBiometric;
      if (!b) throw new Error('sin biometría');
      await b.verifyIdentity({ title: 'Rumbo', subtitle: why || tx('Desbloquear'), negativeButtonText: tx('Usar PIN') });
    }
  };
})();
