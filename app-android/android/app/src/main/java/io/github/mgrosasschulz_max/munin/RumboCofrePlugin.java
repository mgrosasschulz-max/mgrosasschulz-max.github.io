package io.github.mgrosasschulz_max.munin;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.WindowManager;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/**
 * Protección máxima: guarda los datos de Rumbo cifrados con AES-256-GCM.
 * La llave de los datos (K) se crea al azar y nunca se guarda sola, sino envuelta de tres maneras:
 *  - PIN: lo que sale de estirar el PIN (PBKDF2, en seguro.js) pasa por una llave HMAC que vive en el chip de seguridad.
 *    Por eso probar PIN con una copia de los archivos no sirve: hace falta este teléfono.
 *  - Huella: una llave del chip que Android solo deja usar después de verificarla, y que se anula si se agrega otra huella.
 *  - Clave de recuperación: va en el mismo archivo de datos y permite abrirlo en cualquier aparato.
 * Mientras Rumbo está abierta, K queda solo en memoria.
 */
@CapacitorPlugin(name = "RumboCofre")
public class RumboCofrePlugin extends Plugin {

    private static final String PREFS = "rumbo_cofre", K_PIN = "rumbo_cofre_pin", K_BIO = "rumbo_cofre_bio";
    private static final long[] ESPERA = { 30, 60, 300, 900, 3600 };
    private static byte[] K = null;
    private static JSONObject cab = null; // sal, it, kiv y kw del archivo
    private static long visto = 0, limite = 300000;

    private SharedPreferences sp() { return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    private File base() { File d = new File(getContext().getFilesDir(), "cofre"); d.mkdirs(); return new File(d, "datos.json"); }
    private boolean hay() { File b = base(); return b.exists() || new File(b.getPath() + ".bak").exists(); }
    private static String b64(byte[] b) { return Base64.encodeToString(b, Base64.NO_WRAP); }
    private static byte[] de64(String s) { return Base64.decode(s, Base64.NO_WRAP); }
    private static byte[] azar(int n) { byte[] b = new byte[n]; new SecureRandom().nextBytes(b); return b; }

    private static byte[][] cifra(byte[] k, byte[] d) throws Exception {
        byte[] iv = azar(12);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(k, "AES"), new GCMParameterSpec(128, iv));
        return new byte[][] { iv, c.doFinal(d) };
    }

