import { segnaChiamata } from "../chiamata.js";
import { api, esc, eur, numIt, dataBreve, quando, giorni, imbuto, grafBarre,
         vuotoMsg, etiScad, telPulito, whatsapp } from "../nucleo.js";

const MESE = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];

export async function render(el) {
  const d = await api.get("/api/dashboard");
  const k = d.kpi;
  const oraDelGiorno = new Date().getHours();
  const saluto = oraDelGiorno < 13 ? "Buongiorno" : oraDelGiorno < 18 ? "Buon pomeriggio" : "Buonasera";

  el.innerHTML = `
  <div class="intestazione">
    <div class="cresci">
      <h1>${saluto}</h1>
      <p>${k.attivita_oggi
        ? `Hai <b>${k.attivita_oggi}</b> ${k.attivita_oggi === 1 ? "attività" : "attività"} da fare${k.scadute ? ` e <b>${k.scadute}</b> ${k.scadute === 1 ? "scadenza arretrata" : "scadenze arretrate"}` : ""}.`
        : "Nessuna attività in scadenza. Buon momento per aprire nuovi contatti."}</p>
    </div>
    <div class="gruppo-btn">
      <button class="btn" onclick="vai('/pipeline')">Pipeline</button>
      <button class="btn primario" onclick="moduloNuovaAzienda()">+ Nuova azienda</button>
    </div>
  </div>

  <div class="griglia g4" style="margin-bottom:16px">
    <div class="kpi evid"><small>Ricorrente 12 mesi</small><b>${eur(k.ricorrente_12m)}</b>
      <div class="sotto">assistenza: dominio e hosting li paga il cliente</div></div>
    <div class="kpi"><small>Clienti attivi</small><b class="num">${k.clienti}</b>
      <div class="sotto">${eur(k.venduto_totale)} venduto complessivo</div></div>
    <div class="kpi"><small>Previsione trattative</small><b>${eur(k.forecast)}</b>
      <div class="sotto">${k.opportunita} aperte · ${eur(k.valore_pipeline)} lordi</div></div>
    <div class="kpi"><small>Da incassare 60 giorni</small><b>${eur(k.da_incassare_60g)}</b>
      <div class="sotto">${k.scadute ? `<span class="scaduto">${k.scadute} già scadute</span>` : "nessun arretrato"}</div></div>
  </div>

  <div class="griglia g2">
    <div>
      <div class="pannello">
        <header><h3>Agenda — prossimi 7 giorni</h3>
          <button class="btn mini pulito" onclick="vai('/agenda')">Tutte →</button></header>
        <div class="lista">${d.agenda.length ? d.agenda.slice(0, 9).map(rigaAttivita).join("")
          : vuotoMsg("Agenda libera", "Programma un richiamo dalla scheda di un'azienda.")}</div>
      </div>

      <div class="pannello">
        <header><h3>Imbuto commerciale</h3></header>
        <div class="corpo">${imbuto(d.funnel)}</div>
      </div>
    </div>

    <div>
      ${d.scadute.length ? `<div class="pannello" style="border-color:var(--dan)">
        <header><h3 style="color:var(--dan)">Scadenze arretrate</h3>
          <button class="btn mini pulito" onclick="vai('/rinnovi')">Gestisci →</button></header>
        <div class="lista">${d.scadute.slice(0, 6).map(rigaScadenza).join("")}</div></div>` : ""}

      <div class="pannello">
        <header><h3>Rinnovi e incassi in arrivo</h3>
          <button class="btn mini pulito" onclick="vai('/rinnovi')">Tutti →</button></header>
        <div class="lista">${d.prossime_scadenze.length
          ? d.prossime_scadenze.map(rigaScadenza).join("")
          : vuotoMsg("Nessuna scadenza nei prossimi 90 giorni")}</div>
      </div>

      <div class="pannello">
        <header><h3>Trattative aperte per fase</h3>
          <button class="btn mini pulito" onclick="vai('/pipeline')">Apri →</button></header>
        <div class="corpo stretto">
          <table><tbody>
          ${d.per_fase.map((f) => `<tr>
            <td>${esc(f.fase)}</td>
            <td class="n num" style="color:var(--testo3)">${f.n}</td>
            <td class="n num"><b>${eur(f.valore)}</b></td></tr>`).join("")}
          </tbody></table>
        </div>
      </div>
    </div>
  </div>

  <div class="pannello">
    <header><h3>Attività di contatto per mese</h3></header>
    <div class="corpo">${grafBarre(d.serie, {
      etichetta: (r) => MESE[+r.mese.slice(5, 7) - 1],
      valore: (r) => r.contatti, formato: numIt })}</div>
  </div>

  <div class="griglia g2">
    <div class="pannello"><header><h3>Contratti firmati per mese</h3></header>
      <div class="corpo">${grafBarre(d.serie, {
        etichetta: (r) => MESE[+r.mese.slice(5, 7) - 1],
        valore: (r) => r.firmati, altezza: 130 })}</div></div>
    <div class="pannello"><header><h3>Copertura del bacino</h3></header>
      <div class="corpo">
        ${imbuto([{ fase: "Aziende censite", n: k.aziende },
                  { fase: "Mai contattate", n: k.vergini },
                  { fase: "Contattate", n: k.contattate },
                  { fase: "Diventate clienti", n: k.clienti }])}
        <p style="color:var(--testo2);font-size:13px;margin-top:10px">
          Hai ancora <b>${numIt(k.vergini)}</b> attività mai toccate: è il tuo magazzino di lead.</p>
      </div></div>
  </div>`;
}

function rigaAttivita(t) {
  const g = t.data_prevista ? giorni(t.data_prevista) : null;
  const cls = g === null ? "" : g < 0 ? "scaduto" : g === 0 ? "imminente" : "";
  return `<div class="voce" onclick="vai('/azienda/${t.azienda_id}')">
    <div class="cresci"><b>${esc(t.azienda || "—")}</b>
      <small>${esc(t.tipo)}${t.oggetto ? " · " + esc(t.oggetto) : ""}${t.comune ? " · " + esc(t.comune) : ""}</small></div>
    <span class="secondario ${cls}">${quando(t.data_prevista)}</span>
    ${t.telefono ? `<a class="btn mini" href="tel:${telPulito(t.telefono)}"${segnaChiamata(t.azienda_id, t.id)}
      onclick="event.stopPropagation()">Chiama</a>` : ""}</div>`;
}

function rigaScadenza(s) {
  const g = giorni(s.data);
  const cls = g < 0 ? "scaduto" : g <= 30 ? "imminente" : "";
  return `<div class="voce" onclick="vai('/azienda/${s.azienda_id}')">
    <div class="cresci"><b>${esc(s.azienda)}</b><small>${esc(s.tipo)}</small></div>
    <span class="secondario ${cls}">${dataBreve(s.data)}</span>
    <b class="num">${eur(s.importo)}</b></div>`;
}
