// Puente entre Munin y Android. Solo se carga dentro del APK.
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
  window.MuninNative = {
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
      await b.verifyIdentity({ title: 'Munin', subtitle: why || 'Desbloquear', negativeButtonText: 'Usar PIN' });
    }
  };
})();
