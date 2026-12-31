package io.github.mgrosasschulz_max.munin;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.os.Build;
import android.os.Environment;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.ByteBuffer;

/** Convierte a JPEG las fotos que el navegador interno no sabe abrir (HEIC) y borra las copias que deja la cámara. */
@CapacitorPlugin(name = "RumboImagen")
public class RumboImagenPlugin extends Plugin {

    private static final int LADO = 2000;

    @PluginMethod
    public void jpeg(PluginCall call) {
        try {
            byte[] b = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            Bitmap m;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                m = ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(b)), (d, info, src) -> {
                    int w = info.getSize().getWidth(), h = info.getSize().getHeight();
                    double k = Math.min(1.0, (double) LADO / Math.max(w, h));
                    d.setTargetSize(Math.max(1, (int) Math.round(w * k)), Math.max(1, (int) Math.round(h * k)));
                    d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                });
            } else {
                BitmapFactory.Options o = new BitmapFactory.Options();
                o.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(b, 0, b.length, o);
                int s = 1;
                while (Math.max(o.outWidth, o.outHeight) / (s * 2) >= LADO) s *= 2;
                o = new BitmapFactory.Options();
                o.inSampleSize = s;
                m = BitmapFactory.decodeByteArray(b, 0, b.length, o);
            }
            if (m == null) { call.reject("imagen"); return; }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            m.compress(Bitmap.CompressFormat.JPEG, 92, out);
            m.recycle();
            JSObject r = new JSObject();
            r.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            call.resolve(r);
        } catch (Exception | OutOfMemoryError e) {
            call.reject("imagen");
        }
    }

    /** Capacitor guarda cada foto de la cámara como JPEG_*.jpg en la carpeta privada de la app y no la borra. */
    @PluginMethod
    public void limpiar(PluginCall call) {
        try {
            File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES);
            File[] l = dir == null ? null : dir.listFiles((d, n) -> n.startsWith("JPEG_") && n.endsWith(".jpg"));
            if (l != null) for (File f : l) f.delete();
        } catch (Exception ignored) {}
        call.resolve();
    }
}
