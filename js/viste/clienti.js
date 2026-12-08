import { api, esc, eur, dataIt, iniziali, telPulito, vuotoMsg } from "../nucleo.js";

export async function render(el) {
  const cl = await api.get("/api/clienti");
  const venduto = cl.reduce((t, c) => t + (c.importo || 0), 0);
  // Solo l'assistenza: dominio e hosting li paga il cliente al provider, non te.
  const ricorrente = cl.reduce((t, c) => t + (c.assistenza ? (c.canone || 0) : 0), 0);
  const daFare = cl.filter((c) => !c.gmb || !c.url_sito).length;

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Portafoglio clienti</h1>
        <p>Chi ha firmato, cosa gli hai consegnato e quanto vale ogni anno.</p></div>
    </div>

    <div class="griglia g4" style="margin-bottom:16px">
      <div class="kpi"><small>Clienti attivi</small><b class="num">${cl.length}</b></div>
      <div class="kpi"><small>Venduto complessivo</small><b>${eur(venduto)}</b></div>
      <div class="kpi evid"><small>Ricorrente annuo</small><b>${eur(ricorrente)}</b>
        <div class="sotto">assistenza sul parco clienti</div></div>
      <div class="kpi"><small>Valore medio cliente</small><b>${eur(cl.length ? venduto / cl.length : 0)}</b></div>
    </div>

    ${daFare ? `<div class="pannello" style="border-color:var(--warn-sf)">
      <div class="corpo" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <b style="color:var(--warn)">${daFare} client${daFare === 1 ? "e ha" : "i hanno"} il dossier incompleto</b>
        <span class="secondario">manca l'URL del sito o Google My Business — completali per non perdere pezzi.</span>
      </div></div>` : ""}

    ${cl.length ? `<div class="pannello"><div class="tabella-scroll"><table>
      <thead><tr><th>Cliente</th><th>Firmato</th><th class="n">Importo</th>
        <th>Sito</th><th>Provider</th><th>Servizi</th><th class="n">Ricorrente</th></tr></thead>
      <tbody>${cl.map((c) => `
        <tr class="clic" onclick="vai('/azienda/${c.id}')">
          <td><div style="display:flex;align-items:center;gap:9px">
            <div class="avatar" style="width:32px;height:32px;font-size:12px;border-radius:9px">${iniziali(c.nome)}</div>
            <div><div class="principale">${esc(c.nome)}</div>
              <div class="secondario">${esc(c.comune)}</div></div></div></td>
          <td class="num secondario">${dataIt(c.data_firma)}</td>
          <td class="n num"><b>${eur(c.importo)}</b></td>
          <td>${c.url_sito
            ? `<a href="${esc(c.url_sito)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${esc(c.dominio || "apri")}</a>`
            : (c.dominio ? esc(c.dominio) : '<span class="eti e-warn">da collegare</span>')}</td>
          <td class="secondario">${esc(c.provider || "—")}</td>
          <td><div style="display:flex;gap:4px;flex-wrap:wrap">
            ${c.assistenza ? '<span class="eti e-ok">assistenza</span>' : ""}
            ${c.gmb ? '<span class="eti e-info">GMB</span>' : '<span class="eti e-grigio">GMB da fare</span>'}
            ${!c.saldo_incassato && c.saldo > 0 ? `<span class="eti e-dan">saldo ${eur(c.saldo)}</span>` : ""}
          </div></td>
          <td class="n num">${eur(c.assistenza ? (c.canone || 0) : 0)}</td>
        </tr>`).join("")}</tbody></table></div></div>`
      : `<div class="pannello"><div class="corpo">${vuotoMsg("Nessun cliente ancora",
          "Registra un contratto dalla scheda di un'azienda: diventerà automaticamente cliente.")}</div></div>`}`;
}
