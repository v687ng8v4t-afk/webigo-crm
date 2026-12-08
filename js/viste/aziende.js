import { segnaChiamata } from "../chiamata.js";
import { S, api, esc, numIt, etiStato, quando, giorni, telPulito, whatsapp,
         vuotoMsg, toast, linkGoogle, linkMaps, url } from "../nucleo.js";

const F = {
  q: "", stato: "", zona: "", canale: "", provincia: "", comune_id: "",
  senza_sito: "", con_telefono: "",
  mai_contattati: "", sort: "nome", offset: 0, limit: 100,
};

// Elenco dei comuni della provincia scelta, per il secondo menu.
// Si ricarica solo quando cambia la provincia.
let comuniProv = [];
async function caricaComuni() {
  const p = new URLSearchParams();
  if (F.provincia) p.set("provincia", F.provincia);
  const r = await api.get("/api/comuni?" + p);
  comuniProv = r.comuni;
  if (!S.cache.province) S.cache.province = r.province;
}

export async function render(el, parametri) {
  if (parametri && parametri[0] === "zona") F.zona = decodeURIComponent(parametri[1] || "");
  if (parametri && parametri[0] === "comune") {
    Object.assign(F, { comune_id: decodeURIComponent(parametri[1] || ""),
                       q: "", zona: "", stato: "", offset: 0 });
  }
  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Aziende</h1>
        <p>Il bacino completo: lead, prospect e clienti in un unico elenco.</p></div>
      <div class="gruppo-btn">
        <a class="btn" href="#/esporta">Esporta CSV</a>
        <button class="btn primario" onclick="moduloNuovaAzienda()">+ Nuova</button>
      </div>
    </div>
    <div id="filtri"></div>
    <div class="pannello"><div id="tab"></div></div>`;
  await caricaComuni();
  // arrivando dalla sezione Comuni la provincia non è ancora scelta: la deduco
  if (F.comune_id && !F.provincia) {
    const c = comuniProv.find((x) => x.codice === F.comune_id);
    if (c) { F.provincia = c.provincia; await caricaComuni(); }
  }
  disegnaFiltri();
  await carica();
}

function disegnaFiltri() {
  const v = S.boot.vocabolari;
  document.getElementById("filtri").innerHTML = `
    <div class="filtri">
      <input type="search" id="f-q" placeholder="Cerca nome, comune, via, telefono…" value="${esc(F.q)}">
      <select id="f-stato"><option value="">Tutti gli stati</option>
        ${v.stati_azienda.map((s) => `<option ${F.stato === s ? "selected" : ""}>${s}</option>`).join("")}</select>
      <select id="f-prov"><option value="">Tutte le province</option>
        ${(S.cache.province || []).filter((p) => p.n > 0 || F.provincia === p.sigla)
          .map((p) => `<option value="${p.sigla}" ${F.provincia === p.sigla ? "selected" : ""}
            >${esc(p.nome)}</option>`).join("")}</select>
      <select id="f-comune"><option value="">Tutti i comuni</option>
        ${comuniProv.map((c) => `<option value="${c.codice}" ${F.comune_id === c.codice ? "selected" : ""}
          >${esc(c.nome)} (${numIt(c.n)})</option>`).join("")}</select>
      <select id="f-zona"><option value="">Tutte le zone</option>
        ${v.zone.map((z) => `<option ${F.zona === z ? "selected" : ""}>${esc(z)}</option>`).join("")}</select>
      <select id="f-sort">
        ${[["nome", "Nome A→Z"], ["comune", "Comune"], ["zona", "Zona"], ["stato", "Stato"],
           ["recente", "Modificate di recente"], ["attivita", "Ultimo contatto"],
           ["via", "Via per via (giro a piedi)"]]
          .map(([v2, t]) => `<option value="${v2}" ${F.sort === v2 ? "selected" : ""}>${t}</option>`).join("")}
      </select>
      <button class="chip ${F.senza_sito ? "on" : ""}" id="c-sito">Senza sito</button>
      <button class="chip ${F.con_telefono ? "on" : ""}" id="c-tel">Con telefono</button>
      <button class="chip ${F.mai_contattati ? "on" : ""}" id="c-mai">Mai contattate</button>
      ${(F.q || F.stato || F.zona || F.provincia || F.comune_id
         || F.senza_sito || F.con_telefono || F.mai_contattati)
        ? `<button class="btn mini pulito" id="c-reset">Azzera filtri</button>` : ""}
    </div>
    <div id="suggerimento"></div>`;

  const q = document.getElementById("f-q");
  let t = null;
  q.oninput = () => { clearTimeout(t); t = setTimeout(() => { F.q = q.value; F.offset = 0; carica(); }, 220); };
  document.getElementById("f-stato").onchange = (e) => { F.stato = e.target.value; F.offset = 0; carica(); };
  // cambiando provincia il comune scelto non c'entra più niente: si azzera
  document.getElementById("f-prov").onchange = async (e) => {
    F.provincia = e.target.value; F.comune_id = ""; F.offset = 0;
    await caricaComuni(); disegnaFiltri(); carica();
  };
  document.getElementById("f-comune").onchange = (e) => { F.comune_id = e.target.value; F.offset = 0; carica(); };
  document.getElementById("f-zona").onchange = (e) => { F.zona = e.target.value; F.offset = 0; carica(); };
  document.getElementById("f-sort").onchange = (e) => { F.sort = e.target.value; F.offset = 0; carica(); };
  const commuta = (id, chiave) => {
    const b = document.getElementById(id);
    if (b) b.onclick = () => { F[chiave] = F[chiave] ? "" : "1"; F.offset = 0; disegnaFiltri(); carica(); };
  };
  commuta("c-sito", "senza_sito"); commuta("c-tel", "con_telefono"); commuta("c-mai", "mai_contattati");
  const r = document.getElementById("c-reset");
  if (r) r.onclick = async () => {
    Object.assign(F, { q: "", stato: "", zona: "", provincia: "", comune_id: "",
                       senza_sito: "", con_telefono: "", mai_contattati: "", offset: 0 });
    await caricaComuni(); disegnaFiltri(); carica();
  };
}

/* Se quello che hai scritto è il nome di un comune, invece di lasciarti in mezzo
 * a risultati sparsi ti propone di guardare solo quel comune. */
function suggerisciComune(sugg) {
  const box = document.getElementById("suggerimento");
  if (!box) return;
  if (!sugg || F.comune_id === sugg.codice) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="pannello" style="margin-bottom:12px"><div class="corpo"
      style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px">
    <span><b>${esc(sugg.nome)}</b> <span class="secondario">è un comune</span></span>
    <button class="btn mini primario" id="s-filtra">Mostra solo ${esc(sugg.nome)}</button>
  </div></div>`;
  document.getElementById("s-filtra").onclick = async () => {
    Object.assign(F, { comune_id: sugg.codice, q: "", offset: 0 });
    const c = comuniProv.find((x) => x.codice === sugg.codice);
    if (c && !F.provincia) { F.provincia = c.provincia; await caricaComuni(); }
    disegnaFiltri(); carica();
  };
}

