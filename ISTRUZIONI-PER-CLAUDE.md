# Istruzioni per Claude (o per chi modifica il sito)

Sito ufficiale dell'**A.S.D. Atletica Iriense Voghera**. Sito statico generato con **Eleventy 3**,
costruito da una GitHub Action e pubblicato gratis su **Cloudflare Workers** (solo file statici;
piano B: GitHub Pages), contenuti modificati dai redattori con
**Pages CMS** (`.pages.yml`). I redattori non sono programmatori: ogni modifica deve continuare a
funzionare dal pannello.

## Come è fatto

```
.pages.yml                  configurazione del pannello Pages CMS (campi dei moduli)
.github/workflows/pubblica.yml  build + pubblicazione a ogni salvataggio
eleventy.config.js          configurazione (immagini, collezioni, filtri, permalink)
scripts/ottimizza-foto.mjs  ridimensiona le foto caricate > 700 KB (gira in CI)
scripts/importa-wordpress.mjs   import una tantum dal vecchio WordPress (già eseguito)
scripts/wordpress/          copia di sicurezza dell'esportazione WordPress (JSON)
src/_data/*.json            dati modificabili dal pannello: site, home, record, corsi,
                            eventi, staff, storia, atletica (+ menu.json, build.js)
src/content/articoli/ANNO/  articoli Markdown (AAAA-MM-GG-slug.md)
src/content/pagine/         allenamenti, amatori, regolamento (Markdown)
src/*.njk                   pagine con layout dedicato (index, corsi, record, storia, ...)
src/_includes/              layout (base, articolo, pagina) e partial (header, footer, card, finder)
src/assets/css/main.css     tutto lo stile, con i token in :root
src/assets/js/main.js       interazioni (menu, trova corso, record, lightbox, ricerca Pagefind...)
src/uploads/                foto e documenti (wp/ = migrati, articoli/ = nuovi dal pannello)
```

Comandi: `npm install`, `npm start` (anteprima locale), `npm run build` (sito in `_site` + indice
di ricerca Pagefind).

## Regole

- **Front matter degli articoli**: `title`, `date` ('AAAA-MM-GGTHH:mm'), `categorie` (lista tra
  Giovanile, Assoluti, Amatori, Gare organizzate, Risultati Campo Giovani, Comunicazioni,
  Seniores, Collaborazioni, Notizie), `copertina`, `galleria`, `riassunto`, `in_evidenza`,
  `in_albo`, `bozza`. Se aggiungi un campo, aggiungilo anche in `.pages.yml`.
- I file `src/_data/*.json` sono modificati dal pannello: mantieni la stessa forma (chiavi) o
  aggiorna insieme template e `.pages.yml`.
- Le immagini si scrivono sempre come `<img src="/uploads/...">` o Markdown: il plugin
  eleventy-img le converte in WebP (480/960/1600). Non usare immagini di sfondo CSS per le foto.
- I link interni sono assoluti (`/record/`): li sistema il plugin HtmlBase con il `pathPrefix`.
- Niente dipendenze lato client: JavaScript vanilla, nessun framework, nessun CDN esterno.
- Accessibilità: contrasto AA, focus visibile, alt sulle foto, `prefers-reduced-motion` rispettato.
- Non pubblicare elenchi nominativi di atleti minorenni oltre a quanto già presente negli articoli.

## Stile (design system)

- Idea: la **pista del Campo Giovani** (corsie, numeri di corsia, pettorali, fotofinish).
- Colori: blu Iriense `#1f4fcc` (dal logo), notte `#081a4d` / `#0c2470`, inchiostro `#0a1226`,
  carta `#f6f6f2`, accento rosso tartan `#e5512f` (usato poco). Niente viola, niente gradienti nei testi.
- Font: **Archivo** variabile (larghezza 62–125): titoli maiuscoli condensati (font-stretch ~70%,
  peso 850–900), tempi e numeri larghi e tabulari. **Instrument Sans** per il testo.
- Categorie come "pettorali" (`.bib` + `.bib--slug`), card con zoom 1.03 della foto all'hover,
  bottoni a pillola che salgono di 2px.
- Un solo "momento" animato per pagina (hero con parole che scattano dai blocchi, fotofinish dei
  record, corridore lungo la corsia nella Storia). Nessun fade-in su ogni sezione.
- Skill di riferimento usate per il design: Taste Skill, Impeccable, Awesome DESIGN.md (Nike).
  Verifica sempre con screenshot (Playwright) a 1440, 768 e 390 px.

## Pubblicazione

Ogni push su `main` avvia `.github/workflows/pubblica.yml`: installa, alleggerisce le foto nuove
(commit automatico), costruisce, toglie le immagini non più usate (`scripts/pulisci-immagini.mjs`),
crea l'indice Pagefind e pubblica.

