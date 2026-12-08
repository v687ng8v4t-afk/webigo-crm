// Documento preventivo, stampabile in PDF (era preventivo.php).
import { api, esc } from "../nucleo.js";

const eur = (n) => "€ " + (Number(n) || 0).toLocaleString("it-IT",
  { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const it = (d) => d ? String(d).slice(0, 10).split("-").reverse().join("/") : "";

export async function render(el, [id]) {
  const { preventivo: p, azienda: a, impostazioni: imp } = await api.get(`/api/preventivo/${+id}`);
  let voci = [];
  try { voci = JSON.parse(p.voci || "[]"); } catch (_) {}
  const tot = voci.reduce((t, v) => t + (+v.prezzo || 0) * (+(v.qta ?? 1) || 0), 0);
  el.innerHTML = `
    <div class="gruppo-btn non-stampare" style="margin-bottom:14px">
      <button class="btn" onclick="history.back()">← Indietro</button>
      <button class="btn primario" onclick="window.print()">Stampa / Salva PDF</button>
    </div>
    <div class="doc-prev">
      <div class="testa-doc">
        <div class="logo-doc">${esc(imp.azienda_nome || "Webigo")}
          <small>${esc(imp.azienda_sottotitolo || "")}</small></div>
        <div class="meta-doc"><b>Preventivo ${esc(p.numero)}</b>
          ${esc(it(p.data))}<br>Valido ${+p.validita || 30} giorni
          ${imp.azienda_piva ? `<br>P.IVA ${esc(imp.azienda_piva)}` : ""}
          ${imp.azienda_email ? `<br>${esc(imp.azienda_email)}` : ""}
          ${imp.azienda_telefono ? `<br>${esc(imp.azienda_telefono)}` : ""}</div>
      </div>
      <h4>Destinatario</h4>
      <b style="font-size:16px">${esc(a?.nome || "")}</b><br>
      <span class="d">${esc(a?.indirizzo || "")}${a?.comune ? ", " + esc(a.comune) : ""}
        ${a?.telefono ? `<br>Tel. ${esc(a.telefono)}` : ""}</span>
      <h4>Oggetto della fornitura</h4>
      <table><thead><tr><th>Voce</th><th class="n">Q.tà</th><th class="n">Prezzo</th><th class="n">Totale</th></tr></thead>
      <tbody>${voci.map((v) => {
        const q = +(v.qta ?? 1) || 0, pr = +v.prezzo || 0;
        return `<tr><td><b>${esc(v.titolo || "")}</b>${v.dettaglio
          ? `<br><span class="d">${esc(v.dettaglio)}</span>` : ""}</td>
          <td class="n">${q}</td><td class="n">${eur(pr)}</td><td class="n">${eur(pr * q)}</td></tr>`;
      }).join("")}</tbody></table>
      <div class="tot-doc"><div><span class="d">Totale</span><b>${eur(tot)}</b></div></div>
      ${p.note ? `<h4>Note</h4><div class="d">${esc(p.note).replace(/\n/g, "<br>")}</div>` : ""}
      <div class="piede-doc">${esc(imp.nota_fiscale || "")}<br>
        Il presente preventivo ha valore di proposta commerciale e non costituisce fattura.</div>
    </div>`;
}
