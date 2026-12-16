"use strict";

/* =============================================
   KAMEL BELMOUSSA — app.js
   Portfolio v4 — navigation, thème, veille, contact
============================================= */

/* ========== Helpers ========== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Échappe le texte venant des flux RSS avant de l'injecter dans le HTML
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
function safeUrl(u) {
  try {
    const url = new URL(u);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return FEEDS.some(feed => new URL(feed.url).hostname.replace(/^www\./,'') === url.hostname.replace(/^www\./,'')) ? url.href : '';
  } catch { return ''; }
}

/* ========== Veille — flux RSS ========== */

const FEEDS = [
  { url: "https://www.cert.ssi.gouv.fr/feed/",                                                theme: "Cybersécurité", source: "CERT-FR (ANSSI)" },
  { url: "https://www.zataz.com/feed/",                                                       theme: "Cybersécurité", source: "Zataz" },
  { url: "https://www.lemondeinformatique.fr/flux-rss/thematique/securite/rss.xml",           theme: "Cybersécurité", source: "Le Monde Informatique" },
  { url: "https://www.lemondeinformatique.fr/flux-rss/thematique/systemes-reseaux/rss.xml",   theme: "Réseau",        source: "Le Monde Informatique" },
  { url: "https://www.lemondeinformatique.fr/flux-rss/thematique/intelligence-artificielle/rss.xml", theme: "IA",      source: "Le Monde Informatique" },
  { url: "https://www.zdnet.fr/feeds/rss/actualites/",                                        theme: "Système",       source: "ZDNet France" },
  { url: "https://www.developpez.com/index/rss",                                              theme: "Système",       source: "Developpez.com" },
];

const VEILLE_CACHE_KEY = "veille-cache-v5";
const VEILLE_CACHE_MS  = 60 * 60 * 1000; // 1 heure
const FETCH_TIMEOUT_MS = 3600;         

const VEILLE_FALLBACK = [
  { theme: "Cybersécurité", source: "CERT-FR (ANSSI)", pubDate: "",
    title: "Bulletins de sécurité du CERT-FR",
    desc: "Le CERT-FR publie régulièrement des bulletins sur les vulnérabilités critiques touchant les SI français.",
    link: "https://www.cert.ssi.gouv.fr/" },
  { theme: "IA", source: "Le Monde Informatique", pubDate: "",
    title: "Intelligence artificielle", desc: "Suivre les usages de l’intelligence artificielle dans les métiers de l’informatique.",
    link: "https://www.lemondeinformatique.fr/" },
  { theme: "Système",       source: "ZDNet France",      pubDate: "",
    title: "Actualités systèmes et IT",
    desc: "Suivi des annonces Microsoft, Linux, cloud et infrastructure.",
    link: "https://www.zdnet.fr/" },
  { theme: "Réseau",        source: "Le Monde Informatique", pubDate: "",
    title: "Actualités systèmes & réseaux",
    desc: "Veille sur les équipements, protocoles et architectures réseau utilisés en entreprise.",
    link: "https://www.lemondeinformatique.fr/" },
];

const CORS_PROXIES = [
  (url) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(url),
  (url) => "https://corsproxy.io/?" + encodeURIComponent(url),
  (url) => "https://api.codetabs.com/v1/proxy/?quest=" + encodeURIComponent(url),
];

function cleanHtml(html) {
  if (!html) return "";
  const tmp = document.createElement("template");
  tmp.innerHTML = html;
  const txt = tmp.content.textContent || "";
  return txt.replace(/\s+/g, " ").trim();
}

// fetch + timeout via AbortController
function fetchWithTimeout(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { cache: "no-store", signal: ctrl.signal })
    .finally(() => clearTimeout(timer));
}

async function fetchFeed(feed) {
  for (const proxy of CORS_PROXIES) {
    try {
      const res = await fetchWithTimeout(proxy(feed.url), FETCH_TIMEOUT_MS);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const xmlText = await res.text();
      const xml = new DOMParser().parseFromString(xmlText, "text/xml");
      if (xml.querySelector("parsererror")) throw new Error("XML parse error");

      let items = [...xml.querySelectorAll("item")].map(it => ({
        title: cleanHtml(it.querySelector("title")?.textContent),
        link: (it.querySelector("link")?.textContent || "").trim(),
        pubDate: it.querySelector("pubDate")?.textContent?.trim() || "",
        desc: cleanHtml(it.querySelector("description")?.textContent).slice(0, 220),
        source: feed.source,
        theme: feed.theme,
      }));

      if (items.length === 0) {
        items = [...xml.querySelectorAll("entry")].map(it => ({
          title: cleanHtml(it.querySelector("title")?.textContent),
          link: it.querySelector("link")?.getAttribute("href") || "",
          pubDate: (it.querySelector("updated")?.textContent?.trim() ||
                    it.querySelector("published")?.textContent?.trim() ||
                    ""),
          desc: cleanHtml(it.querySelector("summary")?.textContent || it.querySelector("content")?.textContent).slice(0, 220),
          source: feed.source,
          theme: feed.theme,
        }));
      }
      items = items.filter(item => safeUrl(item.link) && item.title);
      if (items.length) return items;
    } catch (e) {
      console.warn("Proxy KO pour", feed.url, "—", e.message);
    }
  }
  return [];
}

