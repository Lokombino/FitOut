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
Direzione: moda editoriale (riferimenti della persona: AURA, Afterclash). Titoli in Bricolage Grotesque pesante e in
maiuscolo (`--display`), una riga di contrappunto in Fraunces corsivo, Figtree per l'interfaccia.
La copertina della home è l'elemento memorabile: il nome di lei gigante e il capo scelto ritagliato davanti, con ombra.
Niente colore Pantone dell'anno, niente fascia che scorre, niente conteggio dei capi (tolti su richiesta).
La home è solo la copertina: il nome fermo (non si muove mai) e davanti il carosello dei capi. Gli outfit si
compongono nella scheda centrale Outfit (pulsante rialzato in mezzo alla barra), non in home. Le schede hanno intestazioni solo tipografiche (`PageHead`); i capi stanno su un
fondo tinto col loro colore. Profondità con ombre morbide (`--e1`, `--e2`, `--lift`).
Nano Banana (`npm run illustrate`, chiave in `~/.fitout-keys/gemini.txt`) costa soldi della persona:
mai generare senza averle detto prima quante immagini e quanto costano. Le prove fatte sono in `design/nano-banana/`.

## Scelte da rispettare

- Pulsanti, fogli e card smussati (card con foto, nome, tipo, pallino colore); icone lucide monocromatiche, niente emoji.
- Palette: crema #F2EADB, foresta #1F3B2D, salvia #A9B79E, terracotta #B4532C, rosa #EBC3BE, burro #E8D49A.
- Ritaglio: @imgly/background-removal, `isnet_quint8`, foto in un quadrato, input max 1280 px, niente Web Worker/WebGPU (nella build fallivano).
  Nell'app Android lo stesso modello gira nativo con ONNX Runtime (`CutoutPlugin.java`, 8 thread senza attesa attiva, stessa pre/post-elaborazione
  della libreria): la WebView non ha il multi-thread WebAssembly e lì il modello impiegava ~56 s, nativo ~9 s (Redmi Note 13).
  Se aggiungi classi native che ONNX Runtime usa, servono le regole in `proguard-rules.pro`.
  Anche il riconoscimento del tipo è nativo (`ClassifyPlugin.java`, Marqo-FashionSigLIP q8 da Hugging Face, SHA-256
  controllato); se fallisce si torna a transformers.js nella WebView.
- Mai `canvas.toBlob`: nella WebView Android aspetta un momento libero della pagina (fino a ~4 s per immagine).
  Usa `canvasToBlob()` di `image.ts` (codifica sincrona) e, nel ritaglio, passa canvas tra i passaggi invece di PNG.
  Varianti del modello misurate sul telefono (`Cutout.bench`, opzione `model`): quint8 ~7 s, fp16 ~6,4 s, fp32 ~6,2 s;
  si resta su quint8 (44 MB contro 88/176).
- Dopo l'AI, `refineMask` (non per il Runway: persone, capelli):
  1. bacchetta magica automatica alla magicwand (`wandBackground`): semi sul bordo della foto dove l'AI vede fondo,
     intervallo fisso rispetto al colore del seme, tolleranza 48 per canale, mai dentro i pixel sicuri (alfa ≥ 200).
     Toglie le velature di fondo; i buchi chiusi nel capo che non hanno il colore del fondo tornano pieni.
     Tolleranza provata: 32 lasciava il panno accanto alle scarpe, 64 mangiava i leggings bianchi.
     Non usare come semi i pixel trasparenti accanto al capo (provato: hanno il colore del capo e se lo mangiano).
  2. maschera netta (`hardenAlpha`: <24 trasparente, ≥128 pieno): l'AI lasciava capi semitrasparenti.
- La bacchetta di Refine segue alkasm/magicwand (MIT): intervallo fisso rispetto al seme, tolleranza per canale,
  4 vicini, modi Remove/Add.
- Griglie, fasce e collage mostrano `thumb` (WebP ≤600 px, `thumbUrl()`); va rifatta quando cambia l'immagine
  (`withColors` in `App.tsx`). La copertina della home usa l'immagine intera.
- Le WebView vecchie (es. Android 13 dell'emulatore in CI) non conoscono `imageOrientation: 'from-image'`:
  usa `orientedBitmap()` di `image.ts`, mai `createImageBitmap` con quell'opzione direttamente.
- Niente service worker nell'app Android: dopo un aggiornamento dell'APK serviva il codice vecchio (lo registra solo il web).
- Prova sul telefono collegato via USB: `FITOUT_WEBVIEW_DEBUG=1 npx cap sync android`, build release, `adb install -r`,
  poi `tests/android/webview.mjs` sulla WebView (il socket si inoltra come in `tests/android/run.sh`).
- La chiave di firma non è nel repository (segreti `FITOUT_KEYSTORE_B64`, `FITOUT_KEY_PASSWORD`; in locale `~/.fitout-keys`).
