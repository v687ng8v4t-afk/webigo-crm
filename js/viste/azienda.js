import { S, api, esc, eur, numIt, dataIt, dataBreve, quando, giorni, oggi,
         etiStato, etiFase, etiScad, iniziali, telPulito, whatsapp,
         apriDrawer, chiudiDrawer, toast, campo, scelta, area, siNo, val, numVal,
         vuotoMsg, linkGoogle, linkMaps, linkPreventivo } from "../nucleo.js";
import { aggiornaBadge } from "../app.js";
import { apriEsito, chiedeEsito } from "../esito.js";
import { segnaChiamata } from "../chiamata.js";

let D = null;          // scheda corrente
let tab = "panoramica";

export async function render(el, parametri) {
  const id = +parametri[0];
  D = await api.get(`/api/azienda/${id}`);
  tab = "panoramica";
  disegna(el);
}

function aggiorna(nuovaScheda) {
  if (nuovaScheda) D = nuovaScheda;
  disegna(document.getElementById("vista"));
  aggiornaBadge();
}

// ------------------------------------------------------------------ disegno
function disegna(el) {
  const a = D.azienda;
  const wa = whatsapp(a.telefono);
  const mappa = linkMaps(a.nome, a.indirizzo, a.comune);
  const prossima = D.attivita.filter((t) => !t.fatta_il && t.data_prevista)
    // a parità di giorno vince chi ha l'ora prima; chi non ce l'ha sta in fondo
    .sort((x, y) => (x.data_prevista + (x.ora_prevista || "~"))
      .localeCompare(y.data_prevista + (y.ora_prevista || "~")))[0];

  el.innerHTML = `
  <div style="margin-bottom:14px">
    <button class="btn mini pulito" onclick="history.back()">← indietro</button>
  </div>

  <div class="scheda-testa">
    <div class="alto">
      <div class="avatar">${iniziali(a.nome)}</div>
      <div class="cresci" style="flex:1;min-width:180px">
        <h1 style="font-size:20px">${esc(a.nome)}</h1>
        <div class="secondario" style="margin-top:3px">
          ${esc(a.tipologia || "")}${a.tipologia && a.comune ? " · " : ""}${esc(a.comune)}
          ${a.indirizzo ? " · " + esc(a.indirizzo) : ""}</div>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
          ${etiStato(a.stato)}
          ${a.zona ? `<span class="eti e-grigio">${esc(a.zona)}</span>` : ""}
          ${(a.ha_sito || "").toLowerCase().startsWith("s")
            ? `<span class="eti e-grigio">ha già un sito</span>`
            : `<span class="eti e-acc">senza sito</span>`}
          ${prossima ? `<span class="eti ${giorni(prossima.data_prevista) < 0 ? "e-dan" : "e-info"}">
            ${esc(prossima.oggetto || prossima.tipo)} · ${quando(prossima.data_prevista)}${
              prossima.ora_prevista ? " alle " + esc(prossima.ora_prevista) : ""}</span>` : ""}
          ${+a.tentativi >= 3 ? `<span class="eti e-dan">${+a.tentativi} tentativi a vuoto</span>` : ""}
        </div>
      </div>
      <button class="btn" id="b-modifica">Modifica</button>
    </div>
    <div class="veloci">
      ${a.telefono ? `<a href="tel:${telPulito(a.telefono)}"${segnaChiamata(a.id)}>Chiama</a>` : ""}
      ${wa ? `<a href="${wa}" target="_blank" rel="noopener"${segnaChiamata(a.id)}>WhatsApp</a>` : ""}
      <a href="${linkGoogle(a.nome, a.comune)}" target="_blank" rel="noopener"
         title="Scheda Google Business: sito, telefono, orari, recensioni">Scheda Google</a>
      <a href="${mappa}" target="_blank" rel="noopener">Mappa</a>
      <button id="b-attivita">Esito chiamata</button>
      <button id="b-followup">Programma follow-up</button>
    </div>
  </div>

  <div class="schede-nav">
    ${[["panoramica", "Panoramica"], ["attivita", `Attività (${D.attivita.length})`],
       ["trattative", `Trattative (${D.opportunita.length})`],
       ["contratto", D.contratti.length ? "Contratto e servizi" : "Contratto"],
       ["preventivi", `Preventivi (${D.preventivi.length})`],
       ["scadenze", `Scadenze (${D.scadenze.length})`]]
      .map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${t}</button>`).join("")}
  </div>
  <div id="tab-corpo">${({ panoramica: tPanoramica, attivita: tAttivita,
      trattative: tTrattative, contratto: tContratto, preventivi: tPreventivi,
      scadenze: tScadenze })[tab]()}</div>`;

  el.querySelectorAll("[data-tab]").forEach((b) =>
    b.onclick = () => { tab = b.dataset.tab; disegna(el); });
  document.getElementById("b-modifica").onclick = modificaAzienda;
  document.getElementById("b-attivita").onclick = () => registraChiamata();
  document.getElementById("b-followup").onclick = () => moduloAttivita(true);
  collegaTab();
}

function collegaTab() {
  const c = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  c("b-altra", () => moduloAttivita(false));
  c("b-nuova-opp", () => moduloOpportunita());
  c("b-nuovo-contratto", () => moduloContratto());
  c("b-mod-contratto", () => moduloContratto(D.contratti[0]));
  c("b-nuovo-contatto", () => moduloContattoPersona());
  c("b-nuovo-preventivo", () => moduloPreventivo());
  c("b-fatturato", () => moduloFatturato());
  document.querySelectorAll("[data-opp]").forEach((b) =>
    b.onclick = () => moduloOpportunita(D.opportunita.find((o) => o.id == b.dataset.opp)));
  document.querySelectorAll("[data-completa]").forEach((b) =>
    b.onclick = () => completaAttivita(+b.dataset.completa));
  document.querySelectorAll("[data-scad]").forEach((b) =>
    b.onclick = () => cambiaScadenza(+b.dataset.scad, b.dataset.stato));
  document.querySelectorAll("[data-persona]").forEach((b) =>
    b.onclick = () => moduloContattoPersona(D.contatti.find((p) => p.id == b.dataset.persona)));
}

// ------------------------------------------------------------------- schede
function tPanoramica() {
  const a = D.azienda;
  const ct = D.contratti[0];
  const fatte = D.attivita.filter((t) => t.fatta_il);
  // Un telefono che squilla a vuoto è un'attività fatta, non un contatto: senza
  // questa distinzione la scheda diceva "4 contatti fatti" proprio sotto
  // l'etichetta rossa "4 tentativi a vuoto". Stessa regola del server
  // (esiti_non_contatto() in lib/db.php), qui presa dal vocabolario.
  const muti = new Set((S.boot.vocabolari.esiti_chiamata || [])
    .filter((e) => !e.contatto).map((e) => e.cod));
  const contatti = fatte.filter((t) => !muti.has(t.esito || ""));
  return `
  <div class="griglia g2">
    <div>
      <div class="pannello"><header><h3>Anagrafica</h3></header><div class="corpo">
        <div class="dati-griglia">
          ${dato("Telefono", a.telefono ? `<a href="tel:${telPulito(a.telefono)}">${esc(a.telefono)}</a>` : "—")}
          ${dato("Email", a.email ? `<a href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : "—")}
          ${dato("Comune", esc(a.comune) || "—")}
          ${dato("Zona", esc(a.zona) || "—")}
          ${dato("Tipologia", esc(a.tipologia) || "—")}
          ${dato("Sito esistente", esc(a.ha_sito) || "no")}
          ${dato("Canale", esc(a.canale) || "—")}
          ${dato("Fonte", esc(a.fonte) || "—")}
        </div>
        ${a.info ? `<div style="margin-top:14px" class="dato"><span>Info dal censimento</span>
          <b style="font-weight:450">${esc(a.info)}</b></div>` : ""}
        ${a.note ? `<div style="margin-top:14px" class="dato"><span>Note</span>
          <b style="font-weight:450;white-space:pre-wrap">${esc(a.note)}</b></div>` : ""}
      </div></div>

      <div class="pannello"><header><h3>Dati aziendali e fatturato</h3>
        <button class="btn mini" id="b-fatturato">Compila</button></header><div class="corpo">
        <div class="dati-griglia">
          ${dato("Forma giuridica", esc(a.forma_giuridica) || "—")}
          ${dato("Partita IVA", esc(a.piva) || "—")}
          ${dato("Fatturato", a.fatturato
            ? `${eur(a.fatturato)}${a.anno_fatturato ? ` <span class="secondario">(${esc(a.anno_fatturato)})</span>` : ""}`
            : '<span class="secondario">non rilevato</span>')}
          ${dato("Dipendenti", a.dipendenti || '<span class="secondario">—</span>')}
          ${dato("Taglia stimata", a.dimensione
            ? `<span class="eti ${a.dimensione === "grande" ? "e-viola" : a.dimensione === "media" ? "e-info" : "e-grigio"}">${esc(a.dimensione)}</span>`
            : "—")}
          ${dato("Fonte del dato", esc(a.fonte_fatturato) || "—")}
        </div>
        <div class="gruppo-btn" style="margin-top:12px">
          <a class="btn mini" target="_blank" rel="noopener"
             href="${ricercaCamerale(a.nome, a.comune)}">Cerca in Camera di Commercio ↗</a>
        </div>
        <div class="aiuto" style="margin-top:8px">
          Il fatturato è pubblico solo per SRL e SPA. Ditte individuali, SNC e SAS
          non depositano il bilancio: per loro il dato non esiste da nessuna parte.
        </div>
      </div></div>

      <div class="pannello">
        <header><h3>Persone</h3><button class="btn mini" id="b-nuovo-contatto">+ Aggiungi</button></header>
        <div class="lista">${D.contatti.length ? D.contatti.map((p) => `
          <div class="voce" data-persona="${p.id}">
            <div class="cresci"><b>${esc(p.nome)}${p.principale ? ' <span class="eti e-ok">principale</span>' : ""}</b>
              <small>${esc(p.ruolo || "")}${p.telefono ? " · " + esc(p.telefono) : ""}${p.email ? " · " + esc(p.email) : ""}</small></div>
          </div>`).join("") : vuotoMsg("Nessun referente", "Aggiungi il titolare per sapere sempre con chi parlare.")}</div>
      </div>
    </div>

    <div>
      ${ct ? `<div class="pannello"><header><h3>Contratto</h3>
        <button class="btn mini pulito" onclick="document.querySelector('[data-tab=contratto]').click()">Dettagli →</button></header>
        <div class="corpo"><div class="dati-griglia">
          ${dato("Firmato il", dataIt(ct.data_firma))}
          ${dato("Importo", eur(ct.importo))}
          ${dato("Dominio", ct.url_sito ? `<a href="${esc(ct.url_sito)}" target="_blank" rel="noopener">${esc(ct.dominio || ct.url_sito)}</a>` : esc(ct.dominio) || "—")}
          ${dato("Assistenza", ct.assistenza ? `attiva · ${eur(ct.canone)}/anno` : "no")}
        </div></div></div>` : ""}

      <div class="pannello"><header><h3>Sintesi commerciale</h3></header><div class="corpo">
        <div class="dati-griglia">
          ${dato("Contatti fatti", numIt(contatti.length)
            + (fatte.length > contatti.length
               ? ` <small>su ${numIt(fatte.length)} chiamate</small>` : ""))}
          ${dato("Ultimo contatto", contatti.length ? dataIt(contatti[0].fatta_il) : "mai")}
          ${dato("Trattative", numIt(D.opportunita.length))}
          ${dato("Preventivi", numIt(D.preventivi.length))}
        </div></div></div>

      <div class="pannello"><header><h3>Ultime attività</h3>
        <button class="btn mini pulito" onclick="document.querySelector('[data-tab=attivita]').click()">Tutte →</button></header>
        <div class="corpo">${D.attivita.length
          ? `<div class="timeline">${D.attivita.slice(0, 5).map(evento).join("")}</div>`
          : vuotoMsg("Nessuna attività registrata")}</div></div>
    </div>
  </div>`;
}

const dato = (etichetta, valore) => `<div class="dato"><span>${etichetta}</span><b>${valore}</b></div>`;

// Ricerca sui portali che ripubblicano i bilanci del Registro Imprese.
const ricercaCamerale = (nome, comune) => "https://www.google.com/search?q=" +
  encodeURIComponent(`"${nome}" ${comune || ""} fatturato partita iva `
    + `(site:ufficiocamerale.it OR site:reportaziende.it OR site:registroimprese.it)`);

const CANALE_LEGGIBILE = { Chiamata: "Telefono", WhatsApp: "WhatsApp", Visita: "Di persona",
  Email: "Email", Appuntamento: "Appuntamento", "Follow-up": "Da risentire" };

function evento(t) {
  const fatto = !!t.fatta_il;
  return `<div class="ev ${fatto ? "fatto" : ""}">
    <b>${esc(t.oggetto || t.tipo)}</b>
    <small>${CANALE_LEGGIBILE[t.tipo] || esc(t.tipo)} · ${fatto ? dataIt(t.fatta_il)
      : `programmata ${quando(t.data_prevista)}${t.ora_prevista ? " alle " + esc(t.ora_prevista) : ""}`}
      ${!fatto && giorni(t.data_prevista) < 0 ? '<span class="scaduto">· arretrata</span>' : ""}</small>
    ${t.note ? `<p>${esc(t.note)}</p>` : ""}
    ${!fatto ? `<button class="btn mini" style="margin-top:6px" data-completa="${t.id}">${
      chiedeEsito(t) ? "Com'è andata?" : "Segna come fatta"}</button>` : ""}
  </div>`;
}

function tAttivita() {
  return `<div class="pannello">
    <header><h3>Storico e programmazione</h3>
      <button class="btn mini" onclick="document.getElementById('b-attivita').click()">+ Esito chiamata</button>
      <button class="btn mini" onclick="document.getElementById('b-followup').click()">+ Follow-up</button>
      <button class="btn mini pulito" id="b-altra" title="Una visita già fatta, una nota, un invio">+ Altro</button></header>
    <div class="corpo">${D.attivita.length
      ? `<div class="timeline">${D.attivita.map(evento).join("")}</div>`
      : vuotoMsg("Nessuna attività", "Registra la prima chiamata o visita.")}</div></div>`;
}

function tTrattative() {
  return `<div class="pannello">
    <header><h3>Trattative</h3><button class="btn mini primario" id="b-nuova-opp">+ Nuova trattativa</button></header>
    <div class="lista">${D.opportunita.length ? D.opportunita.map((o) => `
      <div class="voce" data-opp="${o.id}">
        <div class="cresci"><b>${esc(o.titolo || "Trattativa")}</b>
          <small>${o.chiusura_prevista ? "chiusura prevista " + dataBreve(o.chiusura_prevista) : "senza data di chiusura"}
            ${o.motivo ? " · " + esc(o.motivo) : ""}</small></div>
        ${etiFase(o.fase)}
        <b class="num">${eur(o.valore)}</b>
        <span class="secondario num">${o.probabilita}%</span>
      </div>`).join("") : vuotoMsg("Nessuna trattativa", "Aprine una quando il locale mostra interesse.")}</div></div>`;
}

function tContratto() {
  const ct = D.contratti[0];
  if (!ct) return `<div class="pannello"><div class="corpo">
    ${vuotoMsg("Nessun contratto", "Registralo quando il cliente firma: da lì partono in automatico saldo, rinnovo dominio e assistenza.")}
    <div style="text-align:center"><button class="btn primario" id="b-nuovo-contratto">Registra contratto</button></div>
  </div></div>`;
  return `
  <div class="pannello"><header><h3>Contratto</h3>
    <button class="btn mini" id="b-mod-contratto">Modifica</button></header>
    <div class="corpo"><div class="dati-griglia">
      ${dato("Data firma", dataIt(ct.data_firma))}
      ${dato("Importo sito", eur(ct.importo))}
      ${dato("Acconto", `${eur(ct.acconto)} ${ct.acconto_incassato ? '<span class="eti e-ok">incassato</span>' : '<span class="eti e-warn">da incassare</span>'}`)}
      ${dato("Saldo", `${eur(ct.saldo)} ${ct.saldo_incassato ? '<span class="eti e-ok">incassato</span>' : '<span class="eti e-warn">da incassare</span>'}`)}
      ${dato("Assistenza", ct.assistenza ? `${eur(ct.canone)} / anno` : "non attiva")}
      ${dato("Stato", esc(ct.stato))}
    </div></div></div>

  <div class="pannello"><header><h3>Dossier tecnico</h3></header>
    <div class="corpo"><div class="dati-griglia">
      ${dato("Dominio", esc(ct.dominio) || "—")}
      ${dato("URL sito", ct.url_sito ? `<a href="${esc(ct.url_sito)}" target="_blank" rel="noopener">${esc(ct.url_sito)}</a>` : "—")}
      ${dato("Provider", esc(ct.provider) || "—")}
      ${dato("Dominio + hosting", eur(ct.costo_hosting) + " / anno · lo paga il cliente")}
      ${dato("Scadenza dominio", dataIt(ct.scadenza_dominio))}
      ${dato("Gmail hub", esc(ct.gmail) || "—")}
      ${dato("Google My Business", ct.gmb ? "attivo" : "da fare")}
    </div>
    ${ct.note_tecniche ? `<div class="dato" style="margin-top:14px"><span>Note tecniche</span>
      <b style="font-weight:450;white-space:pre-wrap">${esc(ct.note_tecniche)}</b></div>` : ""}
    <div class="aiuto" style="margin-top:12px">Le credenziali non si salvano qui: usa il portachiavi.</div>
    </div></div>`;
}

function tPreventivi() {
  return `<div class="pannello">
    <header><h3>Preventivi</h3><button class="btn mini primario" id="b-nuovo-preventivo">+ Nuovo preventivo</button></header>
    <div class="lista">${D.preventivi.length ? D.preventivi.map((p) => `
      <div class="voce" onclick="location.hash='${linkPreventivo(p.id)}'">
        <div class="cresci"><b>Preventivo ${esc(p.numero)}</b>
          <small>${dataIt(p.data)} · valido ${p.validita} giorni</small></div>
        <span class="eti e-grigio">${esc(p.stato)}</span>
        <b class="num">${eur(p.totale)}</b>
        <span class="btn mini">Apri →</span>
      </div>`).join("") : vuotoMsg("Nessun preventivo", "Generane uno brandizzato, pronto da stampare in PDF.")}</div></div>`;
}

function tScadenze() {
  if (!D.scadenze.length) return `<div class="pannello"><div class="corpo">
    ${vuotoMsg("Nessuna scadenza", "Si generano automaticamente dalla data di firma del contratto.")}</div></div>`;
  return `<div class="pannello"><header><h3>Piano incassi e rinnovi</h3></header>
    <div class="tabella-scroll"><table>
    <thead><tr><th>Data</th><th>Tipo</th><th class="n">Importo</th><th>Stato</th><th></th></tr></thead>
    <tbody>${D.scadenze.map((s) => {
      const g = giorni(s.data);
      const cls = s.stato === "Incassato" ? "" : g < 0 ? "scaduto" : g <= 30 ? "imminente" : "";
      return `<tr>
        <td class="${cls} num">${dataIt(s.data)}<div class="secondario">${s.stato !== "Incassato" ? quando(s.data) : ""}</div></td>
        <td>${esc(s.tipo)}<div class="secondario">${esc(s.nota || "")}</div></td>
        <td class="n num"><b>${eur(s.importo)}</b></td>
        <td>${etiScad(s.stato)}</td>
        <td class="n">${s.stato === "Incassato"
          ? `<button class="btn mini pulito" data-scad="${s.id}" data-stato="Previsto">annulla</button>`
          : `<button class="btn mini" data-scad="${s.id}" data-stato="Incassato">Incassato</button>`}</td>
      </tr>`;
    }).join("")}</tbody></table></div></div>`;
}

// ------------------------------------------------------------------ moduli
function modificaAzienda() {
  const a = D.azienda, v = S.boot.vocabolari;
  apriDrawer({
    titolo: "Modifica azienda", sottotitolo: esc(a.nome),
    corpo: `
      ${campo("m-nome", "Nome *", a.nome)}
      <div class="due">${campo("m-comune", "Comune", a.comune)}${campo("m-tipologia", "Tipologia", a.tipologia)}</div>
      ${campo("m-indirizzo", "Indirizzo", a.indirizzo)}
      <div class="due">${campo("m-telefono", "Telefono", a.telefono, { tipo: "tel" })}
        ${campo("m-email", "Email", a.email, { tipo: "email" })}</div>
      <div class="due">${scelta("m-zona", "Zona", a.zona, v.zone, "— nessuna —")}
        ${scelta("m-canale", "Canale", a.canale, v.canali, "— non indicato —")}</div>
      <div class="due">${scelta("m-stato", "Stato", a.stato, v.stati_azienda)}
        ${campo("m-sito", "Sito esistente", a.ha_sito)}</div>
      ${area("m-note", "Note", a.note)}`,
    azioni: `<button class="btn primario" id="m-salva" style="flex:1">Salva</button>
             <button class="btn pericolo" id="m-elimina">Elimina</button>`,
  });
  document.getElementById("m-salva").onclick = async () => {
    const r = await api.post("/api/azienda", {
      id: a.id, nome: val("m-nome"), comune: val("m-comune"), tipologia: val("m-tipologia"),
      indirizzo: val("m-indirizzo"), telefono: val("m-telefono"), email: val("m-email"),
      zona: val("m-zona"), canale: val("m-canale"), stato: val("m-stato"),
      ha_sito: val("m-sito"), sito_web: a.sito_web, fonte: a.fonte,
      priorita: a.priorita, info: a.info, note: val("m-note"),
    });
    chiudiDrawer(); toast("Salvato"); aggiorna(r.scheda);
  };
  document.getElementById("m-elimina").onclick = async () => {
    if (!confirm(`Eliminare "${a.nome}" e tutto il suo storico? L'operazione non è reversibile.`)) return;
    await api.post("/api/elimina", { tabella: "aziende", id: a.id });
    chiudiDrawer(); toast("Azienda eliminata"); location.hash = "/aziende";
  };
}

function moduloFatturato() {
  const a = D.azienda;
  const anno = new Date().getFullYear();
  apriDrawer({
    titolo: "Dati aziendali e fatturato",
    sottotitolo: esc(a.nome),
    corpo: `
      <div class="gruppo-btn" style="margin-bottom:14px">
        <a class="btn" target="_blank" rel="noopener"
           href="${ricercaCamerale(a.nome, a.comune)}">Apri la ricerca camerale ↗</a>
      </div>
      <div class="aiuto" style="margin-bottom:16px">
        Cerca l'azienda, copia qui i dati che trovi e segna la fonte.
        Se è una ditta individuale o una società di persone il bilancio non esiste:
        lascia il fatturato a zero e metti la forma giuridica, è già un'informazione utile.
      </div>
      <div class="due">
        ${scelta("g-forma", "Forma giuridica", a.forma_giuridica,
          ["Ditta individuale", "SRL", "SRLS", "SNC", "SAS", "SPA",
           "Cooperativa", "Soc. agricola", "Associazione"], "— non so —")}
        ${campo("g-piva", "Partita IVA", a.piva, { segna: "11 cifre" })}
      </div>
      <div class="due">
        ${campo("g-fatt", "Fatturato €", a.fatturato || "", { tipo: "number",
          aiuto: "lascia vuoto se non è pubblico" })}
        ${scelta("g-anno", "Anno di riferimento", a.anno_fatturato,
          [anno - 1, anno - 2, anno - 3, anno - 4].map(String), "—")}
      </div>
      <div class="due">
        ${campo("g-dip", "Dipendenti", a.dipendenti || "", { tipo: "number" })}
        ${scelta("g-dim", "Taglia", a.dimensione, ["piccola", "media", "grande"], "— non valutata —")}
      </div>
      ${campo("g-fonte", "Dove hai letto il dato", a.fonte_fatturato,
        { segna: "ufficiocamerale.it, visura, il titolare stesso…" })}`,
    azioni: `<button class="btn primario" id="g-salva" style="flex:1">Salva</button>`,
  });
  document.getElementById("g-salva").onclick = async () => {
    const r = await api.post("/api/azienda", {
      id: a.id,
      forma_giuridica: val("g-forma"), piva: val("g-piva"),
      fatturato: numVal("g-fatt"), anno_fatturato: val("g-anno"),
      dipendenti: numVal("g-dip"), dimensione: val("g-dim"),
      fonte_fatturato: val("g-fonte"),
    });
    chiudiDrawer(); toast("Dati aziendali salvati"); aggiorna(r.scheda);
  };
}

function moduloAttivita(programmata) {
  const v = S.boot.vocabolari;
  apriDrawer({
    titolo: programmata ? "Programma follow-up" : "Registra contatto",
    sottotitolo: esc(D.azienda.nome),
    corpo: `
      ${scelta("a-tipo", "Tipo", programmata ? "Follow-up" : (D.azienda.canale || "Chiamata"), v.tipi_attivita)}
      ${programmata
        ? `<div class="due">
             ${campo("a-data", "Quando ricontattare", oggi(), { tipo: "date" })}
             ${campo("a-ora", "Ora (se serve)", "", { tipo: "time" })}
           </div>`
        : campo("a-data", "Data", oggi(), { tipo: "date" })}
      ${campo("a-oggetto", programmata ? "Cosa devi fare" : "Com'è andata",
        "", { segna: programmata ? "es. richiamare il titolare dopo le 15" : "es. titolare assente, richiama giovedì" })}
      ${area("a-note", "Dettagli", "")}
      ${programmata ? "" : `<div class="aiuto">Registrando un contatto l'azienda passa automaticamente allo stato “Contattato”.</div>`}`,
    azioni: `<button class="btn primario" id="a-salva" style="flex:1">${programmata ? "Programma" : "Registra"}</button>`,
  });
  document.getElementById("a-salva").onclick = async () => {
    const r = await api.post("/api/attivita", {
      azienda_id: D.azienda.id, opportunita_id: null, tipo: val("a-tipo"),
      oggetto: val("a-oggetto"), note: val("a-note"),
      data_prevista: val("a-data"), ora_prevista: programmata ? val("a-ora") : "",
      fatta_il: programmata ? null : val("a-data"),
      esito: programmata ? "" : val("a-oggetto"),
    });
    chiudiDrawer(); toast(programmata ? "Follow-up in agenda" : "Contatto registrato");
    aggiorna(r.scheda);
  };
}

/**
 * Registra la telefonata. Se in agenda c'era già un richiamo per questa
 * azienda lo chiudo con la stessa mossa, invece di lasciarlo lì in sospeso.
 */
function registraChiamata(att = null) {
  const inSospeso = att || D.attivita
    .filter((t) => !t.fatta_il && chiedeEsito(t))
    .sort((x, y) => String(x.data_prevista).localeCompare(String(y.data_prevista)))[0] || null;
  apriEsito({ azienda: D.azienda, attivita: inSospeso, dopo: (r) => aggiorna(r.scheda) });
}

async function completaAttivita(id) {
  const t = D.attivita.find((x) => x.id === id);
  if (t && chiedeEsito(t)) return registraChiamata(t);
  await api.post("/api/attivita/completa", { id, data: oggi(), esito: "" });
  D = await api.get(`/api/azienda/${D.azienda.id}`);
  toast("Segnata come fatta"); aggiorna();
}

function moduloOpportunita(o) {
  const v = S.boot.vocabolari;
  const imp = S.boot.impostazioni;
  apriDrawer({
    titolo: o ? "Modifica trattativa" : "Nuova trattativa",
    sottotitolo: esc(D.azienda.nome),
    corpo: `
      ${campo("o-titolo", "Titolo", o?.titolo || `Sito web — ${D.azienda.nome}`)}
      <div class="due">
        ${campo("o-valore", "Valore €", o?.valore ?? imp.prezzo_sito, { tipo: "number" })}
        ${scelta("o-fase", "Fase", o?.fase || "Primo contatto", v.fasi)}
      </div>
      <div class="due">
        ${campo("o-prob", "Probabilità %", o?.probabilita ?? 10, { tipo: "number",
          aiuto: "lascia vuoto per usare il valore standard della fase" })}
        ${campo("o-chiusura", "Chiusura prevista", o?.chiusura_prevista || "", { tipo: "date" })}
      </div>
      ${campo("o-motivo", "Motivo (se persa)", o?.motivo || "", { segna: "prezzo, non interessato, ha già un sito…" })}
      ${area("o-note", "Note", o?.note || "")}`,
    azioni: `<button class="btn primario" id="o-salva" style="flex:1">Salva</button>
      ${o ? `<button class="btn pericolo" id="o-elimina">Elimina</button>` : ""}`,
  });
  const fase = document.getElementById("o-fase");
  fase.onchange = () => { document.getElementById("o-prob").value = S.boot.vocabolari.prob_fase[fase.value] ?? 10; };
  document.getElementById("o-salva").onclick = async () => {
    const r = await api.post("/api/opportunita", {
      id: o?.id, azienda_id: D.azienda.id, titolo: val("o-titolo"),
      valore: numVal("o-valore"), fase: val("o-fase"),
      probabilita: numVal("o-prob"), chiusura_prevista: val("o-chiusura") || null,
      chiusa_il: o?.chiusa_il || null, esito: "", motivo: val("o-motivo"), note: val("o-note"),
    });
    chiudiDrawer(); toast("Trattativa salvata"); aggiorna(r.scheda);
  };
  const el = document.getElementById("o-elimina");
  if (el) el.onclick = async () => {
    if (!confirm("Eliminare la trattativa?")) return;
    const r = await api.post("/api/elimina", { tabella: "opportunita", id: o.id, azienda_id: D.azienda.id });
    chiudiDrawer(); toast("Eliminata"); aggiorna(r.scheda);
  };
}

function moduloContattoPersona(p) {
  apriDrawer({
    titolo: p ? "Modifica referente" : "Nuovo referente",
    sottotitolo: esc(D.azienda.nome),
    corpo: `${campo("p-nome", "Nome *", p?.nome || "")}
      <div class="due">${campo("p-ruolo", "Ruolo", p?.ruolo || "", { segna: "Titolare, socio, figlio…" })}
      ${campo("p-tel", "Telefono", p?.telefono || "", { tipo: "tel" })}</div>
      ${campo("p-email", "Email", p?.email || "", { tipo: "email" })}
      ${siNo("p-princ", "Referente principale", p?.principale ?? 1)}
      ${area("p-note", "Note", p?.note || "")}`,
    azioni: `<button class="btn primario" id="p-salva" style="flex:1">Salva</button>
      ${p ? `<button class="btn pericolo" id="p-elimina">Elimina</button>` : ""}`,
  });
  document.getElementById("p-salva").onclick = async () => {
    if (!val("p-nome")) return toast("Serve il nome", true);
    const r = await api.post("/api/contatto", {
      id: p?.id, azienda_id: D.azienda.id, nome: val("p-nome"), ruolo: val("p-ruolo"),
      telefono: val("p-tel"), email: val("p-email"),
      principale: +val("p-princ"), note: val("p-note"),
    });
    chiudiDrawer(); toast("Referente salvato"); aggiorna(r.scheda);
  };
  const e = document.getElementById("p-elimina");
  if (e) e.onclick = async () => {
    const r = await api.post("/api/elimina", { tabella: "contatti", id: p.id, azienda_id: D.azienda.id });
    chiudiDrawer(); toast("Eliminato"); aggiorna(r.scheda);
  };
}

function moduloContratto(ct) {
  const imp = S.boot.impostazioni;
  apriDrawer({
    titolo: ct ? "Modifica contratto" : "Registra contratto",
    sottotitolo: esc(D.azienda.nome),
    corpo: `
      <fieldset><legend>Accordo economico</legend>
        <div class="due">
          ${campo("k-firma", "Data firma *", ct?.data_firma || oggi(), { tipo: "date",
            aiuto: "da questa data partono rinnovi e assistenza" })}
          ${campo("k-importo", "Importo sito €", ct?.importo ?? imp.prezzo_sito, { tipo: "number" })}
        </div>
        <div class="due">
          ${campo("k-acconto", "Acconto €", ct?.acconto ?? 0, { tipo: "number" })}
          ${siNo("k-acconto-ok", "Acconto incassato", ct?.acconto_incassato ?? 0)}
        </div>
        <div class="due">
          ${campo("k-saldo", "Saldo €", ct?.saldo ?? 0, { tipo: "number" })}
          ${siNo("k-saldo-ok", "Saldo incassato", ct?.saldo_incassato ?? 0)}
        </div>
        <div class="due">
          ${siNo("k-assist", "Assistenza attiva", ct?.assistenza ?? 1)}
          ${campo("k-canone", "Canone assistenza €/anno", ct?.canone ?? imp.prezzo_assistenza, { tipo: "number" })}
        </div>
      </fieldset>
      <fieldset><legend>Dossier tecnico</legend>
        <div class="due">
          ${campo("k-dominio", "Dominio", ct?.dominio || "", { segna: "nomelocale.it" })}
          ${campo("k-provider", "Provider", ct?.provider || "", { segna: "Aruba / Netsons" })}
        </div>
        <div class="due">
          ${campo("k-url", "URL sito", ct?.url_sito || "", { segna: "https://…" })}
          ${campo("k-hosting", "Dominio + hosting €/anno", ct?.costo_hosting ?? imp.prezzo_hosting,
            { tipo: "number", aiuto: "lo paga il cliente al provider: serve solo per il promemoria" })}
        </div>
        <div class="due">
          ${campo("k-scad-dom", "Scadenza dominio", ct?.scadenza_dominio || "", { tipo: "date",
            aiuto: "se diversa dalla firma + 12 mesi" })}
          ${campo("k-gmail", "Gmail hub", ct?.gmail || "", { segna: "nomelocale@gmail.com" })}
        </div>
        ${siNo("k-gmb", "Google My Business attivo", ct?.gmb ?? 0)}
        ${area("k-note", "Note tecniche", ct?.note_tecniche || "", "EmailJS, DNS, particolarità… (niente password)")}
      </fieldset>`,
    azioni: `<button class="btn primario" id="k-salva" style="flex:1">Salva contratto</button>
      ${ct ? `<button class="btn pericolo" id="k-elimina">Elimina</button>` : ""}`,
  });
  document.getElementById("k-salva").onclick = async () => {
    const r = await api.post("/api/contratto", {
      id: ct?.id, azienda_id: D.azienda.id, opportunita_id: ct?.opportunita_id || null,
      data_firma: val("k-firma"), importo: numVal("k-importo"),
      acconto: numVal("k-acconto"), acconto_incassato: +val("k-acconto-ok"),
      saldo: numVal("k-saldo"), saldo_incassato: +val("k-saldo-ok"),
      assistenza: +val("k-assist"), canone: numVal("k-canone"),
      dominio: val("k-dominio"), provider: val("k-provider"),
      costo_hosting: numVal("k-hosting"), url_sito: val("k-url"),
      gmail: val("k-gmail"), gmb: +val("k-gmb"),
      scadenza_dominio: val("k-scad-dom") || null,
      note_tecniche: val("k-note"), stato: ct?.stato || "Attivo",
    });
    chiudiDrawer(); toast("Contratto salvato — scadenze aggiornate");
    tab = "scadenze"; aggiorna(r.scheda);
  };
  const e = document.getElementById("k-elimina");
  if (e) e.onclick = async () => {
    if (!confirm("Eliminare il contratto e le sue scadenze?")) return;
    const r = await api.post("/api/elimina", { tabella: "contratti", id: ct.id, azienda_id: D.azienda.id });
    chiudiDrawer(); toast("Contratto eliminato"); aggiorna(r.scheda);
  };
}

async function cambiaScadenza(id, stato) {
  await api.post("/api/scadenza/stato", { id, stato });
  D = await api.get(`/api/azienda/${D.azienda.id}`);
  toast(stato === "Incassato" ? "Segnata come incassata" : "Riportata a prevista");
  aggiorna();
}

// ------------------------------------------------------------- preventivo
function moduloPreventivo() {
  const imp = S.boot.impostazioni;
  const voci = [
    { titolo: "Sito web vetrina", dettaglio: "Progettazione, sviluppo, ottimizzazione mobile e SEO di base, pubblicazione", qta: 1, prezzo: +imp.prezzo_sito },
    { titolo: "Dominio + hosting — primo anno", dettaglio: "Registrazione dominio e spazio web", qta: 1, prezzo: +imp.prezzo_hosting },
    { titolo: "Assistenza e aggiornamenti", dettaglio: `Primi ${imp.mesi_assistenza_inclusa} mesi inclusi, poi ${imp.prezzo_assistenza}€/anno`, qta: 1, prezzo: 0 },
  ];
  const disegnaVoci = () => voci.map((v, i) => `
    <fieldset style="margin-bottom:10px"><legend>Voce ${i + 1}</legend>
      ${campo(`v-t-${i}`, "Titolo", v.titolo)}
      ${campo(`v-d-${i}`, "Dettaglio", v.dettaglio)}
      <div class="due">${campo(`v-q-${i}`, "Quantità", v.qta, { tipo: "number" })}
        ${campo(`v-p-${i}`, "Prezzo €", v.prezzo, { tipo: "number" })}</div>
      <button class="btn mini pericolo" data-rimuovi="${i}">Rimuovi voce</button>
    </fieldset>`).join("");

  const corpo = () => `
    <div class="due">${campo("q-data", "Data", oggi(), { tipo: "date" })}
      ${campo("q-validita", "Validità (giorni)", 30, { tipo: "number" })}</div>
    <div id="q-voci">${disegnaVoci()}</div>
    <button class="btn" id="q-aggiungi">+ Aggiungi voce</button>
    ${area("q-note", "Note per il cliente", "")}
    <div class="aiuto" style="margin-top:8px">${esc(imp.nota_fiscale)}</div>`;

  apriDrawer({
    titolo: "Nuovo preventivo", sottotitolo: esc(D.azienda.nome), corpo: corpo(),
    azioni: `<button class="btn primario" id="q-salva" style="flex:1">Genera preventivo</button>`,
  });

  const collega = () => {
    document.getElementById("q-aggiungi").onclick = () => {
      leggiVoci(); voci.push({ titolo: "", dettaglio: "", qta: 1, prezzo: 0 });
      document.getElementById("q-voci").innerHTML = disegnaVoci(); collega();
    };
    document.querySelectorAll("[data-rimuovi]").forEach((b) => b.onclick = () => {
      leggiVoci(); voci.splice(+b.dataset.rimuovi, 1);
      document.getElementById("q-voci").innerHTML = disegnaVoci(); collega();
    });
  };
  const leggiVoci = () => voci.forEach((v, i) => {
    v.titolo = val(`v-t-${i}`); v.dettaglio = val(`v-d-${i}`);
    v.qta = numVal(`v-q-${i}`) || 1; v.prezzo = numVal(`v-p-${i}`);
  });
  collega();

  document.getElementById("q-salva").onclick = async () => {
    leggiVoci();
    const totale = voci.reduce((t, v) => t + v.prezzo * v.qta, 0);
    const r = await api.post("/api/preventivo", {
      azienda_id: D.azienda.id, data: val("q-data"), validita: numVal("q-validita") || 30,
      voci, totale, stato: "Inviato", note: val("q-note"),
    });
    chiudiDrawer(); toast("Preventivo generato");
    tab = "preventivi"; aggiorna(r.scheda);
    location.hash = linkPreventivo(r.id);
  };
}
