# FitOut

Armadio virtuale (React + Vite + TypeScript, app Android con Capacitor in `android/`). Tutti i dati restano sul telefono (IndexedDB).
L'interfaccia è in inglese; i commenti nel codice in italiano.

## Prima di ogni push

Esegui `npm run check` (typecheck, oxlint, test end-to-end Playwright sulla build vera) e correggi tutto quello che segnala.
In locale: `CHROMIUM_PATH=/usr/bin/chromium npm run check`.

- `test-results/timings.json`: tempi rispetto ai budget (avvio, ritaglio, riconoscimento). Se un budget salta, il test fallisce.
- `test-results/stages.json`: tempo di ogni fase del caricamento di un capo (`fitout:*` misurati con `performance.measure`
  in `src/pipeline.ts` e `src/image.ts`): dice quale passaggio è lento. Aggiungi una misura quando introduci una fase nuova.
- Nessun errore in console né eccezione: i test falliscono anche per quelli.

La CI (`.github/workflows/ci.yml`) ripete il check, poi prova l'APK su un emulatore Android collegandosi alla WebView
(`tests/android/`): il ritaglio deve riuscire; `android.json` dice se la WebView ha il multi-thread WebAssembly
(`wasmThreads`; la WebView può ignorare COOP, quindi senza thread è solo un avviso).
La release (APK firmato) parte solo se entrambi passano.

## Design

Per ogni modifica all'interfaccia usa la skill `frontend-design` e controlla il risultato con screenshot.
Sistema "atelier": Fraunces Variable morbida (`--serif`, `'SOFT' 100`) per titoli e tessere, Figtree per l'interfaccia.
Niente etichette in maiuscolo, niente elenchi uniti da " · ".
L'elemento memorabile è la copertina della home: il nome di lei gigante e il capo scelto ritagliato davanti, con ombra.
Profondità con ombre morbide color melanzana (`--e1`, `--e2`, `--lift` per i capi). Le intestazioni delle schede usano
le illustrazioni in `src/assets/art/<scena>.webp` (generate con `npm run illustrate`, Nano Banana, chiave in
`~/.fitout-keys/gemini.txt`); se manca un file resta la scena SVG di `PosterArt.tsx`.

## Scelte da rispettare

- Pulsanti, fogli e card smussati (card con foto, nome, tipo, pallino colore); icone lucide monocromatiche, niente emoji.
- Palette: porcellana #F3F1EE, melanzana #2B2130, prugna #6B4462, champagne #C8A574, cipria #EBD9D2, salvia #8C9A87, palissandro #A94B57.
- Ritaglio: @imgly/background-removal, `isnet_quint8`, foto in un quadrato, input max 1280 px, niente Web Worker/WebGPU (nella build fallivano).
  Nell'app Android lo stesso modello gira nativo con ONNX Runtime (`CutoutPlugin.java`, 4 thread, stessa pre/post-elaborazione
  della libreria): la WebView non ha il multi-thread WebAssembly e lì il modello impiegava ~56 s, nativo ~9 s (Redmi Note 13).
  Se aggiungi classi native che ONNX Runtime usa, servono le regole in `proguard-rules.pro`.
- Niente service worker nell'app Android: dopo un aggiornamento dell'APK serviva il codice vecchio (lo registra solo il web).
- Prova sul telefono collegato via USB: `FITOUT_WEBVIEW_DEBUG=1 npx cap sync android`, build release, `adb install -r`,
  poi `tests/android/webview.mjs` sulla WebView (il socket si inoltra come in `tests/android/run.sh`).
- La chiave di firma non è nel repository (segreti `FITOUT_KEYSTORE_B64`, `FITOUT_KEY_PASSWORD`; in locale `~/.fitout-keys`).
