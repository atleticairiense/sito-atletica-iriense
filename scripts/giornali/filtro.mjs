// Decide se un articolo di giornale parla degli atleti dell'Atletica Iriense Voghera.
// Regole tarate sugli articoli veri di Vogheranews e VogheraSeiTu (dicembre 2026).
// Attenzione: "iriense" da solo vuol dire anche "di Voghera" (città iriense, ospedale iriense…),
// quindi conta solo quando è chiaramente il nome della società.

const IR = "ir(?:i)?ense"; // accetta anche il refuso "Irense"

// La società nominata come tale
const SOCIETA = new RegExp(
  [
    `atletica\\s+${IR}`,
    `(?:del+|al+|dal+|nel+|sul+|per\\s+l|con\\s+l|tra\\s+l)'\\s?${IR}\\b`,
    `portacolori\\s+(?:dell'(?:atletica\\s+)?)?${IR}`,
    `maglia\\s+${IR}`,
    `compagine\\s+${IR}`,
    `\\(${IR}\\)`,
    `\\biriensin[aoie]\\b`,
  ].join("|"),
  "g"
);

// Atleti della società (la prova più forte: l'articolo parla di loro)
const CHI = "atlet[ie]|giovan(?:i|issimi)|senior|master|cadett[ei]|esordienti|ragazz[ei]|allievi|allieve|junior(?:es)?|promesse|runner|mezzofondist[ie]|velocist[ie]|maratonet[ae]|agonisti|portacolori|ostacolist[ie]|saltator[ei]|lanciator[ei]|squadra|staffetta|over\\s+\\d+";
const ATLETI = new RegExp(
  [
    `(?:${CHI})\\s+(?:e\\s+(?:le\\s+)?(?:${CHI})\\s+)?del+'(?:a\\.s\\.d\\.\\s+)?(?:atletica\\s+)?${IR}`,
    `(?:${CHI})\\s+${IR}`,
    `(?:${CHI})\\s+iriensi\\b`,
    `\\(${IR}\\)`,
    `portacolori\\s+(?:dell'(?:atletica\\s+)?)?${IR}`,
    `per\\s+l'(?:atletica\\s+)?${IR}\\s+(?:è|sono|ha|hanno|si)`,
    `in\\s+maglia\\s+${IR}`,
    `\\biriensin[aoie]\\b`,
  ].join("|"),
  "g"
);

// Nome Cognome seguito da "dell'Atletica Iriense" (testo con maiuscole originali)
const NOME_SOCIETA = new RegExp(`\\b[A-ZÀ-Ý][a-zà-ÿ']+\\s+[A-ZÀ-Ý][a-zà-ÿ']+(?:\\s+[A-ZÀ-Ý][a-zà-ÿ']+)?\\s+(?:dell['’]\\s?)(?:Atletica\\s+)?Ir(?:i)?ense`, "g");

// Altre società: se l'articolo parla soprattutto di loro, non è nostro
const ALTRE = /us\s+scalo|run\s+4\s+people|atletica\s+pavese|atl\.\s*pavese|pavese\s+voghera|della\s+pavese\b|\bpavese\s+(?:in\s+evidenza|5°|e\s+iriense)|atletica\s+vigevano|cus\s+pavia|atletica\s+casteggio|atletica\s+broni|gp\s+garlaschese|atletica\s+mortara|running\s+oltrepo|atletica\s+retorbido/g;

// Parole che indicano sport/atletica
const SPORT = /atletic|cross|maratona|mezza|gara|gare|corsa|pista|metri|record|podio|campionat|staffett|meeting|salto|lanci|ostacol|chilometri|\bkm\b|esordienti|cadett|allievi|junior|promesse|master|senior|trail|primat|classifica/;

const pulisci = (s) =>
  String(s || "")
    .replace(/[’`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

// Nomi propri nel titolo (es. "Rildo Guimaraes")
const NOMI_TITOLO = /\b[A-ZÀ-Ý][a-zà-ÿ']+\s+(?:(?:De|Di|Da|La|Lo|Del|Della|Dal)\s+)?[A-ZÀ-Ý][a-zà-ÿ']+/g;

// extra.cartellaIriense: la foto del giornale è nella cartella "ATLETICA_IRIENSE" (VogheraSeiTu)
// extra.nomiNoti: insieme dei nomi degli atleti già presenti negli articoli e nei record del sito
export function valuta(titolo, testo, extra = {}) {
  const T = pulisci(titolo);
  const B = pulisci(testo);
  const t = T.toLowerCase();
  const b = B.toLowerCase();
  const tutto = t + " " + b;

  // nel titolo: il nome della società (forte) oppure solo "iriensi" (che può voler dire "vogheresi")
  const atletiTitolo = t.match(ATLETI) || [];
  const titoloNome = (t.match(SOCIETA) || []).length + atletiTitolo.filter((m) => !/iriensi$/.test(m)).length;
  const titoloDemonimo = atletiTitolo.filter((m) => /iriensi$/.test(m)).length;
  const titoloSocieta = titoloNome + titoloDemonimo;
  const societa = (b.match(SOCIETA) || []).length;
  // "atleti iriensi" da solo non prova nulla (può voler dire "atleti vogheresi"): non si conta
  const atleti = (tutto.match(ATLETI) || []).filter((m) => !/iriensi$/.test(m)).length + (B.match(NOME_SOCIETA) || []).length;
  const altreTitolo = (t.match(ALTRE) || []).length;
  const altre = (tutto.match(ALTRE) || []).length;
  const sport = SPORT.test(tutto);
  const p = { titoloNome, titoloDemonimo, societa, atleti, altre, altreTitolo, sport };

  if (!sport) return { ok: false, motivo: "non parla di sport", p };
  if (titoloSocieta === 0 && societa === 0) return { ok: false, motivo: "l'Atletica Iriense non è nominata (iriense = vogherese)", p };
  if (altreTitolo > 0 && titoloSocieta === 0) return { ok: false, motivo: "il titolo parla di un'altra società", p };
  // Titolo chiaramente sull'Iriense (e su nessun'altra società): basta che il testo la confermi
  if (titoloNome > 0 && altreTitolo === 0 && (atleti >= 1 || societa >= 1)) return { ok: true, motivo: "titolo e testo sull'Atletica Iriense", p };
  if (altre > atleti) return { ok: false, motivo: "parla soprattutto di altre società", p };
  // Titolo con "iriensi": vale solo se il testo nomina espressamente la società
  if (titoloDemonimo > 0 && altreTitolo === 0 && societa >= 1) return { ok: true, motivo: "atleti iriensi dell'Atletica Iriense", p };
  if (atleti >= 2) return { ok: true, motivo: "il testo parla di più atleti dell'Iriense", p };
  const nomi = (T.match(NOMI_TITOLO) || []).filter((n) => extra.nomiNoti && extra.nomiNoti.has(n.toLowerCase()));
  p.nomiNoti = nomi;
  if (nomi.length && atleti >= 1 && altreTitolo === 0) return { ok: true, motivo: `parla di ${nomi.join(", ")}, atleta dell'Iriense`, p };
  if (extra.cartellaIriense && (atleti >= 1 || societa >= 2)) return { ok: true, motivo: "comunicato dell'Atletica Iriense (foto nella cartella della società)", p };
  return { ok: false, motivo: "l'Iriense è solo citata (organizzazione, collaborazione o un nome)", p };
}