function renderVeille(items) {
  const wrap = $("#veille-list");
  if (!wrap) return;
  if (!items || !items.length) {
    wrap.innerHTML = '<p class="muted">Aucun article pour ce filtre.</p>';
    return;
  }
  wrap.innerHTML = items.map(it => {
    let dateStr = "";
    try {
      const d = new Date(it.pubDate || it.date);
      if (!isNaN(d)) dateStr = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
    } catch (e) {}
    const desc = (it.desc || "").trim();
    const safeTitle = esc(it.title || "Sans titre");
    const theme = esc(it.theme);
    const source = esc(it.source);
    const link = safeUrl(it.link);
    const descHtml = desc ? `<p>${esc(desc)}${desc.length >= 200 ? "…" : ""}</p>` : "<p></p>";

    if (link) {
      return `
        <a class="veille-item" data-theme="${theme}" href="${esc(link)}" target="_blank" rel="noopener">
          <span class="veille-theme">${theme}</span>
          <div class="veille-meta">
            <span class="veille-source">${source}</span>
            <span>${dateStr}</span>
          </div>
          <h3>${safeTitle}</h3>
          ${descHtml}
          <span class="read-more">Lire la source →</span>
        </a>`;
    }
    return `
      <article class="veille-item" data-theme="${theme}">
        <span class="veille-theme">${theme}</span>
        <div class="veille-meta">
          <span class="veille-source">${source}</span>
          <span>${dateStr}</span>
        </div>
        <h3>${safeTitle}</h3>
        ${descHtml}
      </article>`;
  }).join("");
}

let VEILLE_ALL = [];

function filterAndRender(theme) {
  const filtered = theme === "all" ? VEILLE_ALL : VEILLE_ALL.filter(i => i.theme === theme);
  renderVeille(filtered);
}

async function initVeille() {
  const wrap = $("#veille-list");
  if (!wrap) return;

  const info = $("#feed-status");
  const filters = $$(".filter-btn");
  filters.forEach(btn => btn.setAttribute("aria-pressed", String(btn.classList.contains("active"))));
  filters.forEach(btn => {
    btn.addEventListener("click", () => {
      filters.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      filters.forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
      filterAndRender(btn.dataset.theme);
    });
  });

  // 1) Affiche le cache s'il est encore frais
  let hasCache = false;
  try {
    const cached = JSON.parse(localStorage.getItem(VEILLE_CACHE_KEY) || "null");
    if (cached && (Date.now() - cached.ts) < VEILLE_CACHE_MS && cached.items?.length) {
      VEILLE_ALL = cached.items.filter(it => safeUrl(it.link));
      renderVeille(VEILLE_ALL);
      hasCache = VEILLE_ALL.length > 0;
    }
  } catch (e) {}

  if (!hasCache) {
    VEILLE_ALL = VEILLE_FALLBACK;
    renderVeille(VEILLE_ALL);
    info.textContent = "Sources à consulter pendant la mise à jour des articles…";
  }

  if (hasCache) return;
  // 2) Récupère les flux en parallèle
  try {
    const results = await Promise.all(FEEDS.map(fetchFeed));
    let all = results.flat();

    // Dédoublonnage par lien
    const seen = new Set();
    all = all.filter(it => {
      const key = (it.link || it.title || "").toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    all = all.filter(it => it.title && it.title.length > 3);
    all.sort((a, b) => new Date(b.pubDate || 0) - new Date(a.pubDate || 0));

    // Limite par source pour diversifier (max 3 par source)
    const bySource = new Map();
    const diverse = [];
    for (const it of all) {
      const c = bySource.get(it.source) || 0;
      if (c < 3) { diverse.push(it); bySource.set(it.source, c + 1); }
    }
    diverse.sort((a, b) => new Date(b.pubDate || 0) - new Date(a.pubDate || 0));
    if (!diverse.length) {
      info.textContent = hasCache ? "Derniers articles enregistrés. La mise à jour est indisponible." : "Flux indisponibles. Retrouvez les publications directement sur les sites des sources.";
      return;
    }
    VEILLE_ALL = diverse.slice(0, 15);
    for (const source of VEILLE_FALLBACK) {
      if (!VEILLE_ALL.some(item => item.theme === source.theme)) VEILLE_ALL.push(source);
    }
    info.textContent = "";

    const activeBtn = $(".filter-btn.active");
    const activeTheme = activeBtn?.dataset.theme || "all";
    filterAndRender(activeTheme);

    try { localStorage.setItem(VEILLE_CACHE_KEY, JSON.stringify({ ts: Date.now(), items: VEILLE_ALL })); } catch (e) {}
  } catch (e) {
    console.error("Erreur chargement veille:", e);
    if (!VEILLE_ALL.length) {
      VEILLE_ALL = VEILLE_FALLBACK;
      renderVeille(VEILLE_ALL);
    }
  }
}

/* ========== Menu mobile ========== */
function initNav() {
  const btn = $("#nav-toggle");
  if (!btn) return;
  const setOpen = (open) => {
    document.body.classList.toggle("nav-open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  };
  btn.addEventListener("click", () => setOpen(!document.body.classList.contains("nav-open")));
  $$(".site-nav a").forEach(a => a.addEventListener("click", () => setOpen(false)));
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".site-header")) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("nav-open")) {setOpen(false); btn.focus();}
  });
}

