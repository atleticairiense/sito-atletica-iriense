/* Atletica Iriense Voghera — interazioni del sito (nessuna libreria esterna) */
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Header: ombra quando si scorre, si nasconde scendendo ---------- */
  const hdr = $("[data-hdr]");
  if (hdr) {
    let lastY = scrollY, ticking = false;
    const onScroll = () => {
      const y = scrollY;
      hdr.classList.toggle("is-scrolled", y > 24);
      const menuOpen = document.body.classList.contains("menu-open");
      if (!menuOpen) hdr.classList.toggle("is-hidden", y > 420 && y > lastY + 4);
      if (y < lastY - 4) hdr.classList.remove("is-hidden");
      lastY = y; ticking = false;
    };
    addEventListener("scroll", () => { if (!ticking) { requestAnimationFrame(onScroll); ticking = true; } }, { passive: true });
    onScroll();
  }

  /* ---------- Menu mobile ---------- */
  const burger = $(".burger"), mmenu = $("#menu-mobile");
  if (burger && mmenu) {
    const close = () => { burger.setAttribute("aria-expanded", "false"); mmenu.hidden = true; mmenu.classList.remove("is-open"); document.body.classList.remove("menu-open"); };
    burger.addEventListener("click", () => {
      const open = burger.getAttribute("aria-expanded") !== "true";
      burger.setAttribute("aria-expanded", String(open));
      mmenu.hidden = !open; document.body.classList.toggle("menu-open", open);
      hdr && hdr.classList.add("is-scrolled");
      requestAnimationFrame(() => mmenu.classList.toggle("is-open", open));
    });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !mmenu.hidden) { close(); burger.focus(); } });
    $$("a", mmenu).forEach((a) => a.addEventListener("click", close));
  }
  /* sottomenu da tastiera / touch */
  $$(".nav__sub-btn").forEach((b) => b.addEventListener("click", () => {
    const li = b.closest(".has-sub"); const open = !li.classList.contains("is-open");
    $$(".has-sub.is-open").forEach((x) => { x.classList.remove("is-open"); $(".nav__sub-btn", x).setAttribute("aria-expanded", "false"); });
    li.classList.toggle("is-open", open); b.setAttribute("aria-expanded", String(open));
  }));
  document.addEventListener("click", (e) => { if (!e.target.closest(".has-sub")) $$(".has-sub.is-open").forEach((x) => x.classList.remove("is-open")); });

  /* ---------- Elementi che si animano quando entrano nello schermo ---------- */
  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
  }, { threshold: 0.35 }) : null;
  $$("[data-photofinish]").forEach((el) => (io ? io.observe(el) : el.classList.add("is-in")));

  /* ---------- Trova il corso ---------- */
  $$("[data-finder]").forEach((box) => {
    const cards = $$(".course", box);
    const show = (val) => {
      let y = val === "prima" ? 0 : Number(val);
      cards.forEach((c) => {
        const ok = y >= Number(c.dataset.da) && y <= Number(c.dataset.a);
        if (ok && c.hidden) { c.hidden = false; c.classList.remove("is-in"); void c.offsetWidth; c.classList.add("is-in"); }
        else if (!ok) c.hidden = true;
      });
    };
    box.addEventListener("change", (e) => { if (e.target.name === "anno") show(e.target.value); });
    const checked = $("input[name=anno]:checked", box); if (checked) show(checked.value);
  });

  /* ---------- Orari estate / inverno ---------- */
  $$("[data-schedule]").forEach((s) => {
    const toMin = (t) => { const [h, m] = t.split(/[.:]/).map(Number); return h * 60 + (m || 0); };
    const DAY0 = 14 * 60, SPAN = 6 * 60; // scala 14–20
    const paint = (season) => {
      s.classList.toggle("is-winter", season === "inverno");
      $$("[data-season]", s).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.season === season)));
      const days = $(".schedule__days", s); const txt = days.dataset[season]; const [a, b] = txt.split(/[–-]/).map((x) => x.trim());
      const lbl = $("[data-schedule-time]", s); if (lbl) lbl.textContent = txt;
      $$(".schedule__bar", s).forEach((bar) => {
        const el = $("b", bar);
        el.style.setProperty("--x", ((toMin(a) - DAY0) / SPAN) * 100 + "%");
        el.style.setProperty("--w", ((toMin(b) - toMin(a)) / SPAN) * 100 + "%");
      });
    };
    s.addEventListener("click", (e) => { const b = e.target.closest("[data-season]"); if (b) paint(b.dataset.season); });
    const m = new Date().getMonth(); paint(m >= 10 || m <= 1 ? "inverno" : "estate");
  });

  /* ---------- Record sociali ---------- */
  const tables = $("[data-rec-tables]");
  if (tables) {
    const tools = $("[data-rec-tools]");
    const groups = $$(".rec-group", tables);
    const q = $("[data-rec-q]", tools);
    let sesso = "F", cat = "tutte";
    try { const saved = JSON.parse(localStorage.getItem("iriense-record") || "{}"); if (saved.sesso) sesso = saved.sesso; if (saved.cat) cat = saved.cat; } catch {}
    const apply = () => {
      const term = (q.value || "").trim().toLowerCase();
      let visible = 0;
      $$("[data-sesso]", tools).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sesso === sesso)));
      $$("[data-cat]", tools).forEach((b) => { b.setAttribute("aria-pressed", String(b.dataset.cat === cat)); if (b.dataset.f) b.textContent = sesso === "F" ? b.dataset.f : b.dataset.m; });
      groups.forEach((g) => {
        const show = g.dataset.sesso === sesso && (cat === "tutte" || g.dataset.cat === cat);
        let rows = 0;
        $$("tbody tr", g).forEach((tr) => { const ok = !term || tr.dataset.q.includes(term); tr.hidden = !ok; if (ok) rows++; });
        g.hidden = !show || rows === 0;
        if (!g.hidden) visible++;
      });
      $("[data-rec-empty]", tables).hidden = visible > 0;
      try { localStorage.setItem("iriense-record", JSON.stringify({ sesso, cat })); } catch {}
    };
    tools.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.sesso) sesso = b.dataset.sesso;
      if (b.dataset.cat) cat = b.dataset.cat;
      apply();
      const first = groups.find((g) => !g.hidden);
      if (first && b.dataset.cat && cat !== "tutte") { first.classList.remove("is-flash"); void first.offsetWidth; first.classList.add("is-flash"); }
    });
    q.addEventListener("input", apply);
    apply();

    /* curiosità calcolate dai dati */
    const box = $("[data-rec-highlights]");
    const data = JSON.parse($("#record-data").textContent).filter((r) => r.prestazione && r.anno);
    if (box && data.length) {
      const year = new Date().getFullYear();
      const oldest = [...data].sort((a, b) => a.anno - b.anno)[0];
      const quando = (r) => (r.data ? r.data.split("/").reverse().join("") : `${r.anno}0000`);
      const newest = [...data].sort((a, b) => quando(b).localeCompare(quando(a)))[0];
      const counts = {};
      data.filter((r) => !r.atleta.includes(",")).forEach((r) => { counts[r.atleta] = (counts[r.atleta] || 0) + 1; });
      const [topName, topN] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      const lbl = (r) => `${r.specialita} ${r.categoria === "Assoluti" ? (r.sesso === "F" ? "assolute" : "assoluti") : r.categoria.toLowerCase()}`;
      const card = (k, v, d) => { const el = document.createElement("div"); el.className = "rec-hl"; el.innerHTML = `<p class="rec-hl__k"></p><p class="rec-hl__v"></p><p class="rec-hl__d"></p>`; el.children[0].textContent = k; el.children[1].textContent = v; el.children[2].textContent = d; return el; };
      box.append(
        card("Il più longevo", oldest.prestazione, `${oldest.atleta}, ${lbl(oldest)}: resiste dal ${oldest.anno}, da ${year - oldest.anno} anni`),
        card("Il più recente", newest.prestazione, `${newest.atleta}, ${lbl(newest)} (${newest.anno})`),
        card("Più record", `${topN} record`, `${topName} detiene il maggior numero di record nelle varie categorie`)
      );
    }
  }

  /* ---------- Calcola la categoria FIDAL ---------- */
  $$("[data-calc]").forEach((c) => {
    const season = Number(c.dataset.anno);
    const input = $("[data-calc-input]", c), out = $("[data-calc-cat]", c), det = $("[data-calc-det]", c), link = $("[data-calc-link]", c);
    const CATS = [[4, 5, "Esordienti 4"], [6, 7, "Esordienti 6"], [8, 9, "Esordienti 8"], [10, 11, "Esordienti 10"], [12, 13, "Ragazzi / Ragazze"], [14, 15, "Cadetti / Cadette"], [16, 17, "Allievi / Allieve"], [18, 19, "Juniores"], [20, 22, "Promesse"], [23, 34, "Seniores"]];
    const calc = () => {
      const y = Number(input.value); const age = season - y;
      link.textContent = "";
      if (!y || y < 1900 || y > season) { out.textContent = "—"; det.textContent = "Inserisci un anno valido"; return; }
      let name, range;
      if (age < 4) { name = "Ancora troppo presto"; range = `${age} anni nel ${season}`; }
      else if (age >= 35) { const band = Math.min(95, Math.floor(age / 5) * 5); name = `Master ${band}`; range = `SM${band} / SF${band} · ${age} anni nel ${season}`; }
      else { const c2 = CATS.find(([a, b]) => age >= a && age <= b); name = c2[2]; range = `${c2[0]}–${c2[1]} anni · stagione ${season}`; }
      out.textContent = name; det.textContent = range;
      if (age >= 3 && age <= 14) link.innerHTML = `<a href="/corsi/#trova">Vedi il corso per i nati nel ${y} →</a>`;
      else if (age >= 15 && age < 35) link.innerHTML = `<a href="/allenamenti/">Orari del settore agonistico →</a>`;
      else if (age >= 35) link.innerHTML = `<a href="/amatori/">Scopri il gruppo amatori →</a>`;
    };
    input.addEventListener("input", calc); calc();
  });

  /* ---------- Schede (specialità) ---------- */
  $$("[data-tabs]").forEach((t) => {
    const tabs = $$("[role=tab]", t);
    const select = (tab) => {
      tabs.forEach((x) => { const on = x === tab; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; $("#" + x.getAttribute("aria-controls")).hidden = !on; });
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => select(tab));
      tab.addEventListener("keydown", (e) => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); select(n); }
      });
    });
  });

  /* ---------- Storia: il corridore scende lungo la corsia ---------- */
  const lane = $("[data-lane]");
  if (lane) {
    const runner = $("[data-runner]", lane), track = $(".lane__track", lane);
    const chapters = $$("[data-chapter]"), marks = $$("[data-mark]", lane);
    const wrap = $(".history__chapters");
    const update = () => {
      const r = wrap.getBoundingClientRect(); const vh = innerHeight;
      const p = Math.min(1, Math.max(0, (vh * 0.4 - r.top) / (r.height - vh * 0.4)));
      runner.style.transform = `translateY(${p * track.clientHeight}px)`;
      let active = 0;
      chapters.forEach((c, i) => { if (c.getBoundingClientRect().top < vh * 0.5) active = i; });
      marks.forEach((m, i) => m.classList.toggle("is-active", i === active));
    };
    let tk = false;
    addEventListener("scroll", () => { if (!tk) { requestAnimationFrame(() => { update(); tk = false; }); tk = true; } }, { passive: true });
    addEventListener("resize", update); update();
  }

  /* ---------- Galleria a schermo intero ---------- */
  const lb = $("[data-lb]");
  if (lb && typeof lb.showModal === "function") {
    const img = $("[data-lb-img]", lb), cap = $("[data-lb-cap]", lb), count = $("[data-lb-count]", lb);
    let list = [], idx = 0;
    const big = (el) => { const set = el.getAttribute("srcset"); if (!set) return el.currentSrc || el.src; const parts = set.split(",").map((s) => s.trim().split(/\s+/)); return parts[parts.length - 1][0]; };
    const render = () => {
      const el = list[idx]; img.src = big(el); img.alt = el.alt || "";
      const text = el.dataset.caption || el.alt || "";
      cap.textContent = text;
      if (el.dataset.href) { const a = document.createElement("a"); a.href = el.dataset.href; a.textContent = " · Leggi l’articolo"; cap.append(a); }
      count.textContent = list.length > 1 ? `${idx + 1} / ${list.length}` : "";
      $("[data-lb-prev]", lb).hidden = $("[data-lb-next]", lb).hidden = list.length < 2;
    };
    const go = (d) => { idx = (idx + d + list.length) % list.length; render(); };
    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-gallery] img");
      if (!el) return;
      const link = el.closest("a");
      if (link && !link.classList.contains("masonry__item")) return;
      e.preventDefault();
      list = $$("img", el.closest("[data-gallery]")); idx = list.indexOf(el);
      render(); lb.showModal();
    });
    $("[data-lb-close]", lb).addEventListener("click", () => lb.close());
    $("[data-lb-prev]", lb).addEventListener("click", () => go(-1));
    $("[data-lb-next]", lb).addEventListener("click", () => go(1));
    lb.addEventListener("click", (e) => { if (e.target === lb || e.target.classList.contains("lb__fig")) lb.close(); });
    lb.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); });
    let x0 = null;
    lb.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); x0 = null; });
  }

  /* ---------- Copia link ---------- */
  $$("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    const label = $("[data-copy-label]", b);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: document.title, url: b.dataset.copy }); return; }
      await navigator.clipboard.writeText(b.dataset.copy); label.textContent = "Link copiato!";
    } catch { label.textContent = b.dataset.copy; }
    setTimeout(() => (label.textContent = "Copia link"), 2400);
  }));

  /* ---------- Ricerca negli articoli (Pagefind, caricato solo quando serve) ---------- */
  $$("[data-search]").forEach((box) => {
    const input = $("[data-search-input]", box), res = $("[data-search-results]", box);
    let pf = null, timer = null;
    const base = (document.querySelector("link[rel=stylesheet][href*='assets/css/main.css']")?.href || location.origin + "/assets/").split("assets/css/")[0];
    const load = async () => { if (!pf) { pf = await import(base + "pagefind/pagefind.js"); await pf.options({ excerptLength: 22 }); pf.init(); } return pf; };
    const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const search = async () => {
      const term = input.value.trim();
      if (term.length < 2) { res.innerHTML = ""; return; }
      try {
        const p = await load(); const r = await p.search(term);
        const items = await Promise.all(r.results.slice(0, 8).map((x) => x.data()));
        if (!items.length) { res.innerHTML = `<p class="sr-empty">Nessun articolo trovato per “${esc(term)}”.</p>`; return; }
        res.innerHTML = items.map((d) => `<a class="sr-item" href="${esc(d.url)}">${d.meta.image ? `<img src="${esc(d.meta.image)}" alt="" loading="lazy">` : `<span></span>`}<span><b>${esc(d.meta.title)}</b>${d.meta.data ? `<span>${esc(d.meta.data)}</span>` : ""}<span>${d.excerpt}</span></span></a>`).join("") + (r.results.length > 8 ? `<p class="sr-empty">${r.results.length} risultati: affina la ricerca per vederne meno.</p>` : "");
      } catch (err) { res.innerHTML = `<p class="sr-empty">La ricerca sarà disponibile sul sito pubblicato.</p>`; }
    };
    input.addEventListener("focus", () => { load().catch(() => {}); }, { once: true });
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(search, 180); });
    document.addEventListener("click", (e) => { if (!box.contains(e.target)) res.innerHTML = ""; });
    input.addEventListener("keydown", (e) => { if (e.key === "Escape") { res.innerHTML = ""; input.blur(); } });
  });

  /* ---------- Etichette per le tabelle su telefono ---------- */
  $$("table.stack").forEach((t) => {
    const heads = $$("thead th", t).map((th) => th.textContent.trim());
    $$("tbody tr", t).forEach((tr) => [...tr.children].forEach((cell, i) => { if (!cell.dataset.l) cell.dataset.l = heads[i] || ""; }));
  });
}

/* Avviso dell'anteprima: si chiude con la × */
document.querySelectorAll("[data-chiudi]").forEach((b) => b.addEventListener("click", () => b.closest("[data-avviso]")?.remove()));
