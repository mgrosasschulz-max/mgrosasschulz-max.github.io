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
    try { await ln.createChannel({ id: 'agenda', name: tx('Agenda'), description: tx('Avisos de tareas y eventos'), importance: 4, visibility: 1, vibration: true }); } catch (e) {}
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
    // Dictado por voz con el reconocedor de Android (el de la WebView no funciona dentro del APK).
    canListen: function () { return !!P().SpeechRecognition; },
    canOcr: function () { return !!(P().TextRecognition && P().Filesystem); },
    listen: async function () {
      var sr = P().SpeechRecognition;
      if (!sr) throw new Error('sin reconocimiento');
      var av = await sr.available();
      if (!av || !av.available) throw new Error('no disponible');
      var p = await sr.checkPermissions();
      if (!p || p.speechRecognition !== 'granted') { p = await sr.requestPermissions(); }
      if (!p || p.speechRecognition !== 'granted') throw new Error('sin permiso');
      var r = await sr.start({ language: window.RUMBO_VOZ || 'es-AR', maxResults: 1, popup: true, partialResults: false, prompt: tx('Te escucho') });
      return (r && r.matches && r.matches[0]) || '';
    },
    stopListen: function () { var sr = P().SpeechRecognition; if (sr) sr.stop().catch(function () {}); },
    // Lee el texto de una foto o captura con ML Kit (Capawesome), sin internet. Recibe base64 sin encabezado.
    ocr: async function (b64) {
      var t = P().TextRecognition, fs = P().Filesystem;
      if (!t || !fs) throw new Error('sin lector');
      var w = await fs.writeFile({ path: 'comprobante-ocr.jpg', data: b64, directory: 'CACHE' });
      try {
        var r = await t.processImage({ path: w.uri });
        return (r && r.text) || '';
      } finally { fs.deleteFile({ path: 'comprobante-ocr.jpg', directory: 'CACHE' }).catch(function () {}); }
    },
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
          await canal();
          await ln.schedule({ notifications: notifs.map(function (x) {
            return { id: idDe(x.key), title: x.title, body: x.body, channelId: 'agenda', smallIcon: 'ic_stat_rumbo', schedule: { at: new Date(x.at), allowWhileIdle: true } };
          }) });
        } catch (e) {}
      }, 300);
    },
    testNotif: async function () {
      var ln = P().LocalNotifications; if (!ln) return false;
      if (!(await permisoAvisos(true))) return false;
      await canal();
      await ln.schedule({ notifications: [{ id: 2147000000, title: 'Rumbo', body: tx('Así te van a llegar los avisos de tus tareas y eventos.'), channelId: 'agenda', smallIcon: 'ic_stat_rumbo', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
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
