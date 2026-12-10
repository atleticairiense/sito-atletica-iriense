// Aggiorna da solo la tabella dei record sociali con i risultati ufficiali FIDAL.
// Lo avvia il robot di GitHub ogni notte (.github/workflows/record.yml).
//
// 1. legge la pagina FIDAL della società (atleti tesserati quest'anno, per categoria);
// 2. ricorda ogni atleta visto (scripts/fidal/atleti.json), così restano anche quelli che lasciano la società;
// 3. legge la pagina di ogni atleta: tutti i risultati, con la società indicata da FIDAL per ogni gara;
// 4. applica le regole di scripts/fidal/regole.mjs e aggiorna src/_data/record.json.
//
// Prova senza internet:  node scripts/aggiorna-record.mjs --prova cartella-con-le-pagine
// Solo controllo (non scrive nulla):  node scripts/aggiorna-record.mjs --verifica

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { JSDOM } from "jsdom";
import { calcolaMigliori, aggiornaRecord } from "./fidal/regole.mjs";

const PAGINA_SOCIETA = "https://www.fidal.it/societa/ATL--IRIENSE-VOGHERA/PV245";
const FILE_RECORD = "src/_data/record.json";
const FILE_INFO = "src/_data/fidal.json";
const FILE_ATLETI = "scripts/fidal/atleti.json";
const PAUSA_MS = 1200; // una pagina alla volta, con calma: il sito FIDAL è di tutti
const INTESTAZIONE = ["Anno", "Data", "Tipo", "Cr.", "Cat.", "Piazz.", "Prestaz.", "Vento", "Città"];
const UA = "Mozilla/5.0 (compatible; AtleticaIrienseSito/1.0; record sociali)";

const argProva = process.argv.indexOf("--prova");
const DIR_PROVA = argProva > 0 ? process.argv[argProva + 1] : null;
const SOLO_VERIFICA = process.argv.includes("--verifica");
const log = (...a) => console.log(...a);
const pausa = (ms) => new Promise((r) => setTimeout(r, DIR_PROVA ? 0 : ms));

async function scarica(url) {
  if (DIR_PROVA) {
    const f = path.join(DIR_PROVA, crypto.createHash("sha1").update(url).digest("hex").slice(0, 16) + ".html");
    return fs.readFile(f, "utf8");
  }
  let errore;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) { errore = e; await pausa(5000 * (i + 1)); }
  }
  throw new Error(`${url}: ${errore?.message}`);
}

const testo = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();

// Atleti tesserati quest'anno: le tabelle sono precedute da un titolo con la categoria, es. "Cadetti Femminile (CF)"
function leggiSocieta(html) {
  const doc = new JSDOM(html).window.document;
  const out = [];
  for (const t of doc.querySelectorAll("#tab1 table, #tab2 table")) {
    let h = t.previousElementSibling, etichetta = "";
    for (let k = 0; k < 4 && h; k++, h = h.previousElementSibling) if (testo(h)) { etichetta = testo(h); break; }
    const m = /\(([A-Z])([MF])\d*\)/.exec(etichetta);
    if (!m) continue;
    for (const r of t.querySelectorAll("tbody tr")) {
      const a = r.querySelector('a[href*="/atleta/"]');
      if (!a || r.cells.length < 3) continue;
      out.push({ url: new URL(a.getAttribute("href"), PAGINA_SOCIETA).href, cognome: testo(r.cells[0]), nome: testo(r.cells[1]), nascita: testo(r.cells[2]), sesso: m[2] });
    }
  }
  return out;
}

// Risultati di un atleta: per ogni gara un titolo (h2.title-table) e una tabella
function leggiAtleta(html) {
  const doc = new JSDOM(html).window.document;
  const tab = doc.querySelector("#tab2");
  const ris = [];
  let anomalie = 0;
  if (!tab) return { ris, anomalie };
  let gara = "";
  for (const el of tab.querySelectorAll("h2.title-table, table")) {
    if (el.tagName === "H2") { gara = testo(el); continue; }
    const head = [...(el.tHead?.rows[0]?.cells || el.rows[0]?.cells || [])].map(testo);
    if (head[0] !== "Anno") continue;
    if (INTESTAZIONE.some((h, i) => head[i] !== h)) { anomalie++; continue; }
    for (const r of el.tBodies[0]?.rows || []) {
      const c = [...r.cells].map(testo);
      if (c.length < 9) continue;
      const campo = (n) => r.querySelector(`input[name="${n}"]`)?.getAttribute("value") || "";
      ris.push({ sp: gara, anno: c[0], data: campo("titleDate") || c[1], tipo: c[2], cr: c[3], cat: c[4], piazz: c[5], prest: c[6], vento: c[7], citta: c[8], soc: campo("titleN") });
    }
  }
  return { ris, anomalie };
}