    private static byte[] descifra(byte[] k, byte[] iv, byte[] d) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(k, "AES"), new GCMParameterSpec(128, iv));
        return c.doFinal(d);
    }

    private static KeyStore llavero() throws Exception { KeyStore s = KeyStore.getInstance("AndroidKeyStore"); s.load(null); return s; }

    private static byte[] hmac(byte[] k, byte[] d) throws Exception { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(k, "HmacSHA256")); return m.doFinal(d); }

    /** Mezcla el PIN estirado con la llave del chip. */
    private static byte[] conChip(byte[] kek, boolean crear) throws Exception {
        KeyStore s = llavero();
        if (!s.containsAlias(K_PIN)) {
            if (!crear) return null;
            KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(K_PIN, KeyProperties.PURPOSE_SIGN).setDigests(KeyProperties.DIGEST_SHA256).setKeySize(256);
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256, "AndroidKeyStore");
            boolean ok = false;
            if (Build.VERSION.SDK_INT >= 28) {
                try { g.init(b.setIsStrongBoxBacked(true).build()); g.generateKey(); ok = true; } catch (Exception e) { b.setIsStrongBoxBacked(false); }
            }
            if (!ok) { g.init(b.build()); g.generateKey(); }
        }
        Mac m = Mac.getInstance("HmacSHA256");
        m.init((SecretKey) llavero().getKey(K_PIN, null));
        return m.doFinal(kek);
    }

    private void envuelvePin(byte[] kek, String sal) throws Exception {
        byte[][] w = cifra(conChip(kek, true), K);
        if (!Arrays.equals(descifra(conChip(kek, false), w[0], w[1]), K)) throw new Exception("pin");
        if (!sp().edit().putString("pin_sal", sal).putString("pin_iv", b64(w[0])).putString("pin_ct", b64(w[1])).putInt("fallos", 0).putLong("hasta", 0).commit()) throw new Exception("disco");
    }

    private static JSONObject envuelveClave(byte[] kek, String sal, int it) throws Exception {
        byte[][] w = cifra(kek, K);
        return new JSONObject().put("sal", sal).put("it", it).put("kiv", b64(w[0])).put("kw", b64(w[1]));
    }

    private String arma(String json) throws Exception {
        byte[][] x = cifra(K, json.getBytes(StandardCharsets.UTF_8));
        // «rumbo» va primero: así se reconoce una copia cifrada sin abrirla.
        return "{\"rumbo\":2,\"sal\":\"" + cab.getString("sal") + "\",\"it\":" + cab.getInt("it") + ",\"kiv\":\"" + cab.getString("kiv") + "\",\"kw\":\"" + cab.getString("kw") + "\",\"iv\":\"" + b64(x[0]) + "\",\"dat\":\"" + b64(x[1]) + "\"}";
    }

    private void escribe(String t) throws Exception {
        AtomicFile a = new AtomicFile(base());
        FileOutputStream o = a.startWrite();
        try { o.write(t.getBytes(StandardCharsets.UTF_8)); a.finishWrite(o); } catch (Exception e) { a.failWrite(o); throw e; }
    }

    private String lee() throws Exception { return new String(new AtomicFile(base()).readFully(), StandardCharsets.UTF_8); }

    private static String abreDatos(JSONObject o) throws Exception { return new String(descifra(K, de64(o.getString("iv")), de64(o.getString("dat"))), StandardCharsets.UTF_8); }

    private JSObject dentro() throws Exception {
        JSONObject o = new JSONObject(lee());
        String json = abreDatos(o);
        cab = new JSONObject().put("sal", o.getString("sal")).put("it", o.getInt("it")).put("kiv", o.getString("kiv")).put("kw", o.getString("kw"));
        visto = SystemClock.elapsedRealtime();
        JSObject r = new JSObject();
        r.put("ok", true); r.put("json", json); r.put("bio", sp().contains("bio_ct")); r.put("fotos", b64(hmac(K, "fotos".getBytes(StandardCharsets.UTF_8))));
        return r;
    }

    private static void olvidaK() { if (K != null) Arrays.fill(K, (byte) 0); K = null; cab = null; }
    private boolean abierto() { if (K != null && SystemClock.elapsedRealtime() - visto > limite) olvidaK(); return K != null; }
    private long espera() { long q = sp().getLong("hasta", 0) - System.currentTimeMillis(); return Math.max(0, Math.min(q, 3600000)); }

    @PluginMethod
    public void estado(PluginCall call) {
        try {
            JSObject r = new JSObject();
            boolean h = hay();
            r.put("hay", h); r.put("abierto", h && abierto());
            r.put("pin", sp().contains("pin_ct") && llavero().containsAlias(K_PIN)); r.put("pinSal", sp().getString("pin_sal", ""));
            r.put("bio", sp().contains("bio_ct") && llavero().containsAlias(K_BIO)); r.put("espera", espera()); r.put("listo", sp().getBoolean("listo", false));
            if (h) { JSONObject o = new JSONObject(lee()); r.put("sal", o.getString("sal")); r.put("it", o.getInt("it")); }
            call.resolve(r);
        } catch (Exception e) { call.reject("estado", e); }
    }

    /** Escribe todo cifrado, lo vuelve a leer desde cero con el PIN y con la clave, y solo entonces responde que está. */
    @PluginMethod
    public void crear(PluginCall call) {
        try {
            String json = call.getString("json");
            byte[] kc = de64(call.getString("kekClave"));
            K = azar(32);
            cab = envuelveClave(kc, call.getString("salClave"), call.getInt("it"));
            envuelvePin(de64(call.getString("kek")), call.getString("sal"));
            sp().edit().remove("bio_iv").remove("bio_ct").commit();
            escribe(arma(json));
            byte[] k1 = descifra(conChip(de64(call.getString("kek")), false), de64(sp().getString("pin_iv", "")), de64(sp().getString("pin_ct", "")));
            JSONObject o = new JSONObject(lee());
            byte[] k2 = descifra(kc, de64(o.getString("kiv")), de64(o.getString("kw")));
            if (!Arrays.equals(k1, K) || !Arrays.equals(k2, K) || !abreDatos(o).equals(json)) throw new Exception("verificación");
            call.resolve(dentro());
        } catch (Exception e) { borraTodo(); call.reject("crear", e); }
    }

    /** Se cuenta antes de probar y queda en disco en el acto: cerrar la app de golpe no lo evita. */
    private void anotaIntento() throws Exception {
        int n = sp().getInt("fallos", 0) + 1;
        long h = n >= 5 ? System.currentTimeMillis() + ESPERA[Math.min(n - 5, 4)] * 1000 : 0;
        if (!sp().edit().putInt("fallos", n).putLong("hasta", h).commit()) throw new Exception("disco");
    }

    /* Los mismos límites para el PIN común, el que protege solo Finanzas. */
    @PluginMethod
    public void intento(PluginCall call) {
        try { JSObject r = new JSObject(); long q = espera(); if (q > 0) r.put("espera", q); else anotaIntento(); call.resolve(r); } catch (Exception e) { call.reject("intento", e); }
    }

    @PluginMethod
    public void intentoOk(PluginCall call) { sp().edit().putInt("fallos", 0).putLong("hasta", 0).commit(); call.resolve(); }

    /** La activación terminó: desde acá valen los datos cifrados aunque haya quedado algo viejo sin cifrar. */
    @PluginMethod
    public void listo(PluginCall call) { sp().edit().putBoolean("listo", true).commit(); call.resolve(); }

    private JSObject prueba(PluginCall call, boolean abrir) throws Exception {
        JSObject r = new JSObject();
        r.put("ok", false);
        long q = espera();
        if (q > 0) { r.put("espera", q); return r; }
        anotaIntento();
        byte[] m = conChip(de64(call.getString("kek")), false);
        if (m == null) { r.put("llave", true); return r; }
        byte[] k;
        try { k = descifra(m, de64(sp().getString("pin_iv", "")), de64(sp().getString("pin_ct", ""))); } catch (javax.crypto.AEADBadTagException e) { return r; }
        sp().edit().putInt("fallos", 0).putLong("hasta", 0).commit();
        if (!abrir) { r.put("ok", true); return r; }
        K = k;
        return dentro();
    }

    @PluginMethod
    public void abrir(PluginCall call) { try { call.resolve(prueba(call, true)); } catch (Exception e) { call.reject("abrir", e); } }

    @PluginMethod
    public void verificar(PluginCall call) { try { call.resolve(prueba(call, false)); } catch (Exception e) { call.reject("verificar", e); } }

    @PluginMethod
    public void abrirClave(PluginCall call) {
        try {
            JSONObject o = new JSONObject(lee());
            byte[] k;
            try { k = descifra(de64(call.getString("kek")), de64(o.getString("kiv")), de64(o.getString("kw"))); }
            catch (javax.crypto.AEADBadTagException e) { JSObject r = new JSObject(); r.put("ok", false); call.resolve(r); return; }
            K = k;
            call.resolve(dentro());
        } catch (Exception e) { call.reject("clave", e); }
    }

    @PluginMethod
    public void leer(PluginCall call) { try { if (!abierto()) { call.reject("cerrado"); return; } call.resolve(dentro()); } catch (Exception e) { call.reject("leer", e); } }

    @PluginMethod
    public void guardar(PluginCall call) {
        try {
            String j = call.getString("json");
            if (K == null || j == null || j.length() < 2) { call.reject("cerrado"); return; }
            escribe(arma(j));
            visto = SystemClock.elapsedRealtime();
            call.resolve();
        } catch (Exception e) { call.reject("guardar", e); }
    }

    @PluginMethod
    public void tocar(PluginCall call) { limite = Math.max(60000, call.getInt("ms", 300000)); visto = SystemClock.elapsedRealtime(); call.resolve(); }

    @PluginMethod
    public void cerrar(PluginCall call) { olvidaK(); call.resolve(); }

    @PluginMethod
    public void copia(PluginCall call) { try { if (K == null) { call.reject("cerrado"); return; } JSObject r = new JSObject(); r.put("texto", lee()); call.resolve(r); } catch (Exception e) { call.reject("copia", e); } }

    @PluginMethod
    public void cambiarPin(PluginCall call) { try { if (K == null) { call.reject("cerrado"); return; } envuelvePin(de64(call.getString("kek")), call.getString("sal")); call.resolve(); } catch (Exception e) { call.reject("pin", e); } }

    @PluginMethod
    public void cambiarClave(PluginCall call) {
        JSONObject antes = cab;
        try {
            if (K == null) { call.reject("cerrado"); return; }
            String json = abreDatos(new JSONObject(lee()));
            cab = envuelveClave(de64(call.getString("kek")), call.getString("sal"), call.getInt("it"));
            escribe(arma(json));
            call.resolve();
        } catch (Exception e) { cab = antes; call.reject("clave", e); }
    }

    private void borraTodo() {
        new AtomicFile(base()).delete();
        sp().edit().clear().commit();
        try { KeyStore s = llavero(); s.deleteEntry(K_PIN); s.deleteEntry(K_BIO); } catch (Exception ignored) {}
        olvidaK();
    }

    /** Desactivar: solo con Rumbo abierta. */
    @PluginMethod
    public void quitar(PluginCall call) { if (K == null) { call.reject("cerrado"); return; } borraTodo(); call.resolve(); }

    /** Sin PIN ni clave: se pierden los datos. La app lo pide dos veces antes de llamar acá. */
    @PluginMethod
    public void olvidar(PluginCall call) { borraTodo(); call.resolve(); }

    /* Huella */
    @PluginMethod
    public void bioOn(PluginCall call) {
        if (K == null) { call.reject("cerrado"); return; }
        try {
            if (BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_SUCCESS) { call.reject("nodisp"); return; }
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder(K_BIO, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256)
                .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true).build());
            g.generateKey();
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, (SecretKey) llavero().getKey(K_BIO, null));
            pide(call, c, x -> {
                byte[] ct = x.doFinal(K);
                sp().edit().putString("bio_iv", b64(x.getIV())).putString("bio_ct", b64(ct)).commit();
                call.resolve();
            });
        } catch (Exception e) { call.reject("huella", e); }
    }

    @PluginMethod
    public void bioOff(PluginCall call) { quitaBio(); call.resolve(); }

    private void quitaBio() { sp().edit().remove("bio_iv").remove("bio_ct").commit(); try { llavero().deleteEntry(K_BIO); } catch (Exception ignored) {} }

    @PluginMethod
    public void abrirBio(PluginCall call) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, (SecretKey) llavero().getKey(K_BIO, null), new GCMParameterSpec(128, de64(sp().getString("bio_iv", ""))));
            pide(call, c, x -> { K = x.doFinal(de64(sp().getString("bio_ct", ""))); sp().edit().putInt("fallos", 0).putLong("hasta", 0).commit(); call.resolve(dentro()); });
        } catch (KeyPermanentlyInvalidatedException e) { quitaBio(); call.reject("huellas cambiadas", "cambio");
        } catch (Exception e) { call.reject("huella", e); }
    }

    private interface Listo { void con(Cipher c) throws Exception; }

    private void pide(PluginCall call, Cipher c, Listo fin) {
        FragmentActivity a = getActivity();
        a.runOnUiThread(() -> new BiometricPrompt(a, ContextCompat.getMainExecutor(a), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult r) {
                try { fin.con(r.getCryptoObject().getCipher()); } catch (Exception e) { call.reject("huella", e); }
            }
            @Override
            public void onAuthenticationError(int cod, @NonNull CharSequence m) { call.reject("huella", "cancel"); }
        }).authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(call.getString("titulo", "Rumbo")).setSubtitle(call.getString("sub", ""))
            .setNegativeButtonText(call.getString("no", "PIN")).setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).build(), new BiometricPrompt.CryptoObject(c)));
    }

    /* Pantalla: 0 normal, 1 oculta en apps recientes, 2 además sin capturas ni ventanas encima. */
    @PluginMethod
    public void pantalla(PluginCall call) {
        int n = call.getInt("nivel", 0);
        sp().edit().putInt("nivel", n).apply();
        getActivity().runOnUiThread(() -> { aplicaPantalla(getActivity()); call.resolve(); });
    }

    static void aplicaPantalla(Activity a) {
        int n = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt("nivel", 0);
        if (Build.VERSION.SDK_INT >= 33) a.setRecentsScreenshotEnabled(n == 0);
        if (Build.VERSION.SDK_INT >= 31) a.getWindow().setHideOverlayWindows(n == 2);
        if (n == 2 || (n == 1 && Build.VERSION.SDK_INT < 33)) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
}
