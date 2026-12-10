// Regole per trasformare i risultati FIDAL degli atleti Iriense nei record sociali del sito.
// Nessuna dipendenza: lo stesso codice gira nel robot (Node) e nelle prove dal browser.
//
// Cosa vale come record (tutto automatico):
// - il risultato è stato ottenuto con la maglia dell'Atletica Iriense (società indicata da FIDAL per quella gara);
// - categoria del giorno della gara, come la scrive FIDAL (EF/EM, RF/RM, CF/CM, AF/AM; J/P/S e Master per gli Assoluti);
// - per gli Assoluti vale qualsiasi età, purché attrezzi e ostacoli siano quelli degli Assoluti;
// - attrezzi e altezze degli ostacoli devono essere quelli ufficiali della categoria;
// - vento oltre +2,0 m/s: non vale (100, 200, ostacoli, lungo, triplo…);
// - fino ai 400 m il cronometraggio manuale vale solo nelle righe "(manuale)";
// - indoor: tabella a parte; strada: mezza, maratona, 10 km, 5 km, 100 km.

export const CATEGORIE = ["Esordienti", "Ragazzi", "Cadetti", "Allievi", "Assoluti", "Indoor"];

export function categoriaRecord(cat) {
  const c = String(cat || "").toUpperCase().trim();
  if (/^E[MF]/.test(c)) return "Esordienti";
  if (/^R[MF]$/.test(c)) return "Ragazzi";
  if (/^C[MF]$/.test(c)) return "Cadetti";
  if (/^A[MF]$/.test(c)) return "Allievi";
  if (/^[JPS][MF]$/.test(c)) return "Assoluti";
  if (/^(S[MF]\d+|M[MF]\d+|T[MF]\d*)$/.test(c)) return "Master";
  return null;
}

// Attrezzi ufficiali (kg per peso/disco/martello, grammi per giavellotto) e ostacoli (cm)
const SPEC = {
  F: {
    Ragazzi: { peso: 2, ostacoli: { 60: 60 } },
    Cadetti: { peso: 3, disco: 1, giavellotto: 400, martello: 3, ostacoli: { 80: 76, 300: 76 }, siepi: { 1200: 76 } },
    Allievi: { peso: 3, disco: 1, giavellotto: 500, martello: 3, ostacoli: { 100: 76, 400: 76 }, siepi: { 2000: 76 } },
    Assoluti: { peso: 4, disco: 1, giavellotto: 600, martello: 4, ostacoli: { 100: 84, 400: 76, 60: 84 }, siepi: { 3000: 76 } },
  },
  M: {
    Ragazzi: { peso: 2, ostacoli: { 60: 60 } },
    Cadetti: { peso: 4, disco: 1.5, giavellotto: 600, martello: 4, ostacoli: { 100: 84, 300: 76 }, siepi: { 1200: 76 } },
    Allievi: { peso: 5, disco: 1.5, giavellotto: 700, martello: 5, ostacoli: { 110: 91, 400: 84 }, siepi: { 2000: 91 } },
    Assoluti: { peso: 7.26, disco: 2, giavellotto: 800, martello: 7.26, ostacoli: { 110: 106, 400: 91, 60: 106 }, siepi: { 3000: 91 } },
  },
};

// Specialità che il robot può aggiungere se nella tabella mancano
const NUOVE = {
  Ragazzi: ["Tetrathlon"],
  Allievi: ["Peso 3 kg", "Peso 5 kg"],
  Assoluti: ["Mezza maratona", "Maratona", "10 km su strada", "5 km su strada", "100 km"],
  Indoor: ["60 m", "200 m", "400 m", "800 m", "1500 m", "3000 m", "60 hs", "Alto", "Asta", "Lungo", "Triplo", "Peso", "Pentathlon", "Eptathlon"],
};

const num = (s) => Number(String(s).replace(",", "."));
const kg = (w) => (Number.isInteger(w) ? String(w) : String(w).replace(".", ","));

