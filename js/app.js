// ============================================================================
// Webigo CRM — avvio, instradamento, ricerca globale
// ============================================================================
import { S, api, esc, toast, apriDrawer, chiudiDrawer, campo, scelta, area, val }
  from "./nucleo.js";

import * as vDashboard from "./viste/dashboard.js";
import * as vAgenda from "./viste/agenda.js";
import * as vPipeline from "./viste/pipeline.js";
import * as vAziende from "./viste/aziende.js";
import * as vComuni from "./viste/comuni.js";
import * as vAzienda from "./viste/azienda.js";
import * as vClienti from "./viste/clienti.js";
import * as vRinnovi from "./viste/rinnovi.js";
import * as vPreventivi from "./viste/preventivi.js";
import * as vRapporti from "./viste/rapporti.js";
import * as vImpostazioni from "./viste/impostazioni.js";
import * as vOggi from "./viste/oggi.js";
import * as vPreventivo from "./viste/preventivo.js";
import * as vEsporta from "./viste/esporta.js";
import { apri, importaFile, iniziaVuoto } from "./archivio.js";
import { avviaRitornoChiamata } from "./chiamata.js";

const VISTE = {
  dashboard: vDashboard, agenda: vAgenda, pipeline: vPipeline, aziende: vAziende,
  comuni: vComuni, azienda: vAzienda, clienti: vClienti, rinnovi: vRinnovi,
  preventivi: vPreventivi, rapporti: vRapporti, impostazioni: vImpostazioni,
  oggi: vOggi, preventivo: vPreventivo, esporta: vEsporta,
};

const contenitore = document.getElementById("vista");

export function vai(percorso) { location.hash = percorso; }
window.vai = vai;

async function instrada() {
  const parti = (location.hash.replace(/^#\/?/, "") || "oggi").split("/");
  const nome = parti[0];
  const modulo = VISTE[nome] || VISTE.oggi;

  document.querySelectorAll("#menu a, #tabbar a").forEach((a) =>
    a.classList.toggle("on", a.dataset.r === nome ||
      (nome === "azienda" && a.dataset.r === "aziende") ||
      (nome === "preventivo" && a.dataset.r === "preventivi")));

  contenitore.innerHTML = `<div class="vuoto">Carico…</div>`;
  try {
    await modulo.render(contenitore, parti.slice(1));
  } catch (e) {
    console.error(e);
    contenitore.innerHTML = `<div class="pannello"><div class="corpo">
      <h2>Qualcosa non ha funzionato</h2>
      <p style="color:var(--testo2);margin-top:6px">${esc(e.message)}</p></div></div>`;
  }
  window.scrollTo(0, 0);
  document.body.classList.remove("menu-aperto");
}

// ------------------------------------------------------------ badge laterali
export async function aggiornaBadge() {
  try {
    const d = await api.get("/api/dashboard");
    S.cache.dashboard = d;
    const ag = document.getElementById("b-agenda");
    const ri = document.getElementById("b-rinnovi");
    if (ag) ag.textContent = d.kpi.attivita_oggi || "";
    if (ri) ri.textContent = d.kpi.scadute || "";
    document.getElementById("stato-db").innerHTML =
      `${d.kpi.aziende} aziende · ${d.kpi.clienti} clienti`
      + (window.__CRM_ESCI__
        ? ` · <a href="${window.__CRM_ESCI__}" style="color:var(--acc)">esci</a>` : "");
  } catch (_) {}
}

// ------------------------------------------------------------ ricerca globale
const inputCerca = document.getElementById("cerca-globale");
const boxCerca = document.getElementById("cerca-risultati");
let timer = null, selezione = -1;

inputCerca.addEventListener("input", () => {
  clearTimeout(timer);
  const q = inputCerca.value.trim();
  if (q.length < 2) { boxCerca.classList.remove("on"); return; }
  timer = setTimeout(async () => {
    const r = await api.get(`/api/aziende?q=${encodeURIComponent(q)}&limit=8`);
    selezione = -1;
    boxCerca.innerHTML = r.aziende.length
      ? r.aziende.map((a) => `<a href="#/azienda/${a.id}">
          <b>${esc(a.nome)}</b>
          <small>${esc(a.comune)} · ${esc(a.stato)}${a.telefono ? " · " + esc(a.telefono) : ""}</small></a>`).join("")
        + (r.totale > 8 ? `<a href="#/aziende"><small>Vedi tutti i ${r.totale} risultati →</small></a>` : "")
      : `<a href="#/aziende"><small>Nessun risultato per “${esc(q)}”</small></a>`;
    boxCerca.classList.add("on");
  }, 180);
});

inputCerca.addEventListener("keydown", (e) => {
  const voci = [...boxCerca.querySelectorAll("a")];
  if (e.key === "Escape") { boxCerca.classList.remove("on"); inputCerca.blur(); }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    selezione += e.key === "ArrowDown" ? 1 : -1;
    selezione = Math.max(0, Math.min(voci.length - 1, selezione));
    voci.forEach((v, i) => v.classList.toggle("sel", i === selezione));
  }
  if (e.key === "Enter" && voci[selezione]) { location.hash = voci[selezione].getAttribute("href").slice(1); cancellaCerca(); }
});
function cancellaCerca() {
  boxCerca.classList.remove("on"); inputCerca.value = ""; inputCerca.blur();
}
boxCerca.addEventListener("click", () => setTimeout(cancellaCerca, 60));
document.addEventListener("click", (e) => {
  if (!e.target.closest(".cerca")) boxCerca.classList.remove("on");
});
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault(); inputCerca.focus(); inputCerca.select();
  }
  if (e.key === "Escape") chiudiDrawer();
});