async function carica() {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(F)) if (v !== "" && v !== null) p.set(k, v);
  const box = document.getElementById("tab");
  box.innerHTML = `<div class="vuoto">Carico…</div>`;
  const r = await api.get("/api/aziende?" + p);
  suggerisciComune(r.comune_suggerito);

  if (!r.aziende.length) {
    // capita di cercare con un filtro rimasto acceso da prima: meglio dirlo
    const attivi = [
      F.comune_id && (comuniProv.find((c) => c.codice === F.comune_id)?.nome || "comune"),
      F.provincia && (S.cache.province || []).find((p) => p.sigla === F.provincia)?.nome,
      F.stato, F.zona,
      F.senza_sito && "senza sito", F.con_telefono && "con telefono",
      F.mai_contattati && "mai contattate",
    ].filter(Boolean);
    box.innerHTML = vuotoMsg("Nessun risultato",
      attivi.length ? "Sono attivi questi filtri: " + attivi.join(", ") + "."
                    : "Prova a cercare qualcos'altro.")
      + (attivi.length ? `<div style="text-align:center;padding-bottom:18px">
          <button class="btn mini" id="v-azzera">Togli i filtri</button></div>` : "");
    const b = document.getElementById("v-azzera");
    if (b) b.onclick = async () => {
      Object.assign(F, { stato: "", zona: "", provincia: "", comune_id: "",
                         senza_sito: "", con_telefono: "", mai_contattati: "", offset: 0 });
      await caricaComuni(); disegnaFiltri(); carica();
    };
    return;
  }

  const da = F.offset + 1, a = Math.min(F.offset + F.limit, r.totale);
  box.innerHTML = `
    <header style="padding:11px 16px;border-bottom:1px solid var(--bordo);display:flex;align-items:center;gap:10px">
      <h3 style="flex:1">${numIt(r.totale)} aziende — mostrate ${da}-${a}</h3>
      <button class="btn mini" id="p-prec" ${F.offset === 0 ? "disabled" : ""}>←</button>
      <button class="btn mini" id="p-succ" ${a >= r.totale ? "disabled" : ""}>→</button>
    </header>
    <div class="tabella-scroll"><table>
      <thead><tr>
        <th>Azienda</th><th>Verifica</th><th>Zona</th><th>Telefono</th><th>Stato</th>
        <th>Contatti</th><th>Prossima azione</th>
      </tr></thead>
      <tbody>${r.aziende.map(riga).join("")}</tbody>
    </table></div>`;

  const prec = document.getElementById("p-prec"), succ = document.getElementById("p-succ");
  prec.onclick = () => { F.offset = Math.max(0, F.offset - F.limit); carica(); window.scrollTo(0, 0); };
  succ.onclick = () => { F.offset += F.limit; carica(); window.scrollTo(0, 0); };
}

