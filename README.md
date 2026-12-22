# FitOut

Armadio virtuale: fotografi i tuoi vestiti, l'AI li ritaglia (direttamente sul telefono) e li abbini con uno swipe.

## Come si usa
- **Outfit**: una fascia per categoria (Sopra, Sotto, Scarpe…). Swipe a sinistra/destra per cambiare capo; dopo l'ultimo c'è "nessuno".
  🎲 = outfit a caso, ♥ = salva nei preferiti, + = nuovo capo.
- **Armadio**: tutti i capi per categoria. Tocca un capo per rinominarlo, spostarlo o eliminarlo.
  Puoi creare nuove categorie e cambiarne l'ordine (= ordine delle fasce).
- **Preferiti**: gli outfit salvati; tocca per rimetterli nella schermata Outfit.
- **Portagioie**: collane, orecchini, anelli, bracciali (e categorie tue). Il metallo (oro, argento, oro rosa) viene riconosciuto dalla foto e si può correggere.
- **Colori**: tocca un capo (anche nella schermata Outfit) per vedere il suo colore principale e la "ricetta" 60·30·10:
  colori da portare come secondo capo (30%) e colori da usare solo come dettaglio (10%), più il metallo giusto per i gioielli
  e i capi/gioielli suoi che ci stanno bene.
- **Colore dell'anno Pantone**: in alto nella home. Toccalo per vedere come abbinarlo.

- **Nuovo capo**: foto → luce e colori sistemati sulla foto intera → ritaglio → tipo riconosciuto (maglione, jeans, sneakers…)
  e categoria giusta (creata se manca). Tutto si corregge dopo.
- **Regola**: luce, contrasto, saturazione e calore di ogni capo (l'originale resta salvato).
- **Colori in percentuale** per ogni capo.
- **Outfit a caso con regole**: max due colori veri, opposti solo come dettaglio (scarpe, borsa, accessori), tono su tono e neutri premiati, tipi scelti in base al meteo. **Outfit da palette**: palette pronte, colore dell'anno o palette personale.
- **Wishlist**: screenshot di capi visti in giro (con ricerca su Google Shopping, Zalando, Vinted). Finiscono in Bozze:
  dopo 14 giorni promemoria "Ready to update your wardrobe?", dopo 30 giorni eliminate se non salvate. "Comprato" sposta il capo nell'armadio.
- **Calendario**: per ogni giorno outfit suggeriti (regole + meteo del giorno) o dai preferiti, e un'occasione. Meteo Open-Meteo: l'icona del giorno è il cielo prevalente fra le 9 e le 20.
- **Occasione**: "Per cosa ti vesti?" → uno stile e come comporlo, adattato al meteo.
- **Runway**: lei si fotografa, l'app sistema i colori e ritaglia la figura; i look restano per data.

## Modelli AI (tutti sul dispositivo)
- Ritaglio: @imgly/background-removal (scaricato al primo uso).
- Riconoscimento: Marqo-FashionSigLIP (modello visivo ~94 MB, scaricato al primo uso). Le impronte delle frasi dei tipi
  sono precalcolate in `src/label-embeddings.json`: se modifichi `src/taxonomy.ts` rigenerale con `node scripts/embed-labels.mjs`.

## Aggiornare il colore dell'anno
I colori stanno in `public/pantone.json`. Quando Pantone annuncia il nuovo colore (di solito a inizio dicembre)
aggiungi una riga in cima con anno, nome, codice, hex e data dell'annuncio, poi ripubblica: l'app scarica l'elenco
a ogni apertura e mostra il nuovo colore dal giorno dell'annuncio. In alternativa si può puntare a un file esterno con
la variabile `VITE_PANTONE_URL`. Gli hex sono approssimazioni a schermo dei colori Pantone.

## Dati
Tutto resta sul dispositivo (IndexedDB del browser). Niente account, niente server.
Il modello AI del ritaglio (@imgly/background-removal) si scarica da internet al primo utilizzo, poi è in cache.

## Sviluppo
```
npm install
npm run dev      # http://localhost:5173
npm run build    # versione di produzione in dist/ (PWA installabile)
```
Per provarla sul telefono nella stessa rete Wi-Fi: `npm run dev -- --host`.
Nota: fotocamera e installazione come app richiedono HTTPS (o localhost).

## Struttura
- `src/db.ts` — database locale (categorie, capi, outfit)
- `src/image.ts` — ridimensionamento, ritaglio AI, taglio dei bordi vuoti
- `src/color.ts` — estrazione colori, nomi italiani, regole di abbinamento, metalli
- `src/pantone.ts` — colore dell'anno
- `src/components/SwipeBand.tsx` — la fascia con lo swipe
- `src/components/AddItemSheet.tsx` — foto → ritaglio → salvataggio
- `src/views/` — le tre schermate

## Prossimo passo: app mobile
Con Capacitor la stessa webapp diventa un'app Android/iOS (`@capacitor/core`, `npx cap add android`).

## App Android

L'app Android è la stessa webapp dentro [Capacitor](https://capacitorjs.com) (cartella `android/`).

- **Ogni push su `main`** → GitHub Actions compila l'APK firmato e lo pubblica nelle *Releases* (`FitOut.apk`).
- Build locale: `npm run build && npx cap sync android && cd android && JAVA_HOME=/usr/lib/jvm/java-21-openjdk ./gradlew assembleRelease`
  → `android/app/build/outputs/apk/release/app-release.apk`
- **Chiave di firma**: `~/.fitout-keys/fitout.jks` + `password.txt` (NON nel repo; su GitHub sono i segreti
  `FITOUT_KEYSTORE_B64` e `FITOUT_KEY_PASSWORD`). Fanne un backup: senza la stessa chiave
  gli aggiornamenti non si installano sopra la versione vecchia (bisognerebbe disinstallare e perdere i dati).
- Le notifiche delle bozze (14 giorni) nell'app sono programmate davvero, anche ad app chiusa.
