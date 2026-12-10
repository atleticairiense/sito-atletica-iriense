// Nomi degli atleti già noti al sito (dagli articoli e dai record): servono al filtro per capire
// che un titolo come "Rildo Guimaraes alla 10 K di Milano" parla di un atleta dell'Iriense.
import fs from "node:fs/promises";
import path from "node:path";

const NOMI = /\b[A-ZÀ-Ý][a-zà-ÿ']+\s+(?:(?:De|Di|Da|La|Lo|Del|Della|Dal)\s+)?[A-ZÀ-Ý][a-zà-ÿ']+/g;

// Nomi di battesimo comuni (per non scambiare luoghi come "Casorate Primo" per persone)
const BATTESIMO = new Set(`
alberto alessandro alessio alex alfredo andrea angelo antonio arianna aurora beatrice benedetta bianca camilla carla carlo carlotta caterina cecilia celeste chiara christian claudia claudio cristian cristina damiano daniela daniele davide denise diego edoardo elena eleonora elia elisa elisabetta emanuele emma enrico eric erica ettore fabio fabrizio federica federico filippo francesca francesco gabriele gaia giacomo gianluca gianni giorgia giorgio giovanna giovanni giulia giulio giuseppe greta ilaria irene isabella jacopo laura leonardo lisa lorenzo luca lucia ludovica luigi marco margherita maria marianna mario marta martina massimo matilde matteo mattia maurizio michela michele mirko monica nicola nicolò niccolò noemi olivia paola paolo pietro raffaele raffaello rachele riccardo roberta roberto rosanna samuele sara serena silvia simone sofia sonia stefania stefano tea teresa tommaso valentina valerio vanessa veronica vittoria viola agnese alice anna barbara elena fausto marzia alida alessia aldo amilcare ambrogio franco gianfranco piero sergio walter wilma ivano ivan ugo dario rita patrizia ornella cinzia graziano mauro marcello enza giada ginevra asia nina ettore achille tiziano tiziana luana lara livia maddalena miriam nadia noemi oscar pamela rebecca sabrina sabina sandra susanna vera zoe emanuela gloria ilenia isaia kevin manuel mohamed nicole omar samuel thomas william yuri rildo kimberly pablo eduard michael ian sony latifa lina catalin sacha ladi ndeye elian dennis denis cristiano leandro jonathan alexander clara alessandra ambra angela anita carolina diana emily gabriella marika melissa mia nicol rossella simona stella adriano bruno cesare corrado domenico emilio enzo ernesto fabiano flavio fulvio gino giampiero gianmarco gregorio guido igor lino luciano marino nevio ottavio pierluigi raimondo renato renzo rocco romano rosario salvatore silvio valentino vincenzo vittorio giorgio sebastiano alessio federico eleonora arianna milena nadia antonella daniela loredana manuela`.trim().split(/\s+/));

async function* fileMd(dir) {
  let voci = [];
  try { voci = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const v of voci) {
    const p = path.join(dir, v.name);
    if (v.isDirectory()) yield* fileMd(p);
    else if (p.endsWith(".md")) yield p;
  }
}

export async function nomiNoti({ dirArticoli = "src/content/articoli", fileRecord = "src/_data/record.json" } = {}) {
  const conta = new Map();
  for await (const f of fileMd(dirArticoli)) {
    const t = await fs.readFile(f, "utf8");
    const visti = new Set();
    for (const m of t.matchAll(NOMI)) {
      const n = m[0].replace(/\s+/g, " ").toLowerCase();
      if (!BATTESIMO.has(n.split(" ")[0])) continue;
      visti.add(n);
    }
    for (const n of visti) conta.set(n, (conta.get(n) || 0) + 1);
  }
  const out = new Set([...conta].filter(([, c]) => c >= 2).map(([n]) => n));
  try {
    const rec = JSON.parse(await fs.readFile(fileRecord, "utf8"));
    for (const r of rec) {
      const a = String(r.atleta || "");
      if (!a || a.includes(",")) continue;
      const p = a.trim().split(/\s+/);
      if (p.length >= 2) { out.add([p[p.length - 1], ...p.slice(0, -1)].join(" ").toLowerCase()); out.add(a.toLowerCase()); }
    }
  } catch {}
  return out;
}
