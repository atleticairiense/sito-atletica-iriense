// Converte l'esportazione del vecchio sito WordPress (scripts/wordpress/*.json)
// in articoli Markdown dentro src/content/articoli/ANNO/.
// Va eseguito UNA SOLA VOLTA (è già stato fatto): node scripts/importa-wordpress.mjs
import fs from "node:fs";
import path from "node:path";
import * as he from "he";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const posts = JSON.parse(fs.readFileSync(path.join(DIR, "wordpress/posts.json"), "utf8"));
const cats = JSON.parse(fs.readFileSync(path.join(DIR, "wordpress/categories.json"), "utf8"));
const tags = JSON.parse(fs.readFileSync(path.join(DIR, "wordpress/tags.json"), "utf8"));
const catName = Object.fromEntries(cats.map((c) => [c.id, c.name === "uncategorized" ? "Notizie" : c.name]));
const tagName = Object.fromEntries(tags.map((t) => [t.id, he.decode(t.name)]));
const OUT = path.join(DIR, "../src/content/articoli");
const UPL = path.join(DIR, "../src/uploads/wp");

const pageMap = {
  "record": "/record/", "la-storia": "/storia/", "il-gruppo": "/societa/", "contatti": "/contatti/",
  "raggiungici": "/contatti/", "corsi": "/corsi/", "featured-posts": "/corsi/", "blog": "/notizie/",
  "allenamenti": "/allenamenti/", "settore-amatori": "/amatori/", "archivio-foto": "/foto/",
  "regolamento": "/regolamento/", "ai-vostri-posti-prontivia": "/corsi/",
};

function slugify(s) {
  try { s = decodeURIComponent(s); } catch {}
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "articolo";
}
const pad = (n) => String(n).padStart(2, "0");

// mappa vecchi link -> nuovi link
const linkMap = {};
for (const p of posts) {
  const d = new Date(p.date);
  const slug = slugify(p.slug);
  const nuovo = `/notizie/${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${slug}/`;
  const vecchio = p.link.replace(/^https?:\/\/iriense\.wordpress\.com/, "").replace(/\/?$/, "/");
  linkMap[vecchio] = nuovo;
  p._slug = slug; p._url = nuovo;
}

