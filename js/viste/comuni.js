import { S, api, esc, numIt, vuotoMsg } from "../nucleo.js";

// Il territorio visto per comune: quante attività ci sono, quante sono ancora
// da chiamare e quanto è lontano. È da qui che si decide dove andare domani.

const F = { provincia: "", q: "", sort: "da_chiamare", vuoti: "" };

const km = (v) => (v === null || v === undefined ? "—" : String(v).replace(".", ",") + " km");

export async function render(el, parametri) {
  if (parametri && parametri[0]) F.provincia = decodeURIComponent(parametri[0]);
  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Comuni</h1>
        <p>Dove sei già arrivato e dove c'è ancora tutto da fare.</p></div>
    </div>
    <div id="filtri"></div>
    <div id="riepilogo"></div>
    <div class="pannello"><div id="tab"></div></div>`;
  disegnaFiltri();
  await carica();
}

function disegnaFiltri() {
  const prov = (S.cache.province || []).filter((p) => p.n > 0 || F.provincia === p.sigla);
  document.getElementById("filtri").innerHTML = `
    <div class="filtri">
      <input type="search" id="f-q" placeholder="Cerca comune…" value="${esc(F.q)}">
      <select id="f-prov"><option value="">Tutte le province</option>
        ${prov.map((p) => `<option value="${p.sigla}" ${F.provincia === p.sigla ? "selected" : ""}
          >${esc(p.nome)} (${numIt(p.n)})</option>`).join("")}</select>
      <select id="f-sort">
        ${[["da_chiamare", "Da chiamare"], ["km", "Più vicini"], ["attivita", "Più attività"],
           ["clienti", "Più clienti"], ["nome", "Nome A→Z"]]
          .map(([v, t]) => `<option value="${v}" ${F.sort === v ? "selected" : ""}>${t}</option>`).join("")}
      </select>
      <button class="chip ${F.vuoti ? "on" : ""}" id="c-vuoti"
        title="Mostra anche i comuni dove non hai ancora nessuna scheda">Anche i comuni vuoti</button>
    </div>`;

  const q = document.getElementById("f-q");
  let t = null;
  q.oninput = () => { clearTimeout(t); t = setTimeout(() => { F.q = q.value; carica(); }, 220); };
  document.getElementById("f-prov").onchange = (e) => { F.provincia = e.target.value; carica(); };
  document.getElementById("f-sort").onchange = (e) => { F.sort = e.target.value; carica(); };
  document.getElementById("c-vuoti").onclick = () => {
    F.vuoti = F.vuoti ? "" : "1"; disegnaFiltri(); carica();
  };
}

async function carica() {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(F)) if (v !== "") p.set(k, v);
  const box = document.getElementById("tab");
  box.innerHTML = `<div class="vuoto">Carico…</div>`;
  const r = await api.get("/api/comuni?" + p);
  // le province arrivano con la prima risposta: appena ci sono, il menu si riempie
  const prima = !S.cache.province;
  S.cache.province = r.province;
  if (prima) disegnaFiltri();

  const c = r.comuni;
  const somma = (k) => c.reduce((t, x) => t + (x[k] || 0), 0);
  document.getElementById("riepilogo").innerHTML = `
    <div class="griglia g4" style="margin-bottom:16px">
      <div class="kpi"><small>Comuni con almeno una scheda</small>
        <b class="num">${numIt(c.filter((x) => x.n > 0).length)}</b></div>
      <div class="kpi"><small>Attività censite</small><b class="num">${numIt(somma("n"))}</b></div>
      <div class="kpi evid"><small>Da chiamare</small><b class="num">${numIt(somma("n_da_chiamare"))}</b>
        <div class="sotto">senza sito e con un numero</div></div>
      <div class="kpi"><small>Mai lavorate</small>
        <b class="num">${numIt(somma("n") - somma("n_lavorate"))}</b>
        <div class="sotto">nessun contatto registrato</div></div>
    </div>`;

  if (!c.length) {
    box.innerHTML = vuotoMsg("Nessun comune", "Prova a togliere qualche filtro.");
    return;
  }

  box.innerHTML = `
    <header style="padding:11px 16px;border-bottom:1px solid var(--bordo)">
      <h3>${numIt(c.length)} comuni</h3></header>
    <div class="tabella-scroll"><table>
      <thead><tr>
        <th>Comune</th><th class="n">Distanza</th><th class="n">Attività</th>
        <th class="n">Senza sito</th><th class="n">Da chiamare</th>
        <th class="n">Lavorate</th><th class="n">Clienti</th>
      </tr></thead>
      <tbody>${c.map(riga).join("")}</tbody>
    </table></div>`;
}

function riga(c) {
  const nulla = c.n === 0;
  return `<tr class="${nulla ? "" : "clic"}" ${nulla ? "" :
      `onclick="vai('/aziende/comune/${c.codice}')"`}>
    <td><div class="principale">${esc(c.nome)}</div>
      <div class="secondario">${esc(c.provincia)}</div></td>
    <td class="n num secondario">${km(c.km_base)}</td>
    <td class="n num">${nulla ? '<span class="secondario">—</span>' : `<b>${numIt(c.n)}</b>`}</td>
    <td class="n num secondario">${c.n_senza_sito || "—"}</td>
    <td class="n num">${c.n_da_chiamare
      ? `<span class="eti e-acc">${numIt(c.n_da_chiamare)}</span>` : '<span class="secondario">—</span>'}</td>
    <td class="n num secondario">${c.n_lavorate || "—"}</td>
    <td class="n num">${c.n_clienti ? `<span class="eti e-ok">${c.n_clienti}</span>` : '<span class="secondario">—</span>'}</td>
  </tr>`;
}