async function main() {
  const oggi = new Date().toISOString().slice(0, 10);
  const record = JSON.parse(await fs.readFile(FILE_RECORD, "utf8"));
  let atleti = {};
  try { atleti = JSON.parse(await fs.readFile(FILE_ATLETI, "utf8")); } catch {}

  let paginaSocieta;
  try { paginaSocieta = await scarica(PAGINA_SOCIETA); }
  catch (e) { console.log(`::warning::Sito FIDAL non raggiungibile stanotte (${e.message}): riprovo domani, record invariati.`); return; }
  const tesserati = leggiSocieta(paginaSocieta);
  if (tesserati.length < 20) throw new Error(`Pagina FIDAL della società letta male (${tesserati.length} atleti): non tocco i record.`);
  for (const a of tesserati) atleti[a.url] = { ...atleti[a.url], ...a };
  log(`Atleti tesserati quest'anno: ${tesserati.length} · atleti ricordati in tutto: ${Object.keys(atleti).length}`);

  const risultati = [];
  let lette = 0, conAnomalie = 0, errori = 0;
  for (const a of Object.values(atleti)) {
    try {
      const { ris, anomalie } = leggiAtleta(await scarica(a.url));
      if (anomalie) conAnomalie++;
      for (const r of ris) risultati.push({ ...r, atleta: `${a.cognome} ${a.nome}`, nascita: a.nascita, sesso: a.sesso, url: a.url });
      lette++;
    } catch (e) { errori++; log(`! ${a.cognome} ${a.nome}: ${e.message}`); }
    await pausa(PAUSA_MS);
  }
  log(`Pagine lette: ${lette} · risultati: ${risultati.length} · errori: ${errori}`);
  if (conAnomalie > lette * 0.2) throw new Error(`Le tabelle FIDAL sono cambiate (${conAnomalie} pagine diverse dal solito): non tocco i record.`);
  if (lette < Object.keys(atleti).length * 0.8) throw new Error("Troppe pagine non lette: riprovo la prossima notte.");

  const { best, scarti } = calcolaMigliori(risultati, record);
  log("Risultati non validi per i record:", JSON.stringify(scarti));
  const { record: nuovo, cambi } = aggiornaRecord(record, best, oggi);
  for (const c of cambi) log(`★ ${c.tipo}: ${c.sesso === "F" ? "donne" : "uomini"} ${c.categoria} ${c.specialita} — ${c.prestazione} ${c.atleta} (${c.anno})${c.prima ? ` · prima: ${c.prima}` : ""}`);

  if (SOLO_VERIFICA) { log(`Verifica: ${cambi.length} cambi (non salvati).`); return; }
  // si scrive solo se qualcosa è cambiato, così il robot non crea modifiche inutili ogni notte
  const scriviSeDiverso = async (file, dati) => {
    const nuovoTesto = JSON.stringify(dati, null, file === FILE_ATLETI ? 1 : 2) + "\n";
    let vecchio = ""; try { vecchio = await fs.readFile(file, "utf8"); } catch {}
    if (vecchio !== nuovoTesto) { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, nuovoTesto); }
  };
  await scriviSeDiverso(FILE_RECORD, nuovo);
  for (const a of Object.values(atleti)) delete a.ultimoAnno;
  await scriviSeDiverso(FILE_ATLETI, atleti);
  if (cambi.length) {
    let info = {};
    try { info = JSON.parse(await fs.readFile(FILE_INFO, "utf8")); } catch {}
    const ultimi = [...cambi.map((c) => ({ quando: oggi, tipo: c.tipo, sesso: c.sesso, categoria: c.categoria, specialita: c.specialita, prestazione: c.prestazione, atleta: c.atleta })), ...(info.ultimiCambi || [])].slice(0, 30);
    await scriviSeDiverso(FILE_INFO, { aggiornato: oggi, ultimiCambi: ultimi });
  }
  await fs.writeFile(path.join(process.env.RUNNER_TEMP || "/tmp", "riepilogo-record.txt"), cambi.length ? `${cambi.length} record aggiornati` : "nessun record nuovo");
  log(`Fatto: ${cambi.length} cambi.`);
}

main().catch((e) => { console.error("✗ " + e.message); process.exit(1); });
