// ============================================================================
// Webigo CRM — nucleo: API, formattazione, componenti di interfaccia
// ============================================================================

export const S = { boot: null, cache: {} };   // stato applicativo condiviso

// ------------------------------------------------------------------- dati --
// Niente più server: le stesse rotte /api/... le risponde server.js, che
// lavora sul database salvato nel telefono.
import { richiesta } from "./server.js";
export const ONLINE = false;
export const url = (p) => p;

// Il preventivo si apre dentro l'app (una finestra nuova, sull'iPhone, non
// vedrebbe i dati dell'app installata).
export const linkPreventivo = (id) => `#/preventivo/${id}`;

async function chiedi(p, metodo, corpo) {
  try {
    return await richiesta(p, metodo, corpo);
  } catch (e) {
    console.error(p, e);
    throw new Error(e.message || "Errore");
  }
}
export const api = {
  get: (p) => chiedi(p, "GET"),
  post: (p, corpo) => chiedi(p, "POST", corpo),
};

// ---------------------------------------------------------- formattazione --
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const eur = (n, decimali = 0) => "€ " + (Number(n) || 0)
  .toLocaleString("it-IT", { minimumFractionDigits: decimali, maximumFractionDigits: decimali });

export const numIt = (n) => (Number(n) || 0).toLocaleString("it-IT");

// Il giorno di chi sta guardando lo schermo, non quello di Greenwich.
// Con toISOString() dopo mezzanotte «oggi» restava ieri: l'agenda apriva sul
// giorno sbagliato e le date proposte nei moduli nascevano vecchie di un giorno.
export const giornoLocale = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
  + `-${String(d.getDate()).padStart(2, "0")}`;
export const oggi = () => giornoLocale(new Date());

export const dataIt = (s) => {
  if (!s) return "—";
  const [a, m, g] = String(s).slice(0, 10).split("-");
  return g ? `${g}/${m}/${a}` : s;
};

export const dataBreve = (s) => {
  if (!s) return "—";
  const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
  const [a, m, g] = String(s).slice(0, 10).split("-");
  return `${+g} ${MESI[+m - 1]}${a !== String(new Date().getFullYear()) ? " " + a.slice(2) : ""}`;
};

export const giorni = (s) => Math.round(
  (new Date(String(s).slice(0, 10) + "T12:00") - new Date(oggi() + "T12:00")) / 86400000);

export const quando = (s) => {
  if (!s) return "";
  const g = giorni(s);
  if (g === 0) return "oggi";
  if (g === 1) return "domani";
  if (g === -1) return "ieri";
  if (g < 0) return `${-g} giorni fa`;
  if (g < 30) return `tra ${g} giorni`;
  return dataBreve(s);
};

export const telPulito = (t) => String(t || "").replace(/[^\d+]/g, "");
export const whatsapp = (t) => {
  let n = telPulito(t);
  if (!n || n.length < 6) return null;
  if (n.startsWith("+")) n = n.slice(1);
  if (!n.startsWith("39")) n = "39" + n;
  return "https://wa.me/" + n;
};
export const iniziali = (nome) => String(nome || "?").trim().split(/\s+/)
  .slice(0, 2).map((p) => p[0]).join("").toUpperCase();

// --------------------------------------------------------- link di verifica
// Ricerca Google: mostra la scheda Google Business con sito, telefono,
// orari e recensioni. È il modo più rapido per capire se hanno già un sito.
export const linkGoogle = (nome, comune) =>
  "https://www.google.com/search?hl=it&q=" +
  encodeURIComponent(`${nome} ${comune || ""}`.trim());

// Google Maps: sul telefono apre direttamente l'app sulla scheda dell'attività.
export const linkMaps = (nome, indirizzo, comune) =>
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent([nome, indirizzo, comune].filter(Boolean).join(" "));

