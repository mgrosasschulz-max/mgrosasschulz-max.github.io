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
      await sh.share({ title: name, files: [w.uri], dialogTitle: 'Guardar ' + name });
    },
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
      await b.verifyIdentity({ title: 'Rumbo', subtitle: why || 'Desbloquear', negativeButtonText: 'Usar PIN' });
    }
  };
})();
