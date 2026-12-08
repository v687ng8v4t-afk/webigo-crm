// ============================================================================
// Oggi — il giro di chiamate.
//
// Una lista sola, nell'ordine in cui vanno fatte: prima i richiami arretrati
// e quelli di adesso, poi le aziende nuove del comune scelto. In cima c'è
// sempre "il prossimo": lo chiami, torni nell'app, scegli com'è andata, e
// il prossimo diventa quello dopo.
// ============================================================================
import { api, esc, quando, giorni, oggi, dataBreve, vuotoMsg, numIt, telPulito } from "../nucleo.js";
import { apriEsito, chiedeEsito } from "../esito.js";
import { bottoniChiama } from "../chiamata.js";
import { giorniDalBackup } from "../archivio.js";

const SALTATI = "crm-saltati";
const saltati = () => JSON.parse(sessionStorage.getItem(SALTATI) || "[]");
const salta = (chiave) => sessionStorage.setItem(SALTATI, JSON.stringify([...saltati(), chiave]));

const adessoHHMM = (piuMinuti = 0) => {
  const d = new Date(Date.now() + piuMinuti * 60000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

export async function render(el) {
  const [agenda, comuniR] = await Promise.all([
    api.get("/api/agenda"),
    api.get("/api/comuni?sort=da_chiamare"),
  ]);
  const comuni = comuniR.comuni.filter((c) => c.n_da_chiamare > 0);
  let comune = localStorage.getItem("crm-comune-giro");
  if (!comuni.some((c) => c.codice === comune)) comune = comuni[0]?.codice || "";

  const nuoviR = comune
    ? await api.get(`/api/aziende?da_chiamare=1&mai_contattati=1&senza_sito=1&comune_id=${
        encodeURIComponent(comune)}&sort=priorita&limit=15`)
    : { aziende: [], totale: 0 };

  const g = oggi();
  const fra15 = adessoHHMM(15);
  const richiami = agenda.filter((t) => t.azienda_id && chiedeEsito(t) && t.data_prevista
                                     && t.data_prevista <= g);
  const adesso = richiami.filter((t) => t.data_prevista < g || !t.ora_prevista || t.ora_prevista <= fra15);
  const piuTardi = richiami.filter((t) => !adesso.includes(t));
  const appuntamenti = agenda.filter((t) => !chiedeEsito(t) && t.data_prevista
                                         && giorni(t.data_prevista) >= 0 && giorni(t.data_prevista) <= 7);
  const nuovi = nuoviR.aziende;

  // la coda del giro: richiami di adesso, poi i nuovi
  const coda = [
    ...adesso.map((t) => ({ chiave: "a" + t.id, az: t.azienda_id, att: t, nome: t.azienda,
      comune: t.comune, telefono: t.telefono, tentativi: t.tentativi,
      cosa: (t.oggetto || t.tipo) + " · " + (t.data_prevista < g ? quando(t.data_prevista)
            : t.ora_prevista ? "alle " + t.ora_prevista : "oggi") })),
    ...nuovi.map((a) => ({ chiave: "n" + a.id, az: a.id, att: null, nome: a.nome,
      comune: a.comune, telefono: a.telefono, tentativi: a.tentativi,
      cosa: "Mai chiamato" + (a.tipologia ? " · " + a.tipologia : "") })),
  ];
  const via = saltati();
  // il prossimo è il primo che si può chiamare davvero (senza numero resta in lista)
  const prossimo = coda.find((x) => !via.includes(x.chiave) && telPulito(x.telefono).length >= 6) || null;

  const d = new Date();
  const gb = giorniDalBackup();
  const avvisoBackup = gb === null || gb >= 7;

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Oggi</h1>
        <p>${GIORNI[d.getDay()]} ${dataBreve(g)} · ${adesso.length} da richiamare adesso${
          piuTardi.length ? `, ${piuTardi.length} più tardi` : ""}</p></div>
    </div>

    ${avvisoBackup ? `<div class="avviso avviso-backup">
      <b>${gb === null ? "Non hai ancora salvato un backup." : `Ultimo backup ${gb} giorni fa.`}</b>
      I dati sono solo su questo telefono: salvane una copia su iCloud o Drive.
      <a class="btn mini primario" href="#/impostazioni/backup">Salva backup</a></div>` : ""}

    ${prossimo ? `<div class="pannello prossimo">
      <div class="corpo">
        <div class="etichetta-prossimo">Il prossimo</div>
        <h2><a href="#/azienda/${prossimo.az}">${esc(prossimo.nome)}</a></h2>
        <div class="secondario">${esc(prossimo.comune || "")}${prossimo.telefono
          ? " · " + esc(prossimo.telefono) : ""}</div>
        <div class="cosa">${esc(prossimo.cosa)}${+prossimo.tentativi
          ? ` · <span class="scaduto">${+prossimo.tentativi} tentativi a vuoto</span>` : ""}</div>
        <div class="bottoni-grandi">
          ${bottoniChiama(prossimo.telefono, prossimo.az, prossimo.att?.id, "btn grande")}
        </div>
        <div class="gruppo-btn" style="margin-top:10px">
          <button class="btn" id="o-esito">Segna com'è andata</button>
          <button class="btn pulito" id="o-salta">Salta per ora</button>
        </div>
      </div></div>`
    : `<div class="pannello"><div class="corpo">${vuotoMsg("Giro finito",
        "Nessun richiamo adesso e nessuna azienda nuova in questo comune.")}</div></div>`}

    ${lista("Da richiamare adesso", adesso, (t) => rigaAtt(t))}
    ${lista("Più tardi oggi", piuTardi, (t) => rigaAtt(t))}
    ${lista("Appuntamenti e visite (7 giorni)", appuntamenti, (t) => rigaAtt(t, true))}

    <div class="pannello">
      <header><h3>Nuovi da chiamare</h3></header>
      <div class="corpo stretto">
        <label class="campo"><span>Comune del giro</span>
          <select id="o-comune">${comuni.map((c) => `<option value="${esc(c.codice)}"
            ${c.codice === comune ? "selected" : ""}>${esc(c.nome)} (${c.provincia}) · ${
            numIt(c.n_da_chiamare)} da chiamare</option>`).join("")}</select></label>
      </div>
      <div class="lista">${nuovi.length ? nuovi.map(rigaNuovo).join("")
        : vuotoMsg("Nessuno", "In questo comune hai già chiamato tutti.")}</div>
      ${nuoviR.totale > nuovi.length ? `<div class="corpo stretto secondario">
        Ne vedi ${nuovi.length} su ${numIt(nuoviR.totale)}: man mano che li chiami arrivano gli altri.</div>` : ""}
    </div>`;

  document.getElementById("o-comune").onchange = (e) => {
    localStorage.setItem("crm-comune-giro", e.target.value);
    render(el);
  };
  if (prossimo) {
    document.getElementById("o-salta").onclick = () => { salta(prossimo.chiave); render(el); };
    document.getElementById("o-esito").onclick = async () => {
      const s = await api.get(`/api/azienda/${prossimo.az}`);
      apriEsito({ azienda: s.azienda, attivita: prossimo.att, dopo: () => render(el) });
    };
  }
}

function lista(titolo, voci, riga) {
  if (!voci.length) return "";
  return `<div class="pannello"><header><h3>${esc(titolo)} — ${voci.length}</h3></header>
    <div class="lista">${voci.map(riga).join("")}</div></div>`;
}

function rigaAtt(t, conGiorno = false) {
  const arretrata = t.data_prevista < oggi();
  return `<div class="voce" onclick="vai('/azienda/${t.azienda_id}')">
    <div class="cresci"><b>${esc(t.azienda || "—")}</b>
      <small>${esc(t.oggetto || t.tipo)}${t.comune ? " · " + esc(t.comune) : ""}</small></div>
    <span class="secondario ${arretrata ? "scaduto" : ""}">${
      arretrata || conGiorno ? quando(t.data_prevista) : ""}${
      t.ora_prevista ? `<b class="ora">${esc(t.ora_prevista)}</b>` : ""}</span>
    ${bottoniChiama(t.telefono, t.azienda_id, t.id, "btn mini")}
  </div>`;
}

function rigaNuovo(a) {
  return `<div class="voce" onclick="vai('/azienda/${a.id}')">
    <div class="cresci"><b>${esc(a.nome)}</b>
      <small>${esc(a.tipologia || "")}${a.indirizzo ? " · " + esc(a.indirizzo) : ""}</small></div>
    ${bottoniChiama(a.telefono, a.id, "", "btn mini")}
  </div>`;
}
