// Alleggerisce le foto caricate dal pannello (es. foto da 6 MB del telefono):
// lato lungo massimo 2000 px, compressione di qualità. Gira da solo a ogni pubblicazione.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../src/uploads");
const MAX = 2000;
const SOGLIA = 700 * 1024; // sotto i 700 KB non si tocca nulla
let fatte = 0, risparmiati = 0;

function* files(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(jpe?g|png|webp)$/i.test(e.name)) yield p;
  }
}

for (const file of files(ROOT)) {
  const prima = fs.statSync(file).size;
  if (prima < SOGLIA) continue;
  try {
    const img = sharp(file, { failOn: "none" }).rotate();
    const meta = await img.metadata();
    const ext = path.extname(file).toLowerCase();
    let pipe = img.resize({ width: MAX, height: MAX, fit: "inside", withoutEnlargement: true });
    if (ext === ".png") pipe = meta.hasAlpha ? pipe.png({ compressionLevel: 9, palette: true }) : pipe.png({ compressionLevel: 9 });
    else if (ext === ".webp") pipe = pipe.webp({ quality: 80 });
    else pipe = pipe.jpeg({ quality: 82, mozjpeg: true });
    const buf = await pipe.toBuffer();
    if (buf.length < prima * 0.9) {
      fs.writeFileSync(file, buf);
      fatte++; risparmiati += prima - buf.length;
    }
  } catch (e) {
    console.log("Foto non ottimizzata:", path.relative(ROOT, file), e.message);
  }
}
console.log(`Foto alleggerite: ${fatte} (risparmiati ${(risparmiati / 1048576).toFixed(1)} MB)`);
