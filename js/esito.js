// ============================================================================
// Esito della telefonata — un salvataggio solo
//
// Prima servivano due passaggi per ogni chiamata: chiudere l'attività e poi
// creare il richiamo. A quaranta telefonate al giorno erano ottanta
// salvataggi. Qui si sceglie com'è andata e il CRM scrive già il resto:
// il richiamo con la sua data, lo stato dell'azienda, la trattativa.
//
// Lo usano sia la scheda azienda sia l'agenda, per questo sta per conto suo.
// ============================================================================
import { S, api, esc, oggi, giornoLocale, dataIt, quando, giorni, toast,
         apriDrawer, chiudiDrawer, campo, scelta, area, val } from "./nucleo.js";

/**
 * Un'attività a cui ha senso chiedere "com'è andata?".
 * Un appuntamento o una consegna si spuntano e basta: lì non c'è un esito da
 * scegliere né un richiamo da programmare a tavolino.
 */
const SENZA_ESITO = ["Appuntamento", "Visita", "Consegna sito", "Invio preventivo", "Nota"];
export const chiedeEsito = (t) => !SENZA_ESITO.includes(t.tipo);

// L'ora nel fuso di chi sta telefonando (il giorno lo fa giornoLocale).
// Mai toISOString(): quello è UTC, e all'una di notte scriverebbe ieri.
const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}`
                  + `:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * Da un bottone del "quando" a [giorno, ora]. Il conto parte da adesso, non
 * da mezzanotte: "fra 2 ore" alle 10:20 vuol dire le 12:30 di oggi.
 * `scegli` non calcola niente: i campi restano vuoti e li riempie l'utente.
 */
function calcolaQuando(cod) {
  const d = new Date();
  if (cod === "2h") d.setHours(d.getHours() + 2);
  else if (cod === "pomeriggio") {
    if (d.getHours() < 15) d.setHours(15, 0, 0, 0);
    else d.setHours(d.getHours() + 2);          // pomeriggio già passato
  } else if (cod === "1g") d.setDate(d.getDate() + 1);
  else if (cod === "3g") d.setDate(d.getDate() + 3);
  else if (cod === "7g") d.setDate(d.getDate() + 7);
  else return null;
  // ai quarti d'ora: "12:30" si legge, "12:07" sembra un errore
  if (d.getMinutes() % 15) d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return [giornoLocale(d), hhmm(d)];
}

/** "domani alle 12:30", per il bottone di salvataggio e il messaggino. */
const leggibile = (data, ora) =>
  !data ? "" : quando(data) + (ora ? " alle " + ora : "");

/**
 * @param azienda   la scheda azienda ({id, nome, telefono, comune})
 * @param attivita  il richiamo che sto chiudendo, se ne stavo lavorando uno
 * @param dopo      cosa fare dopo il salvataggio: riceve la risposta dell'API
 */
/** Come l'ho contattato: diventa il tipo dell'attività registrata. */
const CANALI_ESITO = [
  { tipo: "Chiamata", eti: "Telefono" }, { tipo: "WhatsApp", eti: "WhatsApp" },
  { tipo: "Visita", eti: "Di persona" }, { tipo: "Email", eti: "Email" },
];