// ------------------------------------------------------------- etichette --
const CLASSE_STATO = {
  "Lead": "e-grigio", "Contattato": "e-info", "Qualificato": "e-acc",
  "Cliente": "e-ok", "Perso": "e-dan", "Non idoneo": "e-grigio",
};
const CLASSE_FASE = {
  "Primo contatto": "e-grigio", "Appuntamento": "e-info", "Preventivo": "e-viola",
  "Negoziazione": "e-acc", "Vinta": "e-ok", "Persa": "e-dan",
};
const CLASSE_SCAD = {
  "Previsto": "e-grigio", "Da incassare": "e-warn",
  "Incassato": "e-ok", "Annullato": "e-grigio",
};
export const etiStato = (s) => `<span class="eti ${CLASSE_STATO[s] || "e-grigio"}"><i class="punto"></i>${esc(s)}</span>`;
export const etiFase = (s) => `<span class="eti ${CLASSE_FASE[s] || "e-grigio"}">${esc(s)}</span>`;
export const etiScad = (s) => `<span class="eti ${CLASSE_SCAD[s] || "e-grigio"}">${esc(s)}</span>`;

/* Scadenze che non sono soldi tuoi: dominio e hosting li paga il cliente al
 * provider. La data serve (se scade, il sito va giù), l'importo no. Stessa
 * regola del server, che la tiene in TIPI_PROMEMORIA e la manda nel bootstrap. */
export const promemoria = (tipo) =>
  (S.boot?.vocabolari?.tipi_promemoria || []).includes(tipo);
/** Somma solo quello che incassi davvero. */
export const sommaIncassi = (righe) =>
  righe.reduce((t, s) => t + (promemoria(s.tipo) ? 0 : (s.importo || 0)), 0);

// -------------------------------------------------------------- interfaccia
export function toast(messaggio, errore = false) {
  const t = document.getElementById("toast");
  t.innerHTML = `<div class="${errore ? "err" : ""}">${esc(messaggio)}</div>`;
  t.classList.add("on");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("on"), 2200);
}

export function apriDrawer({ titolo, sottotitolo = "", corpo, azioni = "" }) {
  const d = document.getElementById("drawer");
  document.getElementById("drawer-int").innerHTML = `
    <div class="drawer-testa">
      <div class="cresci"><h2>${titolo}</h2>
        ${sottotitolo ? `<div class="secondario">${sottotitolo}</div>` : ""}</div>
      <button class="chiudi" data-chiudi>×</button>
    </div>
    <div class="drawer-corpo">${corpo}</div>
    ${azioni ? `<div class="drawer-piede">${azioni}</div>` : ""}`;
  d.classList.add("on");
  document.getElementById("drawer-sfondo").classList.add("on");
  d.querySelector("[data-chiudi]").onclick = chiudiDrawer;
  return d;
}
export function chiudiDrawer() {
  document.getElementById("drawer").classList.remove("on");
  document.getElementById("drawer-sfondo").classList.remove("on");
}
window.__chiudiDrawer = chiudiDrawer;

export const val = (id) => {
  const e = document.getElementById(id);
  if (!e) return "";
  return e.type === "checkbox" ? (e.checked ? 1 : 0) : e.value.trim();
};
export const numVal = (id) => parseFloat(String(val(id)).replace(",", ".")) || 0;

export const campo = (id, etichetta, valore = "", opzioni = {}) => {
  const { tipo = "text", aiuto = "", segna = "", passo = "" } = opzioni;
  return `<label class="campo"><span>${etichetta}</span>
    <input id="${id}" type="${tipo}" value="${esc(valore ?? "")}"
      placeholder="${esc(segna)}" ${passo ? `step="${passo}"` : ""}>
    ${aiuto ? `<div class="aiuto">${aiuto}</div>` : ""}</label>`;
};
export const scelta = (id, etichetta, valore, opzioni, vuoto = null) =>
  `<label class="campo"><span>${etichetta}</span><select id="${id}">
    ${vuoto !== null ? `<option value="">${vuoto}</option>` : ""}
    ${opzioni.map((o) => {
      const v = typeof o === "object" ? o.v : o;
      const t = typeof o === "object" ? o.t : o;
      return `<option value="${esc(v)}" ${String(valore) === String(v) ? "selected" : ""}>${esc(t)}</option>`;
    }).join("")}</select></label>`;
export const area = (id, etichetta, valore = "", segna = "") =>
  `<label class="campo"><span>${etichetta}</span>
    <textarea id="${id}" placeholder="${esc(segna)}">${esc(valore ?? "")}</textarea></label>`;
export const siNo = (id, etichetta, valore) =>
  scelta(id, etichetta, valore ? "1" : "0", [{ v: "1", t: "Sì" }, { v: "0", t: "No" }]);

