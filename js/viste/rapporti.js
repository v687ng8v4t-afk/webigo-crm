import { api, esc, eur, numIt, dataIt, grafDonut, COLORI, vuotoMsg } from "../nucleo.js";

const pct = (a, b) => b ? (Math.round((a / b) * 1000) / 10).toString().replace(".", ",") + "%" : "—";

export async function render(el) {
  const r = await api.get("/api/rapporti");
  const dash = await api.get("/api/dashboard");

  const canali = r.per_canale.filter((c) => c.contattate > 0);
  const migliore = [...canali].sort((a, b) =>
    (b.clienti / (b.contattate || 1)) - (a.clienti / (a.contattate || 1)))[0];

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Rapporti</h1>
        <p>Dove funziona il tuo metodo di vendita e dove stai sprecando tempo.</p></div>
    </div>

    ${migliore && migliore.clienti ? `<div class="pannello" style="border-color:var(--acc-bd);background:var(--acc-sf)">
      <div class="corpo"><b style="color:var(--acc)">Il canale che rende di più è “${esc(migliore.canale)}”</b>
      <div class="secondario" style="margin-top:3px">
        ${migliore.clienti} client${migliore.clienti === 1 ? "e" : "i"} su ${migliore.contattate} contatti
        = ${pct(migliore.clienti, migliore.contattate)} di chiusura. Concentraci più tempo.</div></div></div>` : ""}

    <div class="griglia g2">
      <div class="pannello"><header><h3>Resa per canale</h3></header>
        <div class="tabella-scroll"><table>
          <thead><tr><th>Canale</th><th class="n">Contattate</th><th class="n">Clienti</th><th class="n">Chiusura</th></tr></thead>
          <tbody>${canali.length ? canali.map((c) => `<tr>
            <td class="principale">${esc(c.canale)}</td>
            <td class="n num">${c.contattate}</td>
            <td class="n num">${c.clienti}</td>
            <td class="n num"><b>${pct(c.clienti, c.contattate)}</b></td></tr>`).join("")
            : `<tr><td colspan="4">${vuotoMsg("Nessun contatto registrato")}</td></tr>`}</tbody>
        </table></div></div>

      <div class="pannello"><header><h3>Tipi di attività svolte</h3></header>
        <div class="corpo">${r.per_tipo.length
          ? grafDonut(r.per_tipo.map((t, i) => ({ t: t.tipo, v: t.n, c: COLORI[i % COLORI.length] })))
          : vuotoMsg("Nessuna attività")}</div></div>
    </div>

    <div class="pannello"><header><h3>Copertura per zona</h3>
      <span class="secondario">clicca una zona per filtrare l'elenco aziende</span></header>
      <div class="tabella-scroll"><table>
        <thead><tr><th>Zona</th><th class="n">Aziende</th><th class="n">Senza sito</th>
          <th class="n">Contattate</th><th class="n">Copertura</th><th class="n">Clienti</th>
          <th class="n">Ancora da fare</th></tr></thead>
        <tbody>${r.per_zona.map((z) => `<tr class="clic"
          onclick="vai('/aziende/zona/${encodeURIComponent(z.zona)}')">
          <td class="principale">${esc(z.zona)}</td>
          <td class="n num">${z.aziende}</td>
          <td class="n num secondario">${z.senza_sito}</td>
          <td class="n num">${z.contattate}</td>
          <td class="n" style="min-width:110px">
            <div class="barra-out"><i style="width:${z.aziende ? (z.contattate / z.aziende) * 100 : 0}%"></i></div>
            <div class="secondario num">${pct(z.contattate, z.aziende)}</div></td>
          <td class="n num">${z.clienti || "—"}</td>
          <td class="n num" style="color:var(--acc);font-weight:650">${z.aziende - z.contattate}</td>
        </tr>`).join("")}</tbody></table></div></div>

    <div class="griglia g2">
      <div class="pannello"><header><h3>Motivi di perdita</h3></header>
        <div class="corpo">${r.perse.length
          ? r.perse.map((m) => `<div style="display:flex;gap:10px;margin-bottom:7px">
              <span style="flex:1">${esc(m.motivo)}</span><b class="num">${m.n}</b></div>`).join("")
          : vuotoMsg("Nessuna trattativa persa registrata",
              "Quando chiudi una trattativa come persa, scrivi il motivo: dopo 10 no capisci cosa cambiare.")}</div></div>

      <div class="pannello"><header><h3>Registro modifiche</h3></header>
        <div class="corpo" style="max-height:340px;overflow-y:auto">
          ${r.audit.map((a) => `<div style="display:flex;gap:10px;font-size:12.5px;
            padding:5px 0;border-bottom:1px solid var(--bordo)">
            <span class="secondario num" style="width:118px">${a.quando.slice(8, 10)}/${a.quando.slice(5, 7)} ${a.quando.slice(11, 16)}</span>
            <span style="flex:1">${esc(a.azione)} · ${esc(a.entita)}${a.dettaglio ? " — " + esc(a.dettaglio) : ""}</span>
          </div>`).join("")}</div></div>
    </div>`;
}
