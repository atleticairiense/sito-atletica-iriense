// Prende in automatico dai quotidiani locali gli articoli sugli atleti dell'Atletica Iriense Voghera
// e li pubblica sul sito (senza approvazione), citando sempre la fonte.
// Lo avvia il robot di GitHub ogni ora (.github/workflows/giornali.yml).
//
// Fonti:  Vogheranews  (WordPress, canale dati pubblico)
//         VogheraSeiTu (Joomla, ricerca interna)
// Regole di scelta: scripts/giornali/filtro.mjs
// Memoria degli articoli già visti: scripts/giornali/stato.json (così un articolo cancellato
// a mano dal sito non torna più).
//
// Prova senza internet:  node scripts/importa-giornali.mjs --prova scripts/giornali/prove

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import * as yaml from "js-yaml";
import { JSDOM } from "jsdom";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import { valuta } from "./giornali/filtro.mjs";
import { nomiNoti } from "./giornali/nomi.mjs";

// ---------------- Impostazioni ----------------
const IMPORTA_DAL = "2026-11-01"; // gli articoli più vecchi non vengono presi
const DIR_ARTICOLI = "src/content/articoli";
const DIR_FOTO = "src/uploads/giornali";
const FILE_STATO = "scripts/giornali/stato.json";
const GIORNI_CONFRONTO = 150; // per riconoscere i doppioni guarda gli articoli degli ultimi 150 giorni
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 AtleticaIrienseSito/1.0";

const argProva = process.argv.indexOf("--prova");
const DIR_PROVA = argProva > 0 ? process.argv[argProva + 1] : null;
const SOLO_VERIFICA = process.argv.includes("--verifica"); // non scrive nulla, mostra le decisioni

const log = (...a) => console.log(...a);
const riepilogo = [];

// ---------------- Rete (o file di prova) ----------------
const chiave = (url) => crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);

async function scarica(url, { tipo = "text", tentativi = 3 } = {}) {
  if (DIR_PROVA) {
    const f = path.join(DIR_PROVA, chiave(url) + (tipo === "buffer" ? ".bin" : ".txt"));
    try { return tipo === "buffer" ? await fs.readFile(f) : await fs.readFile(f, "utf8"); }
    catch { throw new Error("manca il file di prova per " + url); }
  }
  let ultimo;
  for (let i = 0; i < tentativi; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, redirect: "follow", signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      if (tipo === "buffer") {
        const ct = r.headers.get("content-type") || "";
        if (!ct.startsWith("image/")) throw new Error("non è un'immagine: " + ct);
        return Buffer.from(await r.arrayBuffer());
      }
      return await r.text();
    } catch (e) { ultimo = e; await new Promise((s) => setTimeout(s, 2000 * (i + 1))); }
  }
  throw new Error(`${url}: ${ultimo?.message}`);
}

// ---------------- Testo ----------------
const decodifica = (html) => { const d = JSDOM.fragment(`<div>${html}</div>`); return d.textContent.replace(/\s+/g, " ").trim(); };
const normalizza = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'`´]/g, " ").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const slug = (s) => normalizza(s).replace(/ /g, "-").slice(0, 80).replace(/-+$/, "");

