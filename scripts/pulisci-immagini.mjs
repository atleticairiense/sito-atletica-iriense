// Cancella dalla cartella _site/img le immagini che nessuna pagina usa più
// (per esempio foto tolte da un articolo). Tiene il sito leggero nel tempo.
import { readdir, readFile, unlink, stat } from "node:fs/promises";
import { join, basename, extname } from "node:path";

const SITO = process.argv[2] || "_site";
const IMG = join(SITO, "img");

async function* file(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* file(p);
    else yield p;
  }
}

try { await stat(IMG); } catch { process.exit(0); }

const usate = new Set();
const testo = new Set([".html", ".xml", ".css", ".js", ".json", ".txt"]);
for await (const p of file(SITO)) {
  if (p.startsWith(IMG) || !testo.has(extname(p))) continue;
  const c = await readFile(p, "utf8");
  for (const m of c.matchAll(/[\w.-]+\.(?:webp|avif|jpe?g|png|gif|svg)/gi)) usate.add(m[0]);
}

let tolte = 0;
for await (const p of file(IMG)) {
  if (!usate.has(basename(p))) { await unlink(p); tolte++; }
}
console.log(`Immagini non più usate tolte: ${tolte}`);