// --------------------------------------------------------------- nuova azienda
export function moduloNuovaAzienda(preset = {}) {
  const v = S.boot.vocabolari;
  apriDrawer({
    titolo: "Nuova azienda",
    sottotitolo: "Un lead, un prospect o un cliente già acquisito",
    corpo: `
      ${campo("na-nome", "Nome attività *", preset.nome || "", { segna: "es. Pizzeria Da Mario" })}
      <div class="due">
        ${campo("na-comune", "Comune", preset.comune || "")}
        ${campo("na-tipologia", "Tipologia", preset.tipologia || "", { segna: "kebab, pizzeria…" })}
      </div>
      ${campo("na-indirizzo", "Indirizzo", "")}
      <div class="due">
        ${campo("na-telefono", "Telefono", "", { tipo: "tel" })}
        ${campo("na-email", "Email", "", { tipo: "email" })}
      </div>
      <div class="due">
        ${scelta("na-zona", "Zona", preset.zona || "", v.zone, "— nessuna —")}
        ${scelta("na-canale", "Come l'hai trovato", "", v.canali, "— non indicato —")}
      </div>
      <div class="due">
        ${campo("na-sito", "Ha già un sito?", "", { segna: "no / sì / url" })}
        ${scelta("na-stato", "Stato", "Lead", v.stati_azienda)}
      </div>
      ${area("na-note", "Note", "")}`,
    azioni: `<button class="btn primario" id="na-salva" style="flex:1">Crea azienda</button>
             <button class="btn" data-chiudi2>Annulla</button>`,
  });
  document.querySelector("[data-chiudi2]").onclick = chiudiDrawer;
  document.getElementById("na-salva").onclick = async () => {
    if (!val("na-nome")) return toast("Serve almeno il nome", true);
    const r = await api.post("/api/azienda", {
      nome: val("na-nome"), comune: val("na-comune"), tipologia: val("na-tipologia"),
      indirizzo: val("na-indirizzo"), telefono: val("na-telefono"), email: val("na-email"),
      zona: val("na-zona"), canale: val("na-canale"), ha_sito: val("na-sito"),
      sito_web: val("na-sito"), stato: val("na-stato"), fonte: "Inserimento manuale",
      note: val("na-note"), info: "", priorita: 0,
    });
    chiudiDrawer(); toast("Azienda creata"); aggiornaBadge();
    vai(`/azienda/${r.id}`);
  };
}
window.moduloNuovaAzienda = moduloNuovaAzienda;
document.getElementById("btn-nuovo").onclick = () => moduloNuovaAzienda();

// --------------------------------------------------------------------- avvio
/** Primo avvio: nel telefono non c'è ancora niente. */
function benvenuto() {
  document.body.classList.add("senza-dati");
  contenitore.innerHTML = `
    <div class="benvenuto pannello"><div class="corpo">
      <div class="logo grande">W</div>
      <h1>Benvenuto nel CRM Webigo</h1>
      <p>Per cominciare carica il <b>backup</b> del database (il file che finisce con <b>.db</b>).
        Resterà salvato su questo telefono, anche senza internet.</p>
      <label class="btn primario grande">Carica il backup (.db)
        <input type="file" id="bv-file" accept=".db,application/octet-stream,application/x-sqlite3" hidden></label>
      <p class="aiuto" style="margin-top:18px">Non hai il file sul telefono? Mandatelo da Mac con AirDrop,
        oppure mettilo su iCloud Drive: qui poi lo scegli da "File".</p>
      <button class="btn pulito" id="bv-vuoto" style="margin-top:6px">Oppure parti da zero</button>
      <div id="bv-errore" class="scaduto" style="margin-top:12px"></div>
    </div></div>`;
  const parti = async (fn) => {
    try {
      contenitore.querySelector(".corpo").style.opacity = .5;
      await fn();
      document.body.classList.remove("senza-dati");
      location.hash = "/oggi";
      await avviaCrm();
    } catch (e) {
      contenitore.querySelector(".corpo").style.opacity = 1;
      document.getElementById("bv-errore").textContent = e.message;
    }
  };
  document.getElementById("bv-file").onchange = (e) =>
    e.target.files[0] && parti(() => importaFile(e.target.files[0]));
  document.getElementById("bv-vuoto").onclick = () => parti(iniziaVuoto);
}

async function avviaCrm() {
  S.boot = await api.get("/api/bootstrap");
  await aggiornaBadge();
  await instrada();
}

window.addEventListener("hashchange", () => { if (S.boot) instrada(); });
avviaRitornoChiamata(() => { aggiornaBadge(); instrada(); });

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw", e));
}

(async function avvia() {
  try {
    if (await apri()) await avviaCrm();
    else benvenuto();
  } catch (e) {
    console.error(e);
    contenitore.innerHTML = `<div class="pannello"><div class="corpo">
      <h2>L'app non è partita</h2><p>${esc(e.message || e)}</p></div></div>`;
  }
})();