function riga(a) {
  const g = a.prossima ? giorni(a.prossima) : null;
  const cls = g === null ? "" : g < 0 ? "scaduto" : g === 0 ? "imminente" : "";
  const wa = whatsapp(a.telefono);
  return `<tr class="clic" onclick="vai('/azienda/${a.id}')">
    <td><div class="principale">${esc(a.nome)}</div>
      <div class="secondario">${esc(a.comune)}${a.tipologia ? " · " + esc(a.tipologia) : ""}
      ${(a.ha_sito || "").toLowerCase().startsWith("s") ? "" : ' · <span style="color:var(--acc)">senza sito</span>'}</div></td>
    <td style="white-space:nowrap">
      <a class="btn mini" title="Scheda Google: sito, telefono, orari, recensioni"
         href="${linkGoogle(a.nome, a.comune)}" target="_blank" rel="noopener"
         onclick="event.stopPropagation()">Google</a>
      <a class="btn mini" title="Apri su Maps"
         href="${linkMaps(a.nome, a.indirizzo, a.comune)}" target="_blank" rel="noopener"
         onclick="event.stopPropagation()">Maps</a></td>
    <td class="secondario">${esc(a.zona || "—")}</td>
    <td>${a.telefono ? `<a href="tel:${telPulito(a.telefono)}"${segnaChiamata(a.id)} onclick="event.stopPropagation()">${esc(a.telefono)}</a>
      ${wa ? `<a href="${wa}" target="_blank" rel="noopener"${segnaChiamata(a.id)} onclick="event.stopPropagation()"
        style="margin-left:6px;color:var(--ok)" title="WhatsApp">✆</a>` : ""}`
      : '<span class="secondario">—</span>'}</td>
    <td>${etiStato(a.stato)}${a.fase ? `<div class="secondario" style="margin-top:3px">${esc(a.fase)}</div>` : ""}</td>
    <td class="n num secondario">${a.n_contatti || "—"}</td>
    <td class="${cls}">${a.prossima
      ? `${quando(a.prossima)}<div class="secondario">${esc(a.prossima_cosa || "")}</div>`
      : '<span class="secondario">—</span>'}</td>
  </tr>`;
}
