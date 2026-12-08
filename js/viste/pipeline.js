import { S, api, esc, eur, numIt, dataBreve, toast, vuotoMsg } from "../nucleo.js";
import { aggiornaBadge } from "../app.js";

const FASI_APERTE = ["Primo contatto", "Appuntamento", "Preventivo", "Negoziazione"];

export async function render(el) {
  const opp = await api.get("/api/pipeline");
  const totale = opp.reduce((t, o) => t + (o.valore || 0), 0);
  const pesato = opp.reduce((t, o) => t + (o.valore || 0) * (o.probabilita || 0) / 100, 0);

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Pipeline</h1>
        <p>Trascina una trattativa da una colonna all'altra per farla avanzare.</p></div>
    </div>
    <div class="griglia g4" style="margin-bottom:16px">
      <div class="kpi"><small>Trattative aperte</small><b class="num">${opp.length}</b></div>
      <div class="kpi"><small>Valore totale</small><b>${eur(totale)}</b></div>
      <div class="kpi evid"><small>Previsione ponderata</small><b>${eur(pesato)}</b>
        <div class="sotto">valore × probabilità di ogni fase</div></div>
      <div class="kpi"><small>Valore medio</small><b>${eur(opp.length ? totale / opp.length : 0)}</b></div>
    </div>
    ${opp.length ? `<div class="kanban">${FASI_APERTE.map((f) => colonna(f, opp)).join("")}
      ${colonna("Vinta", [], true)}</div>`
      : `<div class="pannello"><div class="corpo">${vuotoMsg("Nessuna trattativa aperta",
          "Apri una trattativa dalla scheda di un'azienda quando c'è interesse concreto.")}</div></div>`}`;

  abilitaTrascinamento();
}

function colonna(fase, opp, zonaVinta = false) {
  const dentro = opp.filter((o) => o.fase === fase);
  const somma = dentro.reduce((t, o) => t + (o.valore || 0), 0);
  return `<div class="colonna" data-fase="${esc(fase)}">
    <header><b>${esc(fase)}</b><span class="cnt num">${dentro.length}${somma ? " · " + eur(somma) : ""}</span></header>
    <div class="interno">${zonaVinta
      ? `<div class="vuoto" style="padding:18px 10px;font-size:12px">Trascina qui<br>per segnare<br><b>vinta</b></div>`
      : dentro.map(carta).join("") || `<div class="vuoto" style="padding:18px 6px;font-size:12px">vuota</div>`}</div>
  </div>`;
}

function carta(o) {
  return `<div class="carta" draggable="true" data-id="${o.id}" data-azienda="${o.azienda_id}">
    <b>${esc(o.azienda)}</b>
    <small>${esc(o.comune || "")}${o.chiusura_prevista ? " · chiusura " + dataBreve(o.chiusura_prevista) : ""}</small>
    <div class="val"><span>${eur(o.valore)}</span>
      <div class="barrina"><i style="width:${o.probabilita}%"></i></div>
      <span class="secondario num">${o.probabilita}%</span></div>
  </div>`;
}

function abilitaTrascinamento() {
  let trascinata = null;
  document.querySelectorAll(".carta").forEach((c) => {
    c.addEventListener("dragstart", () => { trascinata = c; c.classList.add("trascino"); });
    c.addEventListener("dragend", () => { c.classList.remove("trascino"); trascinata = null; });
    c.addEventListener("click", () => { location.hash = `/azienda/${c.dataset.azienda}`; });
  });
  document.querySelectorAll(".colonna").forEach((col) => {
    col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("sopra"); });
    col.addEventListener("dragleave", () => col.classList.remove("sopra"));
    col.addEventListener("drop", async (e) => {
      e.preventDefault(); col.classList.remove("sopra");
      if (!trascinata) return;
      const fase = col.dataset.fase;
      const id = +trascinata.dataset.id;
      const azienda_id = +trascinata.dataset.azienda;
      await api.post("/api/opportunita", {
        id, azienda_id, fase, probabilita: S.boot.vocabolari.prob_fase[fase] ?? 10,
      });
      toast(`Spostata in “${fase}”`);
      aggiornaBadge();
      render(document.getElementById("vista"));
    });
  });
}
