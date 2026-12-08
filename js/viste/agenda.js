import { api, esc, dataIt, dataBreve, quando, giorni, oggi, telPulito, whatsapp,
         toast, vuotoMsg } from "../nucleo.js";
import { aggiornaBadge } from "../app.js";
import { apriEsito, chiedeEsito } from "../esito.js";
import { segnaChiamata } from "../chiamata.js";

let filtro = "aperte";

export async function render(el) {
  const att = await api.get(`/api/agenda?filtro=${filtro}`);

  const gruppi = new Map();
  const chiave = (t) => {
    const d = filtro === "fatte" ? t.fatta_il : t.data_prevista;
    if (!d) return "Senza data";
    const g = giorni(d);
    if (filtro === "fatte") return dataBreve(d);
    if (g < 0) return "Arretrate";
    if (g === 0) return "Oggi";
    if (g === 1) return "Domani";
    if (g <= 7) return "Questa settimana";
    if (g <= 30) return "Questo mese";
    return "Più avanti";
  };
  att.forEach((t) => {
    const k = chiave(t);
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(t);
  });

  const arretrate = att.filter((t) => t.data_prevista && giorni(t.data_prevista) < 0).length;

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Agenda</h1>
        <p>${filtro === "aperte"
          ? (att.length ? `${att.length} attività aperte${arretrate ? `, di cui <b class="scaduto">${arretrate} arretrate</b>` : ""}.`
            : "Nessuna attività in sospeso.")
          : `${att.length} attività completate.`}</p></div>
      <div class="gruppo-btn">
        <button class="chip ${filtro === "aperte" ? "on" : ""}" data-f="aperte">Da fare</button>
        <button class="chip ${filtro === "fatte" ? "on" : ""}" data-f="fatte">Fatte</button>
      </div>
    </div>
    ${att.length ? [...gruppi.entries()].map(([k, v]) => `
      <div class="pannello">
        <header><h3 ${k === "Arretrate" ? 'style="color:var(--dan)"' : ""}>${esc(k)} — ${v.length}</h3></header>
        <div class="lista">${v.map(riga).join("")}</div>
      </div>`).join("")
      : `<div class="pannello"><div class="corpo">${vuotoMsg(
          filtro === "aperte" ? "Agenda libera" : "Nessuna attività completata",
          "Programma un follow-up dalla scheda di un'azienda.")}</div></div>`}`;

  el.querySelectorAll("[data-f]").forEach((b) =>
    b.onclick = () => { filtro = b.dataset.f; render(el); });
  el.querySelectorAll("[data-fatta]").forEach((b) =>
    b.onclick = async (e) => {
      e.stopPropagation();
      const t = att.find((x) => x.id === +b.dataset.fatta);
      // Le telefonate passano dal pannello dell'esito: si chiude la chiamata e
      // si programma il richiamo in un colpo, senza uscire dall'agenda.
      if (t && t.azienda_id && chiedeEsito(t)) {
        return apriEsito({
          azienda: { id: t.azienda_id, nome: t.azienda, comune: t.comune,
                     tentativi: t.tentativi },
          attivita: t,
          dopo: () => { aggiornaBadge(); render(el); },
        });
      }
      await api.post("/api/attivita/completa", { id: +b.dataset.fatta, data: oggi() });
      toast("Fatto"); aggiornaBadge(); render(el);
    });
}

function riga(t) {
  const d = filtro === "fatte" ? t.fatta_il : t.data_prevista;
  const g = d ? giorni(d) : null;
  const cls = filtro === "fatte" ? "" : g === null ? "" : g < 0 ? "scaduto" : g === 0 ? "imminente" : "";
  const wa = whatsapp(t.telefono);
  return `<div class="voce" onclick="vai('/azienda/${t.azienda_id}')">
    <div class="cresci">
      <b>${esc(t.azienda || "—")}</b>
      <small>${esc(t.tipo)}${t.oggetto ? " · " + esc(t.oggetto) : ""}${t.comune ? " · " + esc(t.comune) : ""}</small>
    </div>
    <span class="secondario ${cls}">${
      d ? (filtro === "fatte" ? dataIt(d)
           : quando(d) + (t.ora_prevista ? `<b class="ora">${esc(t.ora_prevista)}</b>` : ""))
        : "senza data"}</span>
    ${t.telefono ? `<a class="btn mini" href="tel:${telPulito(t.telefono)}"${segnaChiamata(t.azienda_id, t.id)} onclick="event.stopPropagation()">Chiama</a>` : ""}
    ${wa ? `<a class="btn mini" href="${wa}" target="_blank" rel="noopener"${segnaChiamata(t.azienda_id, t.id)} onclick="event.stopPropagation()">WA</a>` : ""}
    ${filtro === "aperte" ? `<button class="btn mini primario" data-fatta="${t.id}">${
      t.azienda_id && chiedeEsito(t) ? "Esito" : "Fatto"}</button>` : ""}
  </div>`;
}