function localUpload(u) {
  const m = u.match(/\/wp-content\/uploads\/([^?#"]+)/) || u.match(/files\.wordpress\.com\/([^?#"]+)/);
  if (!m) return null;
  const rel = decodeURIComponent(m[1]);
  return fs.existsSync(path.join(UPL, rel)) ? `/uploads/wp/${rel}` : null;
}
function rewriteHref(href) {
  if (!href) return href;
  const up = localUpload(href);
  if (up) return up;
  const m = href.match(/^https?:\/\/iriense\.wordpress\.com(\/[^?#]*)?/);
  if (m) {
    let p = (m[1] || "/").replace(/\/?$/, "/");
    if (linkMap[p]) return linkMap[p];
    const seg = p.split("/").filter(Boolean);
    if (seg.length === 1 && pageMap[seg[0]]) return pageMap[seg[0]];
    if (seg[0] === "category" && seg[1]) return `/notizie/categoria/${seg[1] === "uncategorized" ? "notizie" : seg[1]}/`;
    // pagina "allegato" di WordPress: punta all'articolo
    if (seg.length >= 5) { const art = "/" + seg.slice(0, 4).join("/") + "/"; if (linkMap[art]) return linkMap[art]; }
    if (p === "/") return "/";
  }
  return href;
}

const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", emDelimiter: "*", codeBlockStyle: "fenced" });
td.use(gfm);
td.keep(["iframe"]);
td.remove(["script", "style", "noscript", "form", "button"]);
// immagine con didascalia
td.addRule("figura", {
  filter: (n) => (n.nodeName === "FIGURE" || (n.nodeName === "DIV" && /wp-caption/.test(n.getAttribute("class") || ""))) && n.querySelector("img") && !n.querySelector("table"),
  replacement: (content, node) => {
    const imgs = [...node.querySelectorAll("img")];
    const capEl = node.querySelector("figcaption, .wp-caption-text");
    const cap = capEl ? capEl.textContent.replace(/\s+/g, " ").trim() : "";
    const md = imgs.map((img) => `![${(cap || img.getAttribute("alt") || "").replace(/[\[\]]/g, "")}](${img.getAttribute("src")})`).join("\n");
    return `\n\n${md}${cap ? `\n*${cap.replace(/\*/g, "")}*` : ""}\n\n`;
  },
});
td.addRule("img", {
  filter: "img",
  replacement: (c, node) => {
    const src = node.getAttribute("src");
    if (!src) return "";
    return `![${(node.getAttribute("alt") || "").replace(/[\[\]\n]/g, " ").trim()}](${src})`;
  },
});
td.addRule("iframe-youtube", {
  filter: (n) => n.nodeName === "IFRAME",
  replacement: (c, node) => {
    let src = node.getAttribute("src") || "";
    const yt = src.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/);
    if (yt) return `\n\n<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="Video" loading="lazy" allowfullscreen></iframe></div>\n\n`;
    return `\n\n<div class="video"><iframe src="${src}" title="Contenuto incorporato" loading="lazy"></iframe></div>\n\n`;
  },
});

import { JSDOM } from "jsdom";

let n = 0, nImg = 0;
const missingImgs = new Set();
for (const p of posts) {
  const dom = new JSDOM(`<body>${p.content.rendered}</body>`);
  const doc = dom.window.document;
  doc.querySelectorAll(".sharedaddy, .jp-relatedposts, #jp-post-flair, .wpcnt, .wp-block-spacer, script, style, .wp-block-jetpack-slideshow_button-prev, .wp-block-jetpack-slideshow_button-next, .wp-block-jetpack-slideshow_pagination").forEach((e) => e.remove());
  // immagini: percorso locale, niente srcset
  doc.querySelectorAll("img").forEach((img) => {
    let src = img.getAttribute("data-orig-file") || img.getAttribute("src") || "";
    if (src.startsWith("//")) src = "https:" + src;
    const loc = localUpload(src) || localUpload(img.getAttribute("src") || "");
    if (loc) { img.setAttribute("src", loc); nImg++; }
    else if (/wp-content\/uploads|files\.wordpress/.test(src)) { missingImgs.add(src); img.remove(); return; }
    else if (/gravatar|s0\.wp\.com|emailteaser/.test(src)) { img.remove(); return; }
    ["srcset", "sizes", "width", "height", "class", "style", "data-attachment-id", "data-permalink", "data-orig-file", "data-orig-size", "data-comments-opened", "data-image-meta", "data-image-title", "data-image-description", "data-image-caption", "data-medium-file", "data-large-file", "loading", "decoding"].forEach((a) => img.removeAttribute(a));
    // togli il link attorno all'immagine se porta all'immagine stessa o alla pagina allegato
    const a = img.parentElement && img.parentElement.nodeName === "A" ? img.parentElement : null;
    if (a && (/wp-content\/uploads|files\.wordpress|\/attachment\/|iriense\.wordpress\.com\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/[^/]+\/?$/.test(a.getAttribute("href") || "") || localUpload(a.getAttribute("href") || ""))) a.replaceWith(img);
  });
  doc.querySelectorAll("a").forEach((a) => { const h = a.getAttribute("href"); if (h) a.setAttribute("href", rewriteHref(h)); });
  // tabelle: tieni l'HTML pulito (molte hanno celle unite)
  doc.querySelectorAll("table").forEach((t) => {
    t.querySelectorAll("*").forEach((e) => [...e.attributes].forEach((at) => { if (!["colspan", "rowspan"].includes(at.name)) e.removeAttribute(at.name); }));
    t.removeAttribute("class"); t.removeAttribute("style");
  });
  td.keep(["table"]);
  let md = td.turndown(doc.body);
  md = md.replace(/\n{3,}/g, "\n\n").replace(/ /g, " ").replace(/[ \t]+\n/g, "\n").trim();
  // galleria: immagini consecutive su righe separate -> stesso paragrafo
  md = md.replace(/(!\[[^\]]*\]\([^)]+\))\n\n(?=!\[)/g, "$1\n");

  const d = new Date(p.date);
  const title = he.decode(p.title.rendered).replace(/ /g, " ").trim() || "Senza titolo";
  const categorie = (p.categories || []).map((id) => catName[id]).filter(Boolean);
  const etichette = (p.tags || []).map((id) => tagName[id]).filter(Boolean);
  let cover = p.jetpack_featured_media_url ? localUpload(p.jetpack_featured_media_url) : null;
  // se la copertina compare già nel testo come prima immagine, non la ripetiamo
  const fm = [
    "---",
    `title: ${JSON.stringify(title)}`,
    `date: '${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}'`,
    `categorie: ${JSON.stringify(categorie.length ? categorie : ["Notizie"])}`,
  ];
  if (cover) fm.push(`copertina: ${JSON.stringify(cover)}`);
  if (etichette.length) fm.push(`etichette: ${JSON.stringify(etichette)}`);
  fm.push(`vecchio_link: ${JSON.stringify(p.link)}`);
  fm.push("---", "");
  const dir = path.join(OUT, String(d.getFullYear()));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${p._slug}.md`);
  fs.writeFileSync(file, fm.join("\n") + md + "\n");
  n++;
}
fs.writeFileSync(path.join(DIR, "wordpress/mappa-link.json"), JSON.stringify(linkMap, null, 1));
console.log(`Articoli convertiti: ${n} · immagini nel testo: ${nImg} · immagini mancanti: ${missingImgs.size}`);
if (missingImgs.size) console.log([...missingImgs].slice(0, 20).join("\n"));
