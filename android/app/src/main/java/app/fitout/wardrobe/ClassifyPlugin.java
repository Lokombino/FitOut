package app.fitout.wardrobe;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OnnxValue;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.FloatBuffer;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Riconoscimento del tipo di capo nativo: lo stesso modello visivo che usa transformers.js nel browser
 * (Marqo-FashionSigLIP, vision_model_quantized.onnx), con ONNX Runtime su 4 core.
 * Nella WebView, a un solo thread WebAssembly, impiegava 6-10 secondi.
 * Pre-elaborazione di SiglipImageProcessor: 224×224, (v / 255 − 0.5) / 0.5. Restituisce l'impronta (non normalizzata).
 */
@CapacitorPlugin(name = "Classify")
public class ClassifyPlugin extends Plugin {

    private static final String URL_MODEL = "https://huggingface.co/Marqo/marqo-fashionSigLIP/resolve/main/onnx/vision_model_quantized.onnx";
    /** SHA-256 del file pubblicato da Hugging Face (etag LFS) */
    private static final String SHA256 = "f1009cfce0eedd409f601e8351eedab72e8529641105eee6517821a9a634a2f4";
    private static final long SIZE = 93973443L;
    private static final int RES = 224;

    private final ExecutorService exec = Executors.newSingleThreadExecutor();
    private OrtEnvironment env;
    private OrtSession session;

    @PluginMethod
    public void prepare(PluginCall call) {
        exec.execute(() -> {
            try {
                ensureSession();
                call.resolve();
            } catch (Exception e) {
                call.reject("prepare failed: " + e.getMessage());
            }
        });
    }

    /** image: PNG/JPEG 224×224 in base64 (il capo su fondo bianco). Restituisce embedding: number[], ms. */
    @PluginMethod
    public void embed(PluginCall call) {
        String b64 = call.getString("image");
        if (b64 == null) {
            call.reject("no image");
            return;
        }
        exec.execute(() -> {
            try {
                ensureSession();
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                Bitmap src = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (src == null) throw new Exception("decode");
                Bitmap in = src.getWidth() == RES && src.getHeight() == RES ? src : Bitmap.createScaledBitmap(src, RES, RES, true);
                int n = RES * RES;
                int[] px = new int[n];
                in.getPixels(px, 0, RES, 0, 0, RES, RES);
                if (in != src) in.recycle();
                src.recycle();

                FloatBuffer fb = FloatBuffer.allocate(3 * n);
                float[] f = fb.array();
                for (int i = 0; i < n; i++) {
                    int c = px[i];
                    f[i] = ((c >> 16) & 0xff) / 127.5f - 1f;
                    f[i + n] = ((c >> 8) & 0xff) / 127.5f - 1f;
                    f[i + 2 * n] = (c & 0xff) / 127.5f - 1f;
                }

                long t0 = System.nanoTime();
                float[] emb;
                String input = session.getInputNames().iterator().next();
                try (OnnxTensor t = OnnxTensor.createTensor(env, fb, new long[] {1, 3, RES, RES});
                     OrtSession.Result r = session.run(Collections.singletonMap(input, t))) {
                    Optional<OnnxValue> named = r.get("image_embeds");
                    OnnxTensor out = (OnnxTensor) (named.isPresent() ? named.get() : r.get(0));
                    FloatBuffer ob = out.getFloatBuffer();
                    emb = new float[ob.remaining()];
                    ob.get(emb);
                }
                long ms = (System.nanoTime() - t0) / 1_000_000;

                JSArray arr = new JSArray();
                for (float v : emb) arr.put((double) v);
                JSObject res = new JSObject();
                res.put("embedding", arr);
                res.put("ms", ms);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("classify failed: " + e.getMessage());
            }
        });
    }

    private void ensureSession() throws Exception {
        if (session != null) return;
        File model = new File(getContext().getFilesDir(), "fashion_siglip_vision_q8.onnx");
        if (!model.exists()) download(model);
        env = OrtEnvironment.getEnvironment();
        OrtSession.SessionOptions o = new OrtSession.SessionOptions();
        o.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
        // misurato sul Redmi Note 13 (4 core veloci + 4 lenti): 8 thread senza attesa attiva ~6,6 s, 4 thread ~7,3 s
        o.setIntraOpNumThreads(Math.max(1, Math.min(8, Runtime.getRuntime().availableProcessors())));
        o.addConfigEntry("session.intra_op.allow_spinning", "0");
        session = env.createSession(model.getAbsolutePath(), o);
    }

    /** Scarica a pezzi su file, calcolando lo SHA-256 mentre arriva; eventi "progress" {value: 0..1}. */
    private void download(File model) throws Exception {
        File tmp = new File(model.getParentFile(), model.getName() + ".part");
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        long done = 0;
        HttpURLConnection c = (HttpURLConnection) new URL(URL_MODEL).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream(); FileOutputStream os = new FileOutputStream(tmp)) {
                byte[] buf = new byte[256 * 1024];
                int r;
                long lastNotified = 0;
                while ((r = in.read(buf)) > 0) {
                    os.write(buf, 0, r);
                    sha.update(buf, 0, r);
                    done += r;
                    if (done - lastNotified > 2_000_000) {
                        lastNotified = done;
                        JSObject p = new JSObject();
                        p.put("value", (double) done / SIZE);
                        notifyListeners("progress", p);
                    }
                }
            }
        } finally {
            c.disconnect();
        }
        if (done != SIZE || !hex(sha.digest()).equals(SHA256) || !tmp.renameTo(model)) {
            tmp.delete();
            throw new Exception("model check");
        }
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }
}