function pulisciTitolo(t) {
  let s = decodifica(t);
  s = s.replace(/^[A-ZÀ-Ý'’ ]{3,}\s+\d{1,2}\/\d{1,2}\/\d{2,4}\s*:\s*/u, ""); // "VOGHERA 30/11/2026: "
  s = s.replace(/^[A-ZÀ-Ý'’ ]{3,}\s*[-–—]\s+/u, ""); // "VOGHERA - "
  s = s.replace(/^(?:atletica|atleti)(?:\s+ir(?:i)?ense)?\s*[.:]\s+/i, "").replace(/^ir(?:i)?ense\s*[.:]\s+/i, "");
  s = s.replace(/\s+/g, " ").trim().replace(/[.;,:\s]+$/, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function categorie(testo) {
  const t = normalizza(testo);
  const c = new Set();
  if (/esordient|\bragazz[ie]\b|cadett|giovanissim|giovanil|under 1[4-6]/.test(t)) c.add("Giovanile");
  if (/allievi|allieve|junior|promesse|assolut|under 18|under 20|under 23|campionat[oi] italian|indoor/.test(t)) c.add("Assoluti");
  if (/\bmaster\b|\bsenior\b|over \d\d|amatori|maratona|half marathon|\btrail\b|corsa in montagna|\buisp\b|podistic/.test(t)) c.add("Amatori");
  if (/organizzat[ao] dall (a s d )?atletica ir(i)?ense/.test(t) && /meeting|cross giovanile|miglio|eliminazione|campo giovani/.test(t)) c.add("Gare organizzate");
  const ordine = ["Giovanile", "Assoluti", "Amatori", "Gare organizzate"];
  const out = ordine.filter((x) => c.has(x)).slice(0, 3);
  return out.length ? out : ["Notizie"];
}

// "impronta" del testo per riconoscere lo stesso comunicato anche se un po' modificato
function impronta(testo) {
  const p = normalizza(testo).split(" ").filter((w) => w.length > 2).slice(0, 160);
  const s = new Set();
  for (let i = 0; i + 4 < p.length; i++) s.add(p.slice(i, i + 5).join(" "));
  return s;
}
const somiglianza = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.min(a.size, b.size); };
const parole = (s) => new Set(normalizza(s).split(" ").filter((w) => w.length > 3));
const jaccard = (a, b) => { const u = new Set([...a, ...b]); if (!u.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / u.size; };

// ---------------- Articoli già sul sito ----------------
async function leggiArticoli() {
  const out = [];
  const limite = Date.now() - GIORNI_CONFRONTO * 864e5;
  async function giro(dir) {
    let voci = [];
    try { voci = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const v of voci) {
      const p = path.join(dir, v.name);
      if (v.isDirectory()) { await giro(p); continue; }
      if (!v.name.endsWith(".md")) continue;
      const m = /^(\d{4}-\d{2}-\d{2})/.exec(v.name);
      if (m && new Date(m[1]).getTime() < limite) continue;
      const txt = await fs.readFile(p, "utf8");
      const fm = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(txt);
      if (!fm) continue;
      let dati = {}; try { dati = yaml.load(fm[1]) || {}; } catch {}
      const data = new Date(dati.date || (m && m[1]) || 0);
      if (data.getTime() < limite) continue;
      out.push({ file: p, dati, corpo: fm[2], data, titolo: String(dati.title || ""), imp: impronta(fm[2].replace(/!\[[^\]]*\]\([^)]*\)/g, "")), par: parole(dati.title), chiavi: chiavi(dati.title), persone: persone(fm[2]) });
    }
  }
  await giro(DIR_ARTICOLI);
  return out;
}

// Parole del titolo che identificano la gara (luogo, nome dell'evento), senza quelle generiche
const GENERICHE = new Set("atletica iriense irense iriensi iriensini atleti atlete giovani giovanissimi senior master esordienti ragazzi ragazze cadetti cadette allievi allieve juniores junior promesse assoluti ottimi ottimo ottima ottime buone buoni prove prova risultati risultato gara gare cross campionati campionato regionali regionale italiani italiano provinciali provinciale indoor pista meeting evidenza protagonisti protagonista vittoria vittorie podio podi primati primato record personali ultime ultimi alla alle della delle degli dell nella nelle sono anche ancora molto grande grandi bella voghera runner runners sprinter velocisti maglia squadra staffetta settimana fine week luce ribalta impegnati intensa intenso successo successi trasferta tutti sulle sugli sulla dopo oltre piccoli baby campioni corrono vincono salgono brillante bilancio".split(" "));
const chiavi = (titolo) => new Set(normalizza(titolo).split(" ").filter((w) => w.length > 3 && !GENERICHE.has(w)));
const NOMI_P = /\b[A-ZÀ-Ý][a-zà-ÿ']+\s+(?:(?:De|Di|Da|La|Lo|Del|Della|Dal)\s+)?[A-ZÀ-Ý][a-zà-ÿ']+/g;
const persone = (t) => new Set((String(t).match(NOMI_P) || []).map((x) => x.toLowerCase()).filter((x) => !/atletica|iriense/.test(x)));

function trovaDoppione(art, esistenti) {
  const imp = impronta(art.testo), par = parole(art.titolo), ch = chiavi(art.titolo), pe = persone(art.testo);
  for (const e of esistenti) {
    const giorni = Math.abs(e.data - art.data) / 864e5;
    if (giorni > 21) continue;
    if (somiglianza(imp, e.imp) >= 0.45) return e; // stesso testo (stesso comunicato)
    if (jaccard(par, e.par) >= 0.6) return e; // stesso titolo
    // stessa gara raccontata con parole diverse: date vicine, stessa parola-chiave nel titolo, stessi atleti
    if (giorni <= 4) {
      const comuni = [...ch].filter((w) => e.chiavi.has(w));
      const atleti = [...pe].filter((x) => e.persone.has(x));
      if (comuni.length && (atleti.length >= 2 || !pe.size || !e.persone.size)) return e;
    }
  }
  return null;
}

// ---------------- HTML → Markdown con le foto scaricate ----------------
const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", emDelimiter: "*" });
td.use(gfm);

async function salvaFoto(url, data) {
  try {
    const u = new URL(url);
    let nome = decodeURIComponent(path.basename(u.pathname)).toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
    if (!/\.(jpe?g|png|webp|gif)$/.test(nome)) nome += ".jpg";
    const anno = String(data.getFullYear()), mese = String(data.getMonth() + 1).padStart(2, "0");
    const rel = `${anno}/${mese}/${nome}`;
    const dest = path.join(DIR_FOTO, rel);
    if (!SOLO_VERIFICA) {
      try { await fs.access(dest); } catch {
        const buf = DIR_PROVA ? Buffer.from("prova") : await scarica(url, { tipo: "buffer" });
        if (buf.length > 20 * 1024 * 1024) throw new Error("foto troppo grande");
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.writeFile(dest, buf);
      }
    }
    return `/uploads/giornali/${rel}`;
  } catch (e) { log(`   ! foto non scaricata (${url}): ${e.message}`); return null; }
}

async function inMarkdown(html, base, data, copertinaOriginale) {
  const dom = new JSDOM(`<body>${html}</body>`);
  const doc = dom.window.document;
  doc.querySelectorAll("script,style,iframe,ins,noscript,form,button,[class*=addtoany],[class*=share],[class*=sharedaddy],[class*=jp-relatedposts],[class*=related],.pagenav,.pager").forEach((e) => e.remove());
  doc.querySelectorAll("img[src*=easyopengraph]").forEach((e) => e.remove());
  // la foto di copertina non va ripetuta nel testo
  for (const img of [...doc.querySelectorAll("img")]) {
    const src = img.getAttribute("src") || "";
    if (!src) { img.remove(); continue; }
    const abs = new URL(src, base).href;
    if (copertinaOriginale && abs.split("?")[0].replace(/-\d+x\d+(?=\.\w+$)/, "") === copertinaOriginale.split("?")[0].replace(/-\d+x\d+(?=\.\w+$)/, "")) { img.remove(); continue; }
    const loc = await salvaFoto(abs.replace(/-\d+x\d+(?=\.\w+$)/, ""), data) || (await salvaFoto(abs, data));
    if (!loc) { img.remove(); continue; }
    for (const a of [...img.attributes]) if (!["alt"].includes(a.name)) img.removeAttribute(a.name);
    img.setAttribute("src", loc);
    img.setAttribute("alt", (img.getAttribute("alt") || "").replace(/\s+/g, " ").trim());
  }
  // i link alle foto diventano solo foto; i link relativi diventano completi
  doc.querySelectorAll("a").forEach((a) => {
    const href = a.getAttribute("href") || "";
    if (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(href) || !href) { a.replaceWith(...a.childNodes); return; }
    try { a.setAttribute("href", new URL(href, base).href); } catch {}
  });
  let md = td.turndown(doc.body.innerHTML);
  md = md.replace(/^\*{0,2}[A-ZÀ-Ý'’ ]{3,}\*{0,2}\s*[-–—]\s*\*{0,2}\s*/u, ""); // dateline "VOGHERA –" all'inizio
  md = md.replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return md;
}

// ---------------- Fonte 1: Vogheranews ----------------
async function daVogheranews() {
  const dopo = `${IMPORTA_DAL}T00:00:00`;
  const url = `https://www.vogheranews.it/wp/wp-json/wp/v2/posts?search=iriense&per_page=40&orderby=date&order=desc&after=${dopo}&_fields=id,date,link,title,content,featured_media`;
  const posts = JSON.parse(await scarica(url));
  const out = [];
  for (const p of posts) {
    out.push({
      fonte: "Vogheranews",
      url: p.link,
      data: new Date(p.date),
      titoloOriginale: decodifica(p.title.rendered),
      html: p.content.rendered,
      base: p.link,
      copertina: async () => {
        if (!p.featured_media) return null;
        try { const m = JSON.parse(await scarica(`https://www.vogheranews.it/wp/wp-json/wp/v2/media/${p.featured_media}?_fields=source_url`)); return m.source_url || null; }
        catch { return null; }
      },
    });
  }
  return out;
}

// ---------------- Fonte 2: VogheraSeiTu ----------------
const MESI = { gennaio: 0, febbraio: 1, marzo: 2, aprile: 3, maggio: 4, giugno: 5, luglio: 6, agosto: 7, settembre: 8, ottobre: 9, novembre: 10, dicembre: 11 };
function dataItaliana(s) {
  const m = /(\d{1,2})\s+([a-zà]+)\s+(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/i.exec(s || "");
  if (!m || !(m[2].toLowerCase() in MESI)) return null;
  return new Date(Number(m[3]), MESI[m[2].toLowerCase()], Number(m[1]), Number(m[4] || 12), Number(m[5] || 0));
}

async function daVogheraSeiTu() {
  const base = "http://www.vogheraseitu.it";
  const html = await scarica(`${base}/journal/index.php?option=com_search&searchword=iriense&searchphrase=all&ordering=newest&limit=30`);
  const doc = new JSDOM(html).window.document;
  const out = [];
  for (const dt of doc.querySelectorAll(".result-title")) {
    const a = dt.querySelector("a"); if (!a) continue;
    let creato = null, n = dt.nextElementSibling;
    while (n && !n.classList.contains("result-title")) { if (n.classList.contains("result-created")) creato = dataItaliana(n.textContent); n = n.nextElementSibling; }
    if (creato && creato < new Date(IMPORTA_DAL)) continue;
    const url = new URL(a.getAttribute("href"), base).href;
    out.push({
      fonte: "VogheraSeiTu",
      url,
      data: creato,
      carica: async (art) => {
        const pagina = new JSDOM(await scarica(url)).window.document;
        const box = pagina.querySelector(".item-page");
        if (!box) throw new Error("struttura della pagina cambiata");
        const quando = dataItaliana(box.querySelector(".create, dd.create")?.textContent);
        if (quando) art.data = quando;
        art.titoloOriginale = pagina.querySelector('meta[property="og:title"]')?.getAttribute("content") || box.querySelector("h2")?.textContent || "";
        const og = pagina.querySelector('meta[property="og:image"]')?.getAttribute("content");
        box.querySelectorAll("dd.create,h2,dl.article-info,.article-info,.icons,.btn-group,.pull-right").forEach((e) => e.remove());
        art.html = box.innerHTML;
        art.base = url;
        art.cartellaIriense = /ATLETICA_IRIENSE/i.test(art.html + (og || ""));
        art.copertina = async () => (og && !/easyopengraph/.test(og) ? new URL(og, base).href : null);
      },
    });
  }
  return out;
}

// ---------------- Scrittura ----------------
const dataFM = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

async function scriviArticolo(art) {
  const d = art.data;
  const dir = path.join(DIR_ARTICOLI, String(d.getFullYear()));
  const radice = `${dataFM(d).slice(0, 10)}-${slug(art.titolo) || "articolo"}`;
  let file = path.join(dir, radice + ".md"), i = 2;
  while (true) { try { await fs.access(file); file = path.join(dir, `${radice}-${i++}.md`); } catch { break; } }
  const fm = { title: art.titolo, date: dataFM(d), categorie: art.categorie };
  if (art.copertinaLocale) fm.copertina = art.copertinaLocale;
  fm.fonti = [{ nome: art.fonte, url: art.url }];
  fm.importato = true;
  const testo = `---\n${yaml.dump(fm, { lineWidth: 1000, quotingType: '"', forceQuotes: true }).trim()}\n---\n${art.md}\n`;
  if (!SOLO_VERIFICA) { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(file, testo); }
  return file;
}

async function aggiungiFonte(esistente, art) {
  const fonti = Array.isArray(esistente.dati.fonti) ? esistente.dati.fonti : null;
  if (!fonti || !esistente.dati.importato) return false; // articolo scritto a mano: non si tocca
  if (fonti.some((f) => f.url === art.url || f.nome === art.fonte)) return false;
  fonti.push({ nome: art.fonte, url: art.url });
  esistente.dati.fonti = fonti;
  const testo = `---\n${yaml.dump(esistente.dati, { lineWidth: 1000, quotingType: '"', forceQuotes: true }).trim()}\n---\n${esistente.corpo.replace(/^\n+/, "")}`;
  if (!SOLO_VERIFICA) await fs.writeFile(esistente.file, testo);
  return true;
}

// ---------------- Programma ----------------
async function main() {
  let stato = { visti: {} };
  try { stato = JSON.parse(await fs.readFile(FILE_STATO, "utf8")); } catch {}
  stato.visti ||= {};
  stato.errori ||= {};
  const esistenti = await leggiArticoli();
  const nomi = await nomiNoti({ dirArticoli: DIR_ARTICOLI });
  log(`Articoli del sito per il confronto: ${esistenti.length} · nomi di atleti noti: ${nomi.size}`);

  const candidati = [];
  for (const [nome, fn] of [["Vogheranews", daVogheranews], ["VogheraSeiTu", daVogheraSeiTu]]) {
    try { const c = await fn(); log(`${nome}: ${c.length} articoli trovati con "iriense"`); candidati.push(...c); stato[`ultimoControllo${nome}`] = new Date().toISOString(); }
    catch (e) { log(`! ${nome} non raggiungibile: ${e.message}`); }
  }
  candidati.sort((a, b) => (a.data || 0) - (b.data || 0));

  let nuovi = 0;
  for (const art of candidati) {
    if (stato.visti[art.url]) continue;
    try {
      if (art.carica) await art.carica(art);
      if (!art.data || art.data < new Date(IMPORTA_DAL)) { stato.visti[art.url] = { esito: "vecchio", quando: new Date().toISOString() }; continue; }
      art.titolo = pulisciTitolo(art.titoloOriginale);
      art.testo = decodifica(art.html);
      const v = valuta(art.titoloOriginale, art.testo, { cartellaIriense: art.cartellaIriense, nomiNoti: nomi });
      const segno = v.ok ? "✓" : "✗";
      log(`${segno} [${art.fonte}] ${art.titolo} — ${v.motivo}`);
      if (!v.ok) { stato.visti[art.url] = { esito: "scartato", motivo: v.motivo, titolo: art.titolo, quando: new Date().toISOString() }; continue; }

      const doppio = trovaDoppione(art, esistenti);
      if (doppio) {
        const agg = await aggiungiFonte(doppio, art);
        log(`   = già sul sito: ${path.basename(doppio.file)}${agg ? " (aggiunta la fonte)" : ""}`);
        stato.visti[art.url] = { esito: "doppione", file: doppio.file, titolo: art.titolo, quando: new Date().toISOString() };
        continue;
      }

      const cop = await art.copertina();
      if (cop) art.copertinaLocale = await salvaFoto(cop.replace(/-\d+x\d+(?=\.\w+$)/, ""), art.data) || (await salvaFoto(cop, art.data));
      art.md = await inMarkdown(art.html, art.base, art.data, cop);
      if (art.md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").trim().length < 120) throw new Error("testo troppo corto");
      art.categorie = categorie(art.titolo + " " + art.testo);
      const file = await scriviArticolo(art);
      log(`   + pubblicato: ${file}`);
      riepilogo.push(art.titolo);
      nuovi++;
      stato.visti[art.url] = { esito: "pubblicato", file, titolo: art.titolo, quando: new Date().toISOString() };
      esistenti.push({ file, dati: { title: art.titolo, fonti: [{ nome: art.fonte, url: art.url }], importato: true }, corpo: art.md, data: art.data, titolo: art.titolo, imp: impronta(art.testo), par: parole(art.titolo), chiavi: chiavi(art.titolo), persone: persone(art.testo) });
    } catch (e) {
      stato.errori[art.url] = (stato.errori[art.url] || 0) + 1;
      if (stato.errori[art.url] >= 5) { stato.visti[art.url] = { esito: "errore", motivo: e.message, quando: new Date().toISOString() }; delete stato.errori[art.url]; }
      log(`! [${art.fonte}] ${art.url}: ${e.message} (tentativo ${stato.errori[art.url] || 5} di 5)`);
    }
  }

  if (!SOLO_VERIFICA) {
    await fs.mkdir(path.dirname(FILE_STATO), { recursive: true });
    await fs.writeFile(FILE_STATO, JSON.stringify(stato, null, 1) + "\n");
    await fs.writeFile(path.join(process.env.RUNNER_TEMP || "/tmp", "riepilogo-giornali.txt"), riepilogo.length ? riepilogo.join(" · ").slice(0, 200) : "nessun articolo nuovo");
  }
  log(`Fatto: ${nuovi} articoli nuovi.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
