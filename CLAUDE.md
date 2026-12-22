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
Tipografia: una sola famiglia, Instrument Sans (asse di larghezza): stretta (`font-stretch: 75%`, peso 650) per logo,
titoli e cartellini, normale per il testo. Niente serif, niente etichette in maiuscolo, niente elenchi uniti da " · ".
L'elemento memorabile è il cartellino blu con il foro sulle fasce della home: il resto resta sobrio.

## Scelte da rispettare

- Pulsanti e fogli smussati; griglie dell'armadio squadrate (card con foto su grigio chiaro, nome, tipo, pallino colore). Niente ombre, icone lucide monocromatiche, niente emoji.
- Palette: #780000, #C1121F, #FDF0D5, #003049, #669BBC.
- Ritaglio: @imgly/background-removal, `isnet_quint8`, foto in un quadrato, input max 1280 px, niente Web Worker/WebGPU (nella build fallivano).
- La chiave di firma non è nel repository (segreti `FITOUT_KEYSTORE_B64`, `FITOUT_KEY_PASSWORD`; in locale `~/.fitout-keys`).
