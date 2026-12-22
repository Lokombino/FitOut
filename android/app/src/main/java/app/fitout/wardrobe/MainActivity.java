package app.fitout.wardrobe;

import android.content.SharedPreferences;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(CutoutPlugin.class);
        registerPlugin(ClassifyPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Pagina "cross-origin isolated": il modello di ritaglio può usare tutti i core del telefono
        // (multi-thread WebAssembly), circa 3 volte più veloce.
        bridge.setWebViewClient(
            new BridgeWebViewClient(bridge) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse res = super.shouldInterceptRequest(view, request);
                    if (res != null) {
                        Map<String, String> h = res.getResponseHeaders() == null
                            ? new HashMap<>()
                            : new HashMap<>(res.getResponseHeaders());
                        h.put("Cross-Origin-Opener-Policy", "same-origin");
                        h.put("Cross-Origin-Embedder-Policy", "credentialless");
                        res.setResponseHeaders(h);
                    }
                    return res;
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    clearStaleServiceWorker(view);
                }
            }
        );
    }

    /**
     * Le versioni fino alla 1.0.3 registravano un service worker che, dopo un aggiornamento dell'APK,
     * continuava a servire il codice vecchio dalla sua cache. Una volta per versione lo togliamo
     * (con la sua cache del codice, non i dati né i modelli) e ricarichiamo la pagina dai file dell'APK.
     */
    private void clearStaleServiceWorker(WebView view) {
        SharedPreferences prefs = getSharedPreferences("fitout", MODE_PRIVATE);
        long version;
        try {
            version = getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode();
        } catch (Exception e) {
            return;
        }
        if (prefs.getLong("swClearedFor", -1) == version) return;
        prefs.edit().putLong("swClearedFor", version).apply();
        view.evaluateJavascript(
            "(async () => {" +
            "  if (!navigator.serviceWorker) return;" +
            "  const regs = await navigator.serviceWorker.getRegistrations();" +
            "  if (!regs.length) return;" +
            "  await Promise.all(regs.map((r) => r.unregister()));" +
            "  for (const k of await caches.keys()) if (k.startsWith('workbox-precache')) await caches.delete(k);" +
            "  location.reload();" +
            "})()",
            null
        );
    }
}
