// ============================================================================
// Dopo la telefonata, "Com'è andata?" si apre da solo.
//
// Quando tocchi Chiama (o WhatsApp) su un'azienda, l'app si segna chi stavi
// chiamando. Il telefono passa all'app Telefono; quando torni nel CRM la
// pagina ridiventa visibile e si apre il pannello dell'esito, già col canale
// giusto. Se annulli la chiamata prima di uscire dall'app non succede niente.
// ============================================================================
import { api, esc, telPulito, whatsapp } from "./nucleo.js";
import { apriEsito, chiedeEsito } from "./esito.js";

let inAttesa = null;   // { az, att, canale, quando, uscito }
let ricarica = () => {};

/** Attributi da mettere su un link tel:/WhatsApp perché l'esito si apra al ritorno. */
export const segnaChiamata = (aziendaId, attivitaId = "") =>
  ` data-az="${+aziendaId || ""}" data-att="${+attivitaId || ""}"`;

/** I due bottoni grandi Chiama / WhatsApp, pronti. */
export function bottoniChiama(telefono, aziendaId, attivitaId = "", classe = "btn") {
  const tel = telPulito(telefono);
  const wa = whatsapp(telefono);
  return `${tel ? `<a class="${classe} primario" href="tel:${esc(tel)}"${segnaChiamata(aziendaId, attivitaId)}
      onclick="event.stopPropagation()">Chiama</a>` : ""}
    ${wa ? `<a class="${classe} wa" href="${esc(wa)}" target="_blank" rel="noopener"${segnaChiamata(aziendaId, attivitaId)}
      onclick="event.stopPropagation()">WhatsApp</a>` : ""}`;
}

export function avviaRitornoChiamata(dopoSalvataggio) {
  ricarica = dopoSalvataggio || ricarica;

  // in fase di cattura: arriva prima degli stopPropagation delle righe
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest && ev.target.closest("a[href]");
    if (!a || !a.dataset.az) return;
    const h = a.getAttribute("href");
    const canale = h.startsWith("tel:") ? "Chiamata" : h.includes("wa.me/") ? "WhatsApp" : null;
    if (!canale) return;
    inAttesa = { az: +a.dataset.az, att: +a.dataset.att || null, canale,
                 quando: Date.now(), uscito: false };
  }, true);

  document.addEventListener("visibilitychange", () => {
    if (!inAttesa) return;
    if (document.visibilityState === "hidden") { inAttesa.uscito = true; return; }
    const p = inAttesa;
    // tornato senza essere mai uscito, o dopo ore: non è il ritorno da quella chiamata
    if (!p.uscito || Date.now() - p.quando > 3 * 3600 * 1000) { inAttesa = null; return; }
    inAttesa = null;
    setTimeout(() => apriDopoChiamata(p), 350);
  });
}

async function apriDopoChiamata(p) {
  const s = await api.get(`/api/azienda/${p.az}`);
  const a = s.azienda;
  // il richiamo che stavo facendo: quello toccato, oppure il primo in sospeso
  let att = p.att ? s.attivita.find((t) => t.id === p.att && !t.fatta_il) : null;
  if (!att) {
    att = s.attivita.filter((t) => !t.fatta_il && chiedeEsito(t))
      .sort((x, y) => String(x.data_prevista).localeCompare(String(y.data_prevista)))[0] || null;
  }
  apriEsito({
    azienda: { id: a.id, nome: a.nome, comune: a.comune, telefono: a.telefono, tentativi: a.tentativi },
    attivita: att, canale: p.canale,
    dopo: (r) => ricarica(r),
  });
}