export const vuotoMsg = (titolo, testo = "") =>
  `<div class="vuoto"><b>${esc(titolo)}</b>${esc(testo)}</div>`;

// ----------------------------------------------------------------- grafici
export function grafBarre(dati, { altezza = 150, etichetta = (d) => d.x, valore = (d) => d.y,
                                  formato = numIt, colore = "barra" } = {}) {
  if (!dati.length) return vuotoMsg("Nessun dato");
  const L = 620, A = altezza, pb = 26, ps = 8;
  const max = Math.max(...dati.map(valore), 1);
  const larg = (L - ps * 2) / dati.length;
  return `<div class="svg-cont"><svg viewBox="0 0 ${L} ${A}" width="100%" height="${A}"
    preserveAspectRatio="xMidYMid meet">
    ${[0, .5, 1].map((f) => `<line class="grid" x1="0" x2="${L}"
        y1="${(A - pb) * (1 - f)}" y2="${(A - pb) * (1 - f)}" stroke-width="1"/>`).join("")}
    ${dati.map((d, i) => {
      const h = Math.max((valore(d) / max) * (A - pb - 16), valore(d) > 0 ? 2 : 0);
      const x = ps + i * larg;
      return `<rect class="${colore}" x="${x + larg * .16}" y="${A - pb - h}"
          width="${larg * .68}" height="${h}" rx="3"><title>${esc(etichetta(d))}: ${formato(valore(d))}</title></rect>
        ${valore(d) > 0 ? `<text class="assel" x="${x + larg / 2}" y="${A - pb - h - 4}"
          text-anchor="middle">${formato(valore(d))}</text>` : ""}
        <text class="assel" x="${x + larg / 2}" y="${A - 9}" text-anchor="middle">${esc(etichetta(d))}</text>`;
    }).join("")}
  </svg></div>`;
}

export function grafDonut(fette, { dimensione = 148 } = {}) {
  const tot = fette.reduce((t, f) => t + f.v, 0);
  if (!tot) return vuotoMsg("Nessun dato");
  const R = 62, r = 40, C = dimensione / 2;
  let ang = -Math.PI / 2;
  const archi = fette.filter((f) => f.v > 0).map((f) => {
    const a = (f.v / tot) * Math.PI * 2;
    const [x1, y1] = [C + R * Math.cos(ang), C + R * Math.sin(ang)];
    const [x2, y2] = [C + R * Math.cos(ang + a), C + R * Math.sin(ang + a)];
    const [x3, y3] = [C + r * Math.cos(ang + a), C + r * Math.sin(ang + a)];
    const [x4, y4] = [C + r * Math.cos(ang), C + r * Math.sin(ang)];
    const grande = a > Math.PI ? 1 : 0;
    ang += a;
    return `<path d="M${x1} ${y1}A${R} ${R} 0 ${grande} 1 ${x2} ${y2}L${x3} ${y3}
      A${r} ${r} 0 ${grande} 0 ${x4} ${y4}Z" fill="${f.c}"><title>${esc(f.t)}: ${f.v}</title></path>`;
  }).join("");
  return `<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
    <svg width="${dimensione}" height="${dimensione}" viewBox="0 0 ${dimensione} ${dimensione}">${archi}</svg>
    <div style="flex:1;min-width:130px">${fette.filter((f) => f.v > 0).map((f) => `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;font-size:13px">
        <i style="width:9px;height:9px;border-radius:3px;background:${f.c};display:block"></i>
        <span style="flex:1">${esc(f.t)}</span><b class="num">${f.v}</b></div>`).join("")}</div>
  </div>`;
}

export const COLORI = ["#dd5f27", "#2563c9", "#12805c", "#6d4bc4", "#a9700c", "#c33b2c", "#8b8996"];

export function imbuto(passi) {
  const max = passi[0]?.n || 1;
  return `<div class="imbuto">${passi.map((p, i) => {
    const prec = i ? passi[i - 1].n : null;
    const conv = prec ? Math.round((p.n / prec) * 1000) / 10 : null;
    return `<div>
      <div class="riga"><span>${esc(p.fase)}</span><b class="num">${numIt(p.n)}</b>
        <em>${conv !== null ? conv + "%" : ""}</em></div>
      <div class="barra-out"><i style="width:${(p.n / max) * 100}%"></i></div></div>`;
  }).join("")}</div>`;
}