// Che cosa è la gara FIDAL: { tipo: 'corsa'|'ostacoli'|'siepi'|'salto'|'lancio'|'prove'|'strada', ... }
export function disciplina(etichetta) {
  const l = String(etichetta || "").toLowerCase().replace(/\s+/g, " ").trim();
  let m;
  if (/maratonina|mezza maratona|half marathon/.test(l)) return { tipo: "strada", nome: "Mezza maratona" };
  if (/^maratona/.test(l)) return { tipo: "strada", nome: "Maratona" };
  if (/strada km ?10|km ?10 strada|10 ?km strada/.test(l)) return { tipo: "strada", nome: "10 km su strada" };
  if (/km ?5 strada|strada km ?5/.test(l)) return { tipo: "strada", nome: "5 km su strada" };
  if (/km ?100/.test(l)) return { tipo: "strada", nome: "100 km" };
  if (/miglio/.test(l)) return { tipo: "corsa", m: 1609, nome: "Miglio" };
  if ((m = /^(\d+) ?hs h ?(\d+)/.exec(l))) return { tipo: "ostacoli", m: +m[1], h: +m[2], nome: `${m[1]} hs` };
  if ((m = /^ostacoli m ?(\d+)/.exec(l))) return { tipo: "ostacoli", m: +m[1], h: null, nome: `${m[1]} hs` };
  if ((m = /^(\d+) siepi h ?(\d+)/.exec(l))) return { tipo: "siepi", m: +m[1], h: +m[2], nome: `${m[1]} m siepi` };
  if ((m = /^(\d+) (piani|metri)$/.exec(l))) return { tipo: "corsa", m: +m[1], nome: `${m[1]} m` };
  if (/salto in alto|^alto/.test(l)) return { tipo: "salto", nome: "Alto", vento: false };
  if (/salto in lungo|^lungo/.test(l)) return { tipo: "salto", nome: "Lungo", vento: true };
  if (/salto triplo|^triplo/.test(l)) return { tipo: "salto", nome: "Triplo", vento: true };
  if (/asta/.test(l)) return { tipo: "salto", nome: "Asta", vento: false };
  if ((m = /^peso\/?(?:sp)? ?kg ?([\d.,]+)/.exec(l))) return { tipo: "lancio", att: "peso", w: Math.round(num(m[1]) * 100) / 100 };
  if ((m = /^disco\/?(?:dt)? ?kg ?([\d.,]+)/.exec(l))) return { tipo: "lancio", att: "disco", w: Math.round(num(m[1]) * 100) / 100 };
  if ((m = /^martello\/?(?:ht)? ?kg ?([\d.,]+)/.exec(l))) return { tipo: "lancio", att: "martello", w: Math.round(num(m[1]) * 100) / 100 };
  if ((m = /^giavellotto\/?(?:jt)? ?gr ?(\d+)/.exec(l))) return { tipo: "lancio", att: "giavellotto", w: +m[1] };
  if (/^vortex/.test(l)) return { tipo: "lancio", att: "vortex", w: null };
  if (/master/.test(l)) return null; // prove multiple Master: attrezzi diversi
  if (/^triathlon/.test(l)) return { tipo: "prove", nome: "Triathlon" };
  if (/^tetrathlon/.test(l)) return { tipo: "prove", nome: "Tetrathlon" };
  if (/^pentathlon/.test(l)) return { tipo: "prove", nome: "Pentathlon" };
  if (/^esathlon/.test(l)) return { tipo: "prove", nome: "Esathlon" };
  if (/^eptathlon/.test(l)) return { tipo: "prove", nome: "Eptathlon" };
  if (/^octathlon|^ottathlon/.test(l)) return { tipo: "prove", nome: "Octathlon" };
  if (/^decathlon/.test(l)) return { tipo: "prove", nome: "Decathlon" };
  return null;
}

export const misura = (d) => (d.tipo === "salto" || d.tipo === "lancio" ? "misura" : d.tipo === "prove" ? "punti" : "tempo");
const conVento = (d) => (d.tipo === "corsa" && d.m <= 200) || (d.tipo === "ostacoli" && d.m <= 110) || (d.tipo === "salto" && d.vento);
const sprint = (d) => (d.tipo === "corsa" || d.tipo === "ostacoli") && d.m <= 400;