/* ========== Thème clair / sombre ========== */
// Sans choix enregistré, on suit le thème du système (géré en CSS).
function initTheme() {
  const btn = $("#theme-toggle");
  if (!btn) return;
  const root = document.documentElement;
  const current = () => root.getAttribute("data-theme") ||
    (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  btn.addEventListener("click", () => {
    const next = current() === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("theme", next); } catch (e) {}
  });
}

/* ========== Lancement ========== */
/* ========== Contact form (mailto submission + validation) ========== */
function initContact() {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const feedback = document.getElementById("cf-feedback");

  let feedbackTimer;
  function showFeedback(type, message) {
    clearTimeout(feedbackTimer);
    feedback.className = "form-feedback " + type;
    feedback.textContent = message;
    feedback.hidden = false;
    feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 6000);
  }

  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = form.elements.namedItem("name").value.trim();
    const email = form.elements.namedItem("email").value.trim();
    const company = form.company.value.trim();
    const subject = form.subject.value.trim();
    const message = form.message.value.trim();

    if (!name || !email || !subject || !message) {
      showFeedback("error", "Merci de remplir tous les champs obligatoires.");
      return;
    }
    if (!validateEmail(email)) {
      showFeedback("error", "L'adresse email ne semble pas valide.");
      return;
    }
    if (message.length < 10) {
      showFeedback("error", "Votre message est un peu court — détaillez un peu plus.");
      return;
    }

    // Build the mailto URL
    const body = [
      message,
      "",
      "—",
      `De : ${name}` + (company ? ` (${company})` : ""),
      `Email : ${email}`
    ].join("\n");

    const mailto = "mailto:belmoussa01510@gmail.com" +
      "?subject=" + encodeURIComponent("[Portfolio] " + subject) +
      "&body=" + encodeURIComponent(body);

    window.location.href = mailto;

    showFeedback("success", "Votre messagerie va s'ouvrir avec le message prérempli. Cliquez sur Envoyer.");
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initVeille();
  initNav();
  initTheme();
  initContact();
});

const scenario = document.getElementById("scenario");
if (scenario) {
  scenario.hidden = false;
  const impact = document.getElementById("impact");
  const baseline = impact.textContent;
  const start = scenario.textContent;
  scenario.addEventListener("click", () => {
    const outage = document.getElementById("network").classList.toggle("outage");
    scenario.textContent = outage ? "Rétablir la base de données" : start;
    impact.textContent = outage
      ? "Base indisponible. Les réservations et le planning sont bloqués. La messagerie reste accessible."
      : baseline;
  });
}

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();
const copyEmail = document.getElementById("copy-email");
if (copyEmail && navigator.clipboard?.writeText) {
  copyEmail.hidden = false;
  let timer;
  copyEmail.addEventListener("click", async () => {
    const feedback = document.querySelector(".copy-feedback");
    const address = document.querySelector(".mail-line a").getAttribute("href").slice(7);
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(address);
      feedback.textContent = "Adresse copiée";
    } catch { feedback.textContent = "Sélectionnez l’adresse pour la copier."; }
    timer = setTimeout(() => feedback.textContent = "", 3500);
  });
}
