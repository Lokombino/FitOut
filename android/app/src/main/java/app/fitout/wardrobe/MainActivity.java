package app.fitout.wardrobe;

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
            }
        );
    }
}
