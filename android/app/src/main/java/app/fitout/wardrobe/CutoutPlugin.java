package app.fitout.wardrobe;

import ai.onnxruntime.OnnxTensor;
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
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.FloatBuffer;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Ritaglio nativo: lo stesso modello di @imgly/background-removal (isnet_quint8) con ONNX Runtime per Android,
 * su tutti i core. La WebView non ha il multi-thread WebAssembly e lì il modello impiegava circa un minuto.
 * Pre e post-elaborazione identiche alla libreria: 1024×1024 bilineare, (v − 128) / 256, maschera × 255.
 */
@CapacitorPlugin(name = "Cutout")
public class CutoutPlugin extends Plugin {

    private static final String DATA = "https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/";
    private static final String KEY = "/models/isnet_quint8";
    private static final int RES = 1024;

    private final ExecutorService exec = Executors.newSingleThreadExecutor();
    private OrtEnvironment env;
    private OrtSession session;

    /** Scarica il modello (una volta) e prepara la sessione. Eventi "progress" {value: 0..1} durante il download. */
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

    /**
     * image: JPEG/PNG in base64 (la foto già messa nel quadrato). Restituisce mask: PNG 1024×1024 in base64,
     * con la maschera nel canale alfa; ms: durata dell'inferenza.
     */
    @PluginMethod
    public void run(PluginCall call) {
        String b64 = call.getString("image");
        if (b64 == null) {
            call.reject("no image");
            return;
        }
        exec.execute(() -> {
            try {
                long s0 = System.nanoTime();
                ensureSession();
                long sessionMs = (System.nanoTime() - s0) / 1_000_000;
                long p0 = System.nanoTime();
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                Bitmap src = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (src == null) throw new Exception("decode");
                Bitmap in = Bitmap.createScaledBitmap(src, RES, RES, true);
                int n = RES * RES;
                int[] px = new int[n];
                in.getPixels(px, 0, RES, 0, 0, RES, RES);
                if (in != src) in.recycle();
                src.recycle();

                FloatBuffer fb = FloatBuffer.allocate(3 * n);
                float[] f = fb.array();
                for (int i = 0; i < n; i++) {
                    int c = px[i];
                    f[i] = (((c >> 16) & 0xff) - 128) / 256f;
                    f[i + n] = (((c >> 8) & 0xff) - 128) / 256f;
                    f[i + 2 * n] = ((c & 0xff) - 128) / 256f;
                }

                long preMs = (System.nanoTime() - p0) / 1_000_000;
                long t0 = System.nanoTime();
                float[] out;
                try (OnnxTensor t = OnnxTensor.createTensor(env, fb, new long[] {1, 3, RES, RES});
                     OrtSession.Result r = session.run(Collections.singletonMap("input", t))) {
                    FloatBuffer ob = ((OnnxTensor) r.get(0)).getFloatBuffer();
                    out = new float[n];
                    ob.get(out, 0, n);
                }
                long ms = (System.nanoTime() - t0) / 1_000_000;
                long q0 = System.nanoTime();

                for (int i = 0; i < n; i++) {
                    int a = (int) (out[i] * 255);
                    a = a < 0 ? 0 : (a > 255 ? 255 : a);
                    px[i] = a << 24;
                }
                Bitmap mask = Bitmap.createBitmap(px, RES, RES, Bitmap.Config.ARGB_8888);
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                mask.compress(Bitmap.CompressFormat.PNG, 100, bos);
                mask.recycle();

                JSObject res = new JSObject();
                res.put("mask", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP));
                res.put("ms", ms);
                res.put("sessionMs", sessionMs);
                res.put("preMs", preMs);
                res.put("postMs", (System.nanoTime() - q0) / 1_000_000);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("cutout failed: " + e.getMessage());
            }
        });
    }

    /**
     * Banco di prova: crea una sessione con il motore richiesto (ep: cpu | xnnpack | nnapi) e misura
     * `runs` inferenze a risoluzione `res` su un'immagine grigia. Serve a scegliere il motore più veloce sul telefono.
     */
    @PluginMethod
    public void bench(PluginCall call) {
        String ep = call.getString("ep", "cpu");
        int res = call.getInt("res", RES);
        int runs = call.getInt("runs", 3);
        int threads = call.getInt("threads", 4);
        // variante del modello sulla CDN: isnet_quint8 (quella usata), isnet_fp16, isnet (fp32)
        String key = call.getString("model", "isnet_quint8");
        exec.execute(() -> {
            File model = new File(getContext().getFilesDir(), key + ".onnx");
            try {
                if (!model.exists()) download(model, "/models/" + key);
                OrtEnvironment e = OrtEnvironment.getEnvironment();
                OrtSession.SessionOptions o = new OrtSession.SessionOptions();
                o.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
                o.setIntraOpNumThreads(threads);
                if ("xnnpack".equals(ep)) {
                    java.util.Map<String, String> x = new java.util.HashMap<>();
                    x.put("intra_op_num_threads", String.valueOf(threads));
                    o.addXnnpack(x);
                    o.setIntraOpNumThreads(1);
                    o.addConfigEntry("session.intra_op.allow_spinning", "0");
                } else if ("nnapi".equals(ep)) {
                    o.addNnapi();
                }
                String aff = call.getString("affinity");
                if (aff != null) o.addConfigEntry("session.intra_op_thread_affinities", aff);
                String spin = call.getString("spin");
                if (spin != null) o.addConfigEntry("session.intra_op.allow_spinning", spin);
                long c0 = System.nanoTime();
                JSObject out = new JSObject();
                try (OrtSession s = e.createSession(model.getAbsolutePath(), o)) {
                    out.put("createMs", (System.nanoTime() - c0) / 1_000_000);
                    boolean half = ((ai.onnxruntime.TensorInfo) s.getInputInfo().get("input").getInfo()).type
                        == ai.onnxruntime.OnnxJavaType.FLOAT16;
                    out.put("fp16Input", half);
                    JSArray times = new JSArray();
                    for (int i = 0; i < runs; i++) {
                        long t0 = System.nanoTime();
                        try (OnnxTensor t = half
                                 ? OnnxTensor.createTensor(e, java.nio.ShortBuffer.allocate(3 * res * res), new long[] {1, 3, res, res}, ai.onnxruntime.OnnxJavaType.FLOAT16)
                                 : OnnxTensor.createTensor(e, FloatBuffer.allocate(3 * res * res), new long[] {1, 3, res, res});
                             OrtSession.Result r = s.run(Collections.singletonMap("input", t))) {
                            times.put((System.nanoTime() - t0) / 1_000_000);
                        }
                    }
                    out.put("runMs", times);
                }
                // le varianti di prova occupano fino a 176 MB: via dopo la misura
                if (!"isnet_quint8".equals(key)) model.delete();
                call.resolve(out);
            } catch (Exception ex) {
                call.reject(ep + " @" + res + ": " + ex.getMessage());
            }
        });
    }

    private void ensureSession() throws Exception {
        if (session != null) return;
        File model = new File(getContext().getFilesDir(), "isnet_quint8.onnx");
        if (!model.exists()) download(model, KEY);
        env = OrtEnvironment.getEnvironment();
        OrtSession.SessionOptions o = new OrtSession.SessionOptions();
        o.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
        // misurato sul Redmi Note 13 (4 core veloci + 4 lenti): 8 thread senza attesa attiva ~6,6 s, 4 thread ~7,3 s
        o.setIntraOpNumThreads(Math.max(1, Math.min(8, Runtime.getRuntime().availableProcessors())));
        o.addConfigEntry("session.intra_op.allow_spinning", "0");
        session = env.createSession(model.getAbsolutePath(), o);
    }

    /** I pezzi del modello dalla CDN di img.ly, controllati uno per uno con il loro SHA-256. */
    private void download(File model, String key) throws Exception {
        JSONObject entry = new JSONObject(new String(get(DATA + "resources.json"), "UTF-8")).getJSONObject(key);
        long total = entry.getLong("size");
        JSONArray chunks = entry.getJSONArray("chunks");
        File tmp = new File(model.getParentFile(), model.getName() + ".part");
        long done = 0;
        try (FileOutputStream os = new FileOutputStream(tmp)) {
            for (int i = 0; i < chunks.length(); i++) {
                JSONObject ch = chunks.getJSONObject(i);
                byte[] data = get(DATA + ch.getString("name"));
                JSONArray off = ch.getJSONArray("offsets");
                if (data.length != off.getLong(1) - off.getLong(0)) throw new Exception("chunk size");
                if (!hex(MessageDigest.getInstance("SHA-256").digest(data)).equals(ch.getString("hash"))) {
                    throw new Exception("chunk hash");
                }
                os.write(data);
                done += data.length;
                JSObject p = new JSObject();
                p.put("value", (double) done / total);
                notifyListeners("progress", p);
            }
        }
        if (tmp.length() != total || !tmp.renameTo(model)) {
            tmp.delete();
            throw new Exception("model size");
        }
    }

    private static byte[] get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[64 * 1024];
                int r;
                while ((r = in.read(buf)) > 0) bos.write(buf, 0, r);
                return bos.toByteArray();
            }
        } finally {
            c.disconnect();
        }
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }
}
