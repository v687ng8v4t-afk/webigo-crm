import { api, esc, eur, dataIt, quando, giorni, etiScad, toast, vuotoMsg,
         telPulito, promemoria, sommaIncassi } from "../nucleo.js";
import { aggiornaBadge } from "../app.js";

let filtro = "aperte";

export async function render(el) {
  const tutte = await api.get("/api/scadenze");
  const aperte = tutte.filter((s) => ["Previsto", "Da incassare"].includes(s.stato));
  const scadute = aperte.filter((s) => giorni(s.data) < 0);
  // Nei totali in euro entra solo quello che incassi tu: dominio e hosting li
  // paga il cliente al provider, restano in elenco ma non fanno somma.
  const anno = sommaIncassi(aperte.filter((s) => giorni(s.data) < 365 && giorni(s.data) >= 0));
  const incassate = tutte.filter((s) => s.stato === "Incassato");
  const annoCorrente = new Date().getFullYear();
  const incassatoAnno = sommaIncassi(
    incassate.filter((s) => s.data.startsWith(annoCorrente)));
  const scaduteSoldi = sommaIncassi(scadute);
  const daRinnovare = aperte.filter((s) => promemoria(s.tipo)).length;

  const mostra = filtro === "aperte" ? aperte
    : filtro === "scadute" ? scadute
    : filtro === "incassate" ? incassate : tutte;

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Rinnovi e incassi</h1>
        <p>Il calendario del ricorrente: acconti, saldi e assistenza.
        Dominio e hosting sono qui come promemoria — li paga il cliente al provider.</p></div>
    </div>

    <div class="griglia g4" style="margin-bottom:16px">
      <div class="kpi evid"><small>In arrivo 12 mesi</small><b>${eur(anno)}</b>
        <div class="sotto">solo quello che incassi tu</div></div>
      <div class="kpi"><small>Arretrati</small><b class="num ${scadute.length ? "scaduto" : ""}">${scadute.length}</b>
        <div class="sotto">${eur(scaduteSoldi)} da recuperare</div></div>
      <div class="kpi"><small>Incassato ${annoCorrente}</small><b>${eur(incassatoAnno)}</b></div>
      <div class="kpi"><small>Domini da rinnovare</small><b class="num">${daRinnovare}</b>
        <div class="sotto">a carico del cliente</div></div>
    </div>

    <div class="filtri">
      ${[["aperte", `Da incassare (${aperte.length})`], ["scadute", `Arretrate (${scadute.length})`],
         ["incassate", `Incassate (${incassate.length})`], ["tutte", "Tutte"]]
        .map(([k, t]) => `<button class="chip ${filtro === k ? "on" : ""}" data-f="${k}">${t}</button>`).join("")}
    </div>

    ${mostra.length ? `<div class="pannello"><div class="tabella-scroll"><table>
      <thead><tr><th>Scadenza</th><th>Cliente</th><th>Voce</th>
        <th class="n">Importo</th><th>Stato</th><th></th></tr></thead>
      <tbody>${mostra.map(riga).join("")}</tbody></table></div></div>`
      : `<div class="pannello"><div class="corpo">${vuotoMsg("Niente qui",
          "Le scadenze nascono automaticamente dalla data di firma dei contratti.")}</div></div>`}`;

  el.querySelectorAll("[data-f]").forEach((b) =>
    b.onclick = () => { filtro = b.dataset.f; render(el); });
  el.querySelectorAll("[data-scad]").forEach((b) =>
    b.onclick = async (e) => {
      e.stopPropagation();
      await api.post("/api/scadenza/stato", { id: +b.dataset.scad, stato: b.dataset.stato });
      toast(b.dataset.stato === "Incassato" ? "Incassata" : "Aggiornata");
      aggiornaBadge(); render(el);
    });
}

function riga(s) {
  const g = giorni(s.data);
  const chiusa = s.stato === "Incassato";
  const cls = chiusa ? "" : g < 0 ? "scaduto" : g <= 30 ? "imminente" : "";
  // Un promemoria non si "incassa": si rinnova, e i soldi non sono tuoi.
  const prom = promemoria(s.tipo);
  return `<tr class="clic" onclick="vai('/azienda/${s.azienda_id}')">
    <td class="num ${cls}"><b>${dataIt(s.data)}</b>
      <div class="secondario ${cls}">${chiusa ? "" : quando(s.data)}</div></td>
    <td class="principale">${esc(s.azienda)}</td>
    <td>${esc(s.tipo)}<div class="secondario">${esc(s.nota || "")}</div></td>
    <td class="n num">${prom
      ? `<span class="secondario">${eur(s.importo)} · lo paga il cliente</span>`
      : `<b>${eur(s.importo)}</b>`}</td>
    <td>${prom
      ? `<span class="eti ${chiusa ? "e-ok" : "e-grigio"}">${chiusa ? "Rinnovato" : "Da rinnovare"}</span>`
      : etiScad(s.stato)}</td>
    <td class="n" style="white-space:nowrap">
      ${!chiusa && s.telefono ? `<a class="btn mini" href="tel:${telPulito(s.telefono)}"
        onclick="event.stopPropagation()">Chiama</a> ` : ""}
      ${chiusa
        ? `<button class="btn mini pulito" data-scad="${s.id}" data-stato="Previsto">annulla</button>`
        : `<button class="btn mini ${prom ? "" : "primario"}" data-scad="${s.id}"
             data-stato="Incassato">${prom ? "Rinnovato" : "Incassato"}</button>`}
    </td></tr>`;
}