export function apriEsito({ azienda, attivita = null, dopo, canale = null }) {
  const esiti = S.boot.vocabolari.esiti_chiamata || [];
  const v = S.boot.vocabolari;
  const rapidi = v.quando_rapido || [];
  const max = v.tentativi_max || 5;
  const tentativi = +(azienda.tentativi || 0);   // buche di fila già registrate
  let sel = null;
  let canaleSel = canale
    || (CANALI_ESITO.some((c) => c.tipo === attivita?.tipo) ? attivita.tipo : "Chiamata");

  const bottone = (e, i) => `
    <button type="button" class="esito ${e.chiude ? "chiude" : ""}" data-cod="${e.cod}">
      <span class="tasto">${i + 1}</span>
      <span><b>${esc(e.eti)}</b><small>${esc(e.spiega)}</small></span>
    </button>`;

  const aperti = esiti.filter((e) => !e.chiude);
  const chiusi = esiti.filter((e) => e.chiude);

  apriDrawer({
    titolo: "Com'è andata?",
    sottotitolo: esc(azienda.nome) + (azienda.comune ? " · " + esc(azienda.comune) : ""),
    corpo: `
      ${attivita ? `<div class="aiuto" style="margin:-4px 0 12px">
        Stai chiudendo il richiamo <b>${esc(attivita.oggetto || attivita.tipo)}</b>${
          attivita.data_prevista
            ? ` previsto per ${esc(dataIt(attivita.data_prevista))}${
                giorni(attivita.data_prevista) < 0 ? " (arretrato)" : ""}` : ""}.
        </div>` : ""}

      <div class="canali" role="group" aria-label="Come l'hai contattato">
        ${CANALI_ESITO.map((c) => `<button type="button" class="chip ${c.tipo === canaleSel ? "on" : ""}"
          data-canale="${c.tipo}">${c.eti}</button>`).join("")}
      </div>

      <div class="esiti">${aperti.map((e, i) => bottone(e, i)).join("")}</div>
      <div class="esiti-sep">Chiude la partita</div>
      <div class="esiti">${chiusi.map((e, i) => bottone(e, aperti.length + i)).join("")}</div>

      <div id="es-seguito"></div>
      ${area("es-note", "Cosa ti ha detto", "",
             "Scrivi o detta col microfono della tastiera")}`,
    azioni: `<button class="btn primario" id="es-salva" style="flex:1" disabled>
               Scegli com'è andata</button>
             <button class="btn" id="es-annulla">Annulla</button>`,
  });

  const box = document.getElementById("es-seguito");
  const salva = document.getElementById("es-salva");
  document.getElementById("es-annulla").onclick = chiudiDrawer;

  function scegli(cod) {
    sel = esiti.find((e) => e.cod === cod) || null;
    document.querySelectorAll(".esito").forEach((b) =>
      b.classList.toggle("on", b.dataset.cod === cod));
    if (!sel) return;

    // Il tentativo a vuoto che sto per registrare, contando quelli di fila.
    const alVuoto = !sel.contatto;
    const conta = alVuoto ? tentativi + 1 : 0;
    const troppi = alVuoto && conta >= max && !sel.chiude;

    box.innerHTML = sel.proposta === null
      ? `<div class="aiuto" style="margin:2px 0 14px">
           Non metto niente in agenda: l'azienda esce dal giro delle chiamate.</div>`
      : `${troppi ? `<div class="avviso">
           <b>${conta}° buco di fila.</b> Con questo hai provato ${conta} volte senza
           parlare con nessuno. Puoi archiviarla e liberare il giro: la scheda resta,
           passa a “Perso”.
           <label class="spunta"><input type="checkbox" id="es-archivia">
             Archivia invece di richiamare</label>
         </div>` : ""}
         <div class="pannello" id="es-box-quando" style="margin:2px 0 14px">
           <div class="corpo stretto" style="padding-top:12px">
             <div class="quando-rapido">${rapidi.map((r) => `
               <button type="button" class="chip" data-q="${r.cod}">${esc(r.eti)}</button>`).join("")}
             </div>
             <div class="due">
               ${campo("es-data", "Giorno", "", { tipo: "date" })}
               ${campo("es-ora", "Ora", "", { tipo: "time" })}
             </div>
             ${scelta("es-tipo", "Come", sel.tipo_seg, v.tipi_attivita)}
             ${campo("es-oggetto", "Cosa devi fare", sel.seguito)}
             <div class="aiuto" style="margin:-6px 0 12px">
               Svuota il giorno se non vuoi mettere niente in agenda.</div>
           </div>
         </div>`;

    box.querySelectorAll("[data-q]").forEach((b) =>
      b.onclick = () => impostaQuando(b.dataset.q));
    ["es-data", "es-ora"].forEach((id) => {
      const c = document.getElementById(id);
      // Toccando i campi a mano nessun bottone resta acceso: quello che vale è
      // quello che c'è scritto, non quello che avevo proposto io.
      if (c) c.oninput = () => {
        box.querySelectorAll("[data-q]").forEach((b) => b.classList.remove("on"));
        etichettaSalva();
      };
    });

    const arch = document.getElementById("es-archivia");
    if (arch) arch.onchange = () => {
      document.getElementById("es-box-quando").style.display = arch.checked ? "none" : "";
      etichettaSalva();
    };

    if (sel.proposta) impostaQuando(sel.proposta);
    salva.disabled = false;
    etichettaSalva();
  }

  /** Riempie giorno e ora dal bottone scelto (o li svuota, con "data e ora…"). */
  function impostaQuando(cod) {
    box.querySelectorAll("[data-q]").forEach((b) =>
      b.classList.toggle("on", b.dataset.q === cod));
    const d = document.getElementById("es-data");
    const o = document.getElementById("es-ora");
    if (!d || !o) return;
    const calc = calcolaQuando(cod);
    if (calc) { [d.value, o.value] = calc; } else { d.value = ""; o.value = ""; d.focus(); }
    etichettaSalva();
  }

  function etichettaSalva() {
    if (!sel) return;
    if (document.getElementById("es-archivia")?.checked) {
      salva.textContent = "Registra e archivia";
      return;
    }
    const q = leggibile(val("es-data"), val("es-ora"));
    salva.textContent = sel.proposta === null ? "Registra e chiudi"
                      : q ? `Registra e richiama ${q}` : "Registra senza richiamo";
  }

  document.querySelectorAll(".esito").forEach((b) =>
    b.onclick = () => scegli(b.dataset.cod));
  document.querySelectorAll("[data-canale]").forEach((b) =>
    b.onclick = () => {
      canaleSel = b.dataset.canale;
      document.querySelectorAll("[data-canale]").forEach((x) =>
        x.classList.toggle("on", x === b));
    });

  salva.onclick = async () => {
    if (!sel) return toast("Scegli com'è andata", true);
    salva.disabled = true;
    try {
      const r = await api.post("/api/chiamata", {
        azienda_id: azienda.id,
        attivita_id: attivita ? attivita.id : null,
        esito: sel.cod, data: oggi(), tipo: canaleSel,
        note: val("es-note"),
        seguito_data: val("es-data"), seguito_ora: val("es-ora"),
        seguito_tipo: val("es-tipo"), seguito_oggetto: val("es-oggetto"),
        archivia: !!document.getElementById("es-archivia")?.checked,
      });
      const q = leggibile(val("es-data"), val("es-ora"));
      chiudiDrawer();
      toast(r.archiviata ? "Archiviata dopo " + r.tentativi + " tentativi"
          : r.id_seguito ? `Registrato · richiamo ${q}` : "Registrato");
      dopo && dopo(r);
    } catch (e) {
      salva.disabled = false;
      toast(e.message || "Non ha salvato", true);
    }
  };

  // Scorciatoie: i numeri scelgono l'esito, Invio salva. Serve a chi fa
  // quaranta chiamate di fila e tiene le mani sulla tastiera.
  const tasti = (ev) => {
    if (!document.getElementById("es-salva")) {   // drawer chiuso o cambiato
      document.removeEventListener("keydown", tasti); return;
    }
    // Mentre si scrive in un campo i numeri sono numeri, non scorciatoie.
    if (["TEXTAREA", "INPUT", "SELECT"].includes(ev.target.tagName)) {
      if (ev.key === "Enter" && ev.target.tagName !== "TEXTAREA" && sel) {
        ev.preventDefault(); salva.click();
      }
      return;
    }
    const n = parseInt(ev.key, 10);
    if (n >= 1 && n <= esiti.length) {
      ev.preventDefault();
      scegli([...aperti, ...chiusi][n - 1].cod);
    }
    if (ev.key === "Enter" && sel) { ev.preventDefault(); salva.click(); }
  };
  document.addEventListener("keydown", tasti);
}