// Valore numerico di una prestazione (FIDAL "4:22.11", "1h40:19", "5.62", "2033"; sito "4’22″11", "5,62 m", "1.307 punti")
export function valore(s, tipoMisura) {
  let t = String(s || "").trim();
  if (!t) return null;
  if (tipoMisura === "punti" || /punti/.test(t)) { const v = parseInt(t.replace(/\D/g, ""), 10); return Number.isFinite(v) && v >= 300 ? v : null; }
  if (tipoMisura === "misura" || /\sm$/.test(t)) { const v = num(t.replace(/\s*m$/, "").replace(/[^\d.,]/g, "")); return v > 0 ? v : null; }
  t = t.replace(/h/i, ":").replace(/[’']/g, ":").replace(/[″"]/g, ".").replace(/\.$/, "");
  if (!/^\d+(:\d+)*(\.\d+)?$/.test(t)) return null;
  const p = t.split(":").map(Number);
  const v = p.reduce((a, x) => a * 60 + x, 0);
  return v > 0 ? v : null;
}
const decimali = (s) => { const m = /[.″](\d+)$/.exec(String(s).trim()); return m ? m[1].length : 0; };

export function formatta(fidal, tipoMisura) {
  const t = String(fidal).trim();
  if (tipoMisura === "punti") return `${String(Number(t.replace(/\D/g, ""))).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} punti`;
  if (tipoMisura === "misura") return `${num(t).toFixed(2).replace(".", ",")} m`;
  const [int, dec] = t.replace(/h/i, ":").split(".");
  const p = int.split(":");
  const d = dec ? dec : "";
  if (p.length === 3) return `${+p[0]}h${p[1].padStart(2, "0")}’${p[2].padStart(2, "0")}″${d}`;
  if (p.length === 2) return `${+p[0]}’${p[1].padStart(2, "0")}″${d}`;
  return `${+p[0]}″${d}`;
}

const migliore = (a, b, tipoMisura) => (tipoMisura === "tempo" ? a < b : a > b);

// Nome della riga in tabella per un risultato, oppure null se non vale per quella categoria
function nomeRiga(d, sesso, rc, righe) {
  const spec = SPEC[sesso]?.[rc] || {};
  const c = (n) => righe.has(n) || (NUOVE[rc] || []).includes(n);
  if (d.tipo === "corsa") return c(d.nome) ? d.nome : null;
  if (d.tipo === "strada") return rc === "Assoluti" && c(d.nome) ? d.nome : null;
  if (d.tipo === "salto") return c(d.nome) ? d.nome : null;
  if (d.tipo === "prove") return c(d.nome) ? d.nome : null;
  if (d.tipo === "ostacoli") {
    const hUff = spec.ostacoli?.[d.m];
    if (!hUff || (d.h != null && d.h !== hUff)) return null;
    if (rc === "Indoor") return d.m === 60 ? "60 hs" : null;
    return [...righe].find((n) => !/\(manuale\)/.test(n) && (n === d.nome || n.startsWith(d.nome + " ("))) || (c(d.nome) ? d.nome : null);
  }
  if (d.tipo === "siepi") { const h = spec.siepi?.[d.m]; return h && h === d.h && c(d.nome) ? d.nome : null; }
  if (d.tipo === "lancio") {
    if (d.att === "vortex") return [...righe].find((n) => /^vortex/i.test(n)) || null;
    const uff = spec[d.att];
    const nomeAtt = d.att[0].toUpperCase() + d.att.slice(1);
    const conPeso = d.att === "giavellotto" ? `${nomeAtt} ${d.w} g` : `${nomeAtt} ${kg(d.w)} kg`;
    if (righe.has(conPeso)) return conPeso;
    if (uff == null || d.w !== uff) return null;
    if (righe.has(nomeAtt)) return nomeAtt;
    return c(conPeso) ? conPeso : null;
  }
  return null;
}

// Indoor: valgono tutte le età, ma ostacoli e attrezzi devono essere quelli degli Assoluti
function nomeRigaIndoor(d, sesso, righe) {
  if (d.tipo === "ostacoli") { const h = SPEC[sesso].Assoluti.ostacoli[60]; return d.m === 60 && d.h === h ? "60 hs" : null; }
  if (d.tipo === "lancio") return d.att === "peso" && d.w === SPEC[sesso].Assoluti.peso ? "Peso" : null;
  if (d.tipo === "prove") return (sesso === "M" && d.nome === "Eptathlon") || (sesso === "F" && d.nome === "Pentathlon") ? d.nome : null;
  if (d.tipo === "corsa" || d.tipo === "salto") { const ok = righe.has(d.nome) || NUOVE.Indoor.includes(d.nome); return ok ? d.nome : null; }
  return null;
}

// Da tutti i risultati, il migliore valido per ogni riga della tabella
// risultati: [{ atleta: "Cognome Nome", nascita, sesso, sp, anno, data, tipo, cr, cat, prest, vento, soc, url }]
export function calcolaMigliori(risultati, record) {
  const righe = {};
  for (const r of record) (righe[`${r.sesso}|${r.categoria}`] ||= new Set()).add(r.specialita);
  const best = {};
  const scarti = {};
  const conta = (m) => (scarti[m] = (scarti[m] || 0) + 1);
  for (const r of risultati) {
    if (!/IRIENSE/i.test(r.soc || "")) { conta("altra società"); continue; }
    const d = disciplina(r.sp);
    if (!d) { conta("gara non in tabella"); continue; }
    const tm = misura(d);
    const v = valore(r.prest, tm);
    if (v == null) { conta("prestazione non valida"); continue; }
    if (conVento(d) && r.tipo !== "I") { const w = parseFloat(String(r.vento).replace(",", ".")); if (Number.isFinite(w) && w > 2.0) { conta("vento oltre +2,0"); continue; } }
    const manuale = r.cr === "M" || (sprint(d) && r.cr !== "E" && decimali(r.prest) === 1);
    const rcAtleta = categoriaRecord(r.cat);
    if (!rcAtleta) { conta("categoria sconosciuta"); continue; }
    const mete = [];
    if (r.tipo === "I") mete.push("Indoor");
    else if (d.tipo === "strada") { if (r.tipo === "S" || r.tipo === "O") mete.push("Assoluti"); }
    else { if (rcAtleta !== "Master" && rcAtleta !== "Assoluti") mete.push(rcAtleta); mete.push("Assoluti"); }
    for (const rc of mete) {
      const set = righe[`${r.sesso}|${rc}`] || new Set();
      let nome = rc === "Indoor" ? nomeRigaIndoor(d, r.sesso, set) : nomeRiga(d, r.sesso, rc, set);
      if (!nome) continue;
      if (rc === "Esordienti" && d.tipo === "ostacoli") continue; // ostacoli esordienti: misure diverse negli anni
      if (manuale && sprint(d)) { const nm = `${nome.replace(/ \(.*\)$/, "")} (manuale)`; if (!set.has(nm)) continue; nome = nm; }
      const k = `${r.sesso}|${rc}|${nome}`;
      if (!best[k] || migliore(v, best[k].v, tm)) best[k] = { ...r, v, tm, sesso: r.sesso, categoria: rc, specialita: nome, manuale, sprint: sprint(d) };
    }
  }
  return { best, scarti };
}

// Aggiorna la tabella: aggiunge, completa o migliora i record. Non cancella mai un record storico
// (se un record manuale viene battuto da un tempo elettrico, resta come riga "(manuale)").
export function aggiornaRecord(record, best, oggi = new Date().toISOString().slice(0, 10)) {
  const out = record.map((r) => ({ ...r }));
  const cambi = [];
  for (const b of Object.values(best)) {
    const idx = out.map((r, i) => [r, i]).filter(([r]) => r.sesso === b.sesso && r.categoria === b.categoria && r.specialita === b.specialita).map(([, i]) => i);
    const nuova = {
      sesso: b.sesso, categoria: b.categoria, specialita: b.specialita,
      prestazione: formatta(b.prest, b.tm), atleta: b.atleta, nascita: String(b.nascita || ""), anno: String(b.anno || ""),
      data: b.data || "", fonte: "FIDAL", url: b.url || "",
    };
    if (b.vento && /\d/.test(b.vento) && b.tipo !== "I") nuova.vento = String(b.vento).trim();
    if (!idx.length) {
      // riga nuova, subito dopo l'ultima della stessa categoria (ma prima delle staffette)
      let pos = -1; out.forEach((r, i) => { if (r.sesso === b.sesso && r.categoria === b.categoria && !/^\d\s*[x×]/i.test(r.specialita)) pos = i; });
      if (pos < 0) out.push(nuova); else out.splice(pos + 1, 0, nuova);
      cambi.push({ tipo: "nuova specialità", ...nuova });
      continue;
    }
    const attuale = out[idx[0]];
    if (attuale.atleta === nuova.atleta && attuale.prestazione === nuova.prestazione) {
      // stesso record: completa solo i dati mancanti (link FIDAL, data, anno)
      for (const k of ["url", "data", "anno", "nascita"]) if (!attuale[k] && nuova[k]) attuale[k] = nuova[k];
      continue;
    }
    const vAtt = valore(attuale.prestazione, b.tm);
    if (vAtt == null) { Object.assign(attuale, nuova); delete attuale.note; delete attuale.parziali; cambi.push({ tipo: "record che mancava", ...nuova }); continue; }
    // record storico manuale (decimi) fino ai 400 m: si confronta aggiungendo 0,24 s
    const manualeStorico = b.sprint && !b.manuale && decimali(attuale.prestazione) === 1 && !/\(manuale\)/.test(attuale.specialita);
    const riferimento = manualeStorico ? vAtt + 0.24 : vAtt;
    if (!migliore(b.v, riferimento, b.tm)) continue;
    const vecchio = { ...attuale };
    if (manualeStorico) {
      const nm = `${attuale.specialita} (manuale)`;
      if (!out.some((r) => r.sesso === b.sesso && r.categoria === b.categoria && r.specialita === nm)) {
        const atleti = idx.map((i) => out[i].atleta).filter(Boolean).join(", ");
        out.splice(idx[idx.length - 1] + 1, 0, { ...vecchio, specialita: nm, atleta: atleti, note: "Cronometraggio manuale" });
      }
    }
    for (const i of idx.slice(1).reverse()) out.splice(i, 1); // eventuali pari merito superati
    const tieni = out.findIndex((r) => r === attuale);
    out[tieni] = nuova;
    cambi.push({ tipo: "record migliorato", prima: `${vecchio.prestazione} ${vecchio.atleta} (${vecchio.anno || "?"})`, ...nuova });
  }
  return { record: out, cambi, aggiornato: oggi };
}
