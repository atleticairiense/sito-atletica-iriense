// Impostazioni comuni a tutti gli articoli (non serve modificarle)
import fs from "node:fs";
const pad = (n) => String(n).padStart(2, "0");

export default {
  layout: "layouts/articolo.njk",
  eleventyComputed: {
    permalink: (data) => {
      if (data.bozza) return false;
      if (process.env.ANTEPRIMA === "1" && new Date(data.page.date) < new Date("2026-08-01")) return false;
      const d = new Date(data.page.date);
      return `/notizie/${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}/${data.page.fileSlug}/`;
    },
    description: (data) => data.riassunto || "",
    // Foto per l'anteprima su WhatsApp/Facebook: la copertina o la prima foto del testo
    ogFoto: (data) => {
      if (data.copertina) return data.copertina;
      try {
        const raw = fs.readFileSync(data.page.inputPath, "utf8");
        const m = raw.match(/!\[[^\]]*\]\((\/uploads\/[^)\s]+)/);
        return m ? m[1] : "";
      } catch { return ""; }
    },
  },
};
