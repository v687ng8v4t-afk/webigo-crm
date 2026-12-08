import { api, esc, eur, dataIt, vuotoMsg, linkPreventivo } from "../nucleo.js";

export async function render(el) {
  const p = await api.get("/api/preventivi");
  const totale = p.reduce((t, x) => t + (x.totale || 0), 0);

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Preventivi</h1>
        <p>Documenti brandizzati, pronti da stampare in PDF e mandare su WhatsApp.</p></div>
    </div>
    <div class="griglia g3" style="margin-bottom:16px">
      <div class="kpi"><small>Preventivi emessi</small><b class="num">${p.length}</b></div>
      <div class="kpi"><small>Valore proposto</small><b>${eur(totale)}</b></div>
      <div class="kpi"><small>Valore medio</small><b>${eur(p.length ? totale / p.length : 0)}</b></div>
    </div>
    ${p.length ? `<div class="pannello"><div class="tabella-scroll"><table>
      <thead><tr><th>Numero</th><th>Cliente</th><th>Data</th><th>Validità</th>
        <th class="n">Totale</th><th>Stato</th><th></th></tr></thead>
      <tbody>${p.map((x) => `<tr class="clic" onclick="vai('/azienda/${x.azienda_id}')">
        <td class="principale">${esc(x.numero)}</td>
        <td>${esc(x.azienda)}</td>
        <td class="num secondario">${dataIt(x.data)}</td>
        <td class="secondario">${x.validita} giorni</td>
        <td class="n num"><b>${eur(x.totale)}</b></td>
        <td><span class="eti e-grigio">${esc(x.stato)}</span></td>
        <td class="n"><a class="btn mini" href="${linkPreventivo(x.id)}" 
          onclick="event.stopPropagation()">Apri PDF</a></td>
      </tr>`).join("")}</tbody></table></div></div>`
      : `<div class="pannello"><div class="corpo">${vuotoMsg("Nessun preventivo",
          "Aprine uno dalla scheda di un'azienda, scheda “Preventivi”.")}</div></div>`}`;
}