- **Cloudflare** (principale): se esistono i segreti `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`,
  pubblica con `wrangler deploy` (config in `wrangler.jsonc`, worker `www`, cartella `_site`).
  L'indirizzo del sito è `url` in `src/_data/site.json` (modificabile dal pannello: Impostazioni).
  Le intestazioni HTTP (cache delle immagini) sono in `src/_headers`.
- **GitHub Pages** (piano B): senza quei segreti pubblica su Pages con `--pathprefix`;
  l'indirizzo arriva da GitHub (`SITE_URL`).
- Limiti gratuiti Cloudflare: 20.000 file per versione, 25 MB per file. Oggi ~4.000 file.

## Articoli automatici dai giornali (attivo)

`.github/workflows/giornali.yml` gira ogni ora e lancia `scripts/importa-giornali.mjs`:
- Fonti: Vogheranews (WordPress, API REST `wp-json/wp/v2/posts?search=iriense`) e VogheraSeiTu
  (Joomla, solo http, `com_search` + pagina articolo `.item-page`, data in `dd.create`).
- Scelta: `scripts/giornali/filtro.mjs` (`valuta()`), tarato su 300 articoli veri. "iriense" da solo
  è anche il gentilizio di Voghera: conta solo il nome della società ("Atletica Iriense",
  "dell'Iriense", "(Iriense)", "iriensino"), gli atleti della società, i nomi di atleti noti
  (`scripts/giornali/nomi.mjs`, da articoli e record) e le altre società nominate (lista `ALTRE`).
- Doppioni: stesso testo (impronta a 5 parole), stesso titolo, oppure stessa gara (date entro 4 giorni,
  stessa parola-chiave nel titolo, ≥2 atleti in comune). Se è già un articolo importato, aggiunge la fonte.
- Pubblica senza approvazione (permesso delle redazioni ricevuto) in `src/content/articoli/AAAA/` con
  `fonti` e `importato: true`; foto in `src/uploads/giornali/`. Memoria in `scripts/giornali/stato.json`
  (un articolo cancellato non torna). Dopo il commit avvia `pubblica.yml` con `gh workflow run`.
- Prove: `npm run giornali:verifica` (legge i giornali, non scrive nulla).
- Importa solo articoli dal `IMPORTA_DAL` (2026-11-01) in poi.

## Record automatici da FIDAL (attivo)

`.github/workflows/record.yml` gira ogni notte (01:37 UTC) e lancia `scripts/aggiorna-record.mjs`,
che scrive direttamente `src/_data/record.json` (nessuna approvazione, scelta della società):
- Legge la pagina società https://www.fidal.it/societa/ATL--IRIENSE-VOGHERA/PV245 (`#tab1` giovanili,
  `#tab2` assoluti: titolo `h3` con la sigla di categoria, es. "(CF)", poi tabella Cognome|Nome|Anno).
  Ogni atleta visto resta in `scripts/fidal/atleti.json`, così chi cambia società continua a contare.
- Pagina atleta `#tab2`: `h2.title-table` (gara) + tabella Anno|Data|Tipo|Cr.|Cat.|Piazz.|Prestaz.|Vento|Città;
  in ogni riga i campi nascosti `titleN` (società di quel giorno) e `titleDate` (data completa).
  Una pagina ogni 1,2 s. Se le tabelle cambiano forma o si leggono troppe poche pagine, non scrive nulla.
- Regole in `scripts/fidal/regole.mjs` (usabile anche nel browser): solo risultati con società IRIENSE;
  vento oltre +2,0 escluso (≤200 m, ostacoli, lungo, triplo); tempi manuali fino a 400 m solo nelle
  righe "(manuale)"; attrezzi e altezze ostacoli della categoria (tabella `SPEC`); indoor (tipo I) solo
  nel gruppo "Indoor"; strada solo Assoluti; ogni risultato conta per la sua categoria e per gli
  Assoluti (Master solo Assoluti); prove multiple sotto 300 punti ignorate.
- Un vecchio record manuale si confronta aggiungendo 0,24 s; se battuto resta in una riga "(manuale)".
  Righe nuove solo per le gare in `NUOVE`. Le righe scritte a mano senza riscontro FIDAL restano.
- `src/_data/fidal.json`: data dell'ultimo cambio e ultimi 30 cambi (mostrata sulla pagina Record).
- Prova: `npm run record:verifica` (legge FIDAL, non scrive nulla). Staffette e risultati prima del
  2005 non sono su FIDAL: si correggono a mano dal pannello.

## Anteprima

`npm run anteprima` costruisce in `_anteprima` solo gli articoli da agosto 2026, con avviso in basso
e `noindex`. L'impostazione `nascondiDaGoogle` (pannello: "Sito in prova") mette `noindex` e
`Disallow: /` per le copie di prova pubblicate.
