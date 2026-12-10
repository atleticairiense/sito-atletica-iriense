// =====================================================================
//  Atletica Iriense Voghera — configurazione del sito (Eleventy 3)
//  Non serve toccare questo file per scrivere articoli o aggiornare
//  record, corsi ed eventi: si fa tutto dal pannello Pages CMS.
// =====================================================================
import { eleventyImageTransformPlugin } from "@11ty/eleventy-img";
import Image from "@11ty/eleventy-img";
import { feedPlugin } from "@11ty/eleventy-plugin-rss";
import { EleventyHtmlBasePlugin } from "@11ty/eleventy";
import fs from "node:fs";
import path from "node:path";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const MESI_BREVI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];

// Le categorie ufficiali (stesso elenco del pannello). "Notizie" sostituisce "uncategorized".
export const CATEGORIE = {
  "Giovanile": "giovanile",
  "Assoluti": "assoluti",
  "Amatori": "amatori",
  "Gare organizzate": "gare-organizzate",
  "Risultati Campo Giovani": "risultati-campo-giovani",
  "Comunicazioni": "comunicazioni",
  "Seniores": "seniores",
  "Collaborazioni": "collaborazioni",
  "Notizie": "notizie",
};

export default function (eleventyConfig) {
  const isPreview = process.env.ANTEPRIMA === "1";
  const siteJson = JSON.parse(fs.readFileSync("src/_data/site.json", "utf8"));
  const urlSito = (process.env.SITE_URL || siteJson.url).replace(/\/$/, "");
  eleventyConfig.addGlobalData("urlSito", urlSito);
  eleventyConfig.addGlobalData("anteprima", isPreview);

  // ---------- Plugin ----------
  eleventyConfig.addPlugin(EleventyHtmlBasePlugin);

  // Tutte le foto vengono ridimensionate e convertite in WebP in automatico,
  // così il sito resta leggero anche se si caricano foto pesanti dal telefono.
  eleventyConfig.addPlugin(eleventyImageTransformPlugin, {
    extensions: "html",
    formats: ["webp"],
    widths: [480, 960, 1600],
    outputDir: isPreview ? "./_anteprima/img/" : "./_site/img/",
    urlPath: "/img/",
    failOnError: false,
    sharpOptions: { animated: false },
    sharpWebpOptions: { quality: 74, effort: 3 },
    filenameFormat: (id, src, width, format) => {
      const base = path.basename(src, path.extname(src)).replace(/[^a-z0-9-_]/gi, "-").toLowerCase().slice(0, 60);
      return `${base}-${id}-${width}.${format}`;
    },
    htmlOptions: {
      imgAttributes: { loading: "lazy", decoding: "async", sizes: "(min-width: 1100px) 1100px, 100vw" },
      fallback: "largest",
    },
  });

  eleventyConfig.addPlugin(feedPlugin, {
    type: "atom",
    outputPath: "/feed.xml",
    collection: { name: "articoli", limit: 30 },
    metadata: {
      language: "it",
      title: "Atletica Iriense Voghera — Notizie",
      subtitle: "Risultati, gare e novità dell'Atletica Iriense Voghera",
      base: urlSito + "/",
      author: { name: "Atletica Iriense Voghera" },
    },
  });

  // ---------- File copiati così come sono ----------
  eleventyConfig.addPassthroughCopy({ "src/assets/fonts": "assets/fonts" });
  eleventyConfig.addPassthroughCopy({ "src/assets/css": "assets/css" });
  eleventyConfig.addPassthroughCopy({ "src/assets/js": "assets/js" });
  eleventyConfig.addPassthroughCopy({ "src/assets/img/static": "assets/img" });
  eleventyConfig.addPassthroughCopy({ "src/assets/favicon": "/" });
  eleventyConfig.addPassthroughCopy({ "src/_headers": "_headers" });
  eleventyConfig.addPassthroughCopy("src/uploads/**/*.{pdf,PDF,doc,docx,xls,xlsx,ppt,pptx,zip}");
    eleventyConfig.addWatchTarget("src/assets/");

  // ---------- Collezioni ----------
  // Nell'anteprima dimostrativa si usano solo gli articoli più recenti
  const LIMITE_ANTEPRIMA = new Date("2026-08-01");
  const tuttiGliArticoli = (api) => api.getFilteredByGlob("src/content/articoli/**/*.md").filter((p) => !p.data.bozza && (!isPreview || p.date >= LIMITE_ANTEPRIMA));
  eleventyConfig.addCollection("articoli", (api) =>
    tuttiGliArticoli(api).sort((a, b) => b.date - a.date)
  );
  eleventyConfig.addCollection("inEvidenza", (api) =>
    tuttiGliArticoli(api).filter((p) => p.data.in_evidenza).sort((a, b) => b.date - a.date)
  );
  eleventyConfig.addCollection("albo", (api) =>
    tuttiGliArticoli(api).filter((p) => p.data.in_albo).sort((a, b) => b.date - a.date)
  );
  // Pagine di categoria con paginazione (24 articoli per pagina)
  eleventyConfig.addCollection("pagineCategorie", (api) => {
    const posts = tuttiGliArticoli(api).sort((a, b) => b.date - a.date);
    const out = [];
    for (const [nome, slug] of Object.entries(CATEGORIE)) {
      const lista = posts.filter((p) => catsOf(p.data).includes(nome));
      const per = 24;
      const pagine = Math.max(1, Math.ceil(lista.length / per));
      for (let i = 0; i < pagine; i++) {
        out.push({ nome, slug, pagina: i + 1, pagine, totale: lista.length, articoli: lista.slice(i * per, (i + 1) * per) });
      }
    }
    return out;
  });
  eleventyConfig.addCollection("anni", (api) => {
    const posts = tuttiGliArticoli(api);
    const anni = {};
    for (const p of posts) { const y = p.date.getFullYear(); (anni[y] ||= []).push(p); }
    return Object.entries(anni).map(([anno, lista]) => ({ anno: Number(anno), articoli: lista.sort((a, b) => b.date - a.date) })).sort((a, b) => b.anno - a.anno);
  });

  // ---------- Filtri ----------
  function catsOf(data) {
    let c = data.categorie || [];
    if (typeof c === "string") c = [c];
    c = c.filter(Boolean).map((x) => (x === "uncategorized" ? "Notizie" : x));
    return c.length ? c : ["Notizie"];
  }
  eleventyConfig.addFilter("categorie", (data) => catsOf(data));
  eleventyConfig.addFilter("catSlug", (nome) => CATEGORIE[nome] || String(nome).toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  eleventyConfig.addGlobalData("elencoCategorie", Object.keys(CATEGORIE));

  eleventyConfig.addFilter("dataIt", (d) => { d = new Date(d); return `${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`; });
  eleventyConfig.addFilter("dataBreve", (d) => { d = new Date(d); return `${d.getDate()} ${MESI_BREVI[d.getMonth()]} ${d.getFullYear()}`; });
  eleventyConfig.addFilter("giorno", (d) => String(new Date(d).getDate()).padStart(2, "0"));
  eleventyConfig.addFilter("meseBreve", (d) => MESI_BREVI[new Date(d).getMonth()]);
  eleventyConfig.addFilter("anno", (d) => new Date(d).getFullYear());
  eleventyConfig.addFilter("isoDate", (d) => new Date(d).toISOString());
  eleventyConfig.addFilter("ymd", (d) => new Date(d).toISOString().slice(0, 10));
  eleventyConfig.addFilter("permalinkData", (d) => { d = new Date(d); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`; });
  // filtra un elenco: elenco | dove("campo", valore)
  eleventyConfig.addFilter("dove", (arr, key, val) => (arr || []).filter((x) => x && x[key] === val));
  eleventyConfig.addFilter("conPrestazione", (arr) => (arr || []).filter((x) => x.prestazione));
  eleventyConfig.addFilter("min", (arr) => Math.min(...arr));
  eleventyConfig.addFilter("limit", (arr, n) => (arr || []).slice(0, n));
  eleventyConfig.addFilter("skip", (arr, n) => (arr || []).slice(n));
  eleventyConfig.addFilter("json", (v) => JSON.stringify(v));
  eleventyConfig.addFilter("striptags", (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  eleventyConfig.addFilter("riassunto", (post, n = 180) => {
    if (post.data && post.data.riassunto) return post.data.riassunto;
    const raw = (post.rawInput || "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/<[^>]+>/g, " ").replace(/[#*_>`|\[\]]/g, "").replace(/\(https?:[^)]+\)/g, "").replace(/\s+/g, " ").trim();
    return raw.length > n ? raw.slice(0, n).replace(/\s\S*$/, "") + "…" : raw;
  });
  // Prima immagine dell'articolo (se manca la copertina)
  eleventyConfig.addFilter("copertina", (post) => {
    if (post.data && post.data.copertina) return post.data.copertina;
    const m = (post.rawInput || "").match(/!\[[^\]]*\]\(([^)\s]+)/) || (post.rawInput || "").match(/<img[^>]+src="([^"]+)"/);
    return m ? m[1] : null;
  });
  eleventyConfig.addFilter("tutteLeFoto", (post) => {
    const out = [];
    if (post.data && post.data.copertina) out.push(post.data.copertina);
    const raw = post.rawInput || "";
    for (const m of raw.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) out.push(m[1]);
    for (const m of raw.matchAll(/<img[^>]+src="([^"]+)"/g)) out.push(m[1]);
    for (const g of (post.data && post.data.galleria) || []) out.push(g);
    return [...new Set(out)].filter((s) => s.startsWith("/uploads/"));
  });
  eleventyConfig.addFilter("tempoLettura", (post) => {
    const w = (post.rawInput || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(w / 200));
  });
  eleventyConfig.addFilter("esiste", (src) => !!src && fs.existsSync(path.join("src", src)));
  eleventyConfig.addFilter("correlati", (posts, current, n = 3) => {
    const cats = catsOf(current.data);
    return posts.filter((p) => p.url !== current.url && catsOf(p.data).some((c) => cats.includes(c) && c !== "Notizie")).slice(0, n);
  });

  // Immagine per anteprime social (Facebook / WhatsApp): JPEG 1200px
  eleventyConfig.addAsyncShortcode("ogImage", async (src) => {
    try {
      if (!src || !fs.existsSync(path.join("src", src))) return "/assets/img/og-default.jpg";
      const meta = await Image(path.join("src", src), { widths: [1200], formats: ["jpeg"], outputDir: isPreview ? "./_anteprima/img/og/" : "./_site/img/og/", urlPath: "/img/og/", sharpJpegOptions: { quality: 78 } });
      return meta.jpeg[0].url;
    } catch (e) { return "/assets/img/og-default.jpg"; }
  });

  // Dati strutturati per Google (società sportiva + articoli)
  eleventyConfig.addShortcode("schemaJson", (site, base, page, title, date, copertina, layout) => {
    site = { ...site, url: base };
    const club = {
      "@type": "SportsClub",
      "@id": site.url + "/#societa",
      name: site.ragioneSociale,
      alternateName: [site.nome, "Iriense Voghera", "Atletica Voghera"],
      sport: "Atletica leggera",
      url: site.url + "/",
      logo: site.url + "/assets/img/logo-iriense.png",
      email: site.email,
      telephone: "+39 " + site.telefono,
      foundingDate: String(site.fondazioneFederale),
      address: { "@type": "PostalAddress", streetAddress: site.indirizzo.via, postalCode: site.indirizzo.cap, addressLocality: site.indirizzo.citta, addressRegion: site.indirizzo.provincia, addressCountry: "IT" },
      geo: { "@type": "GeoCoordinates", latitude: site.indirizzo.lat, longitude: site.indirizzo.lng },
      sameAs: [site.social.facebook, site.social.instagram, site.fidal.pagina],
    };
    const graph = [club];
    if (page.url === "/") {
      // Aiuta Google a mostrare il nome giusto del sito nei risultati
      graph.push({
        "@type": "WebSite",
        "@id": site.url + "/#sito",
        name: site.nome,
        alternateName: [site.ragioneSociale, "Iriense Voghera", "Atletica Iriense"],
        url: site.url + "/",
        inLanguage: "it-IT",
        publisher: { "@id": site.url + "/#societa" },
      });
    }
    if (layout === "layouts/articolo.njk") {
      graph.push({
        "@type": "NewsArticle",
        headline: title,
        datePublished: new Date(date).toISOString(),
        image: copertina ? [site.url + copertina] : undefined,
        mainEntityOfPage: site.url + page.url,
        publisher: { "@id": site.url + "/#societa" },
        author: { "@id": site.url + "/#societa" },
      });
    }
    return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  });

  // ---------- Markdown ----------
  eleventyConfig.amendLibrary("md", (md) => {
    md.set({ html: true, linkify: true, typographer: true, breaks: false });
    // I link esterni si aprono in una nuova scheda
    const def = md.renderer.rules.link_open || ((t, i, o, e, s) => s.renderToken(t, i, o));
    md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
      const href = tokens[idx].attrGet("href") || "";
      if (/^https?:\/\//.test(href)) { tokens[idx].attrSet("target", "_blank"); tokens[idx].attrSet("rel", "noopener"); }
      return def(tokens, idx, opts, env, self);
    };
  });

  // I link che puntano direttamente a una foto caricata diventano testo normale
  // (la foto è già mostrata nella pagina, ottimizzata).
  eleventyConfig.addTransform("link-a-foto", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html")) return content;
    return content.replace(/<a [^>]*href="\/uploads\/[^"]+\.(?:jpe?g|png|webp|gif)"[^>]*>([\s\S]*?)<\/a>/gi, "$1");
  });

  // ---------- Anteprima (solo per la versione dimostrativa) ----------
  // Nell'anteprima i link puntano a ".../index.html" per funzionare ovunque.
  if (isPreview) {
    eleventyConfig.addTransform("anteprima-link-relativi", function (content) {
      if (!(this.page.outputPath || "").endsWith(".html")) return content;
      const depth = this.page.url.split("/").filter(Boolean).length - (this.page.url.endsWith("/") ? 0 : 1);
      const up = depth > 0 ? "../".repeat(depth) : "./";
      return content.replace(/(href|src|srcset|content|data-src|action)="\/(?!\/)([^"]*)"/g, (m, attr, rest) => {
        if (attr === "content" && !/\.(jpg|png|webp)/.test(rest)) return m;
        let v = rest;
        if (attr === "href" && (v === "" || v.endsWith("/") || /\/(#|\?)/.test(v))) v = v.replace(/(^|\/)(#|\?|$)/, (mm, a, b) => `${a}index.html${b}`);
        if (attr === "srcset") v = v.replace(/,\s*\//g, `, ${up}`);
        return `${attr}="${up}${v}"`;
      }).replace(/srcset="([^"]*)"/g, (m, set) => `srcset="${set.replace(/(^|,\s*)\/(?!\/)/g, `$1${up}`)}"`);
    });
  }

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    templateFormats: ["njk", "md", "html", "11ty.js"],
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
  };
}
