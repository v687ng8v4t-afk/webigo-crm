import { S, api, esc, campo, area, val, toast, dataIt } from "../nucleo.js";
import { salvaBackup, giorniDalBackup, importaFile, copieInterne, tornaACopia } from "../archivio.js";

export async function render(el, parametri = []) {
  const i = S.boot.impostazioni;
  const gb = giorniDalBackup();
  const copie = await copieInterne();

  el.innerHTML = `
    <div class="intestazione">
      <div class="cresci"><h1>Impostazioni</h1>
        <p>Listino, dati per i preventivi e gestione dei dati.</p></div>
    </div>

    <div class="griglia g2">
      <div class="pannello"><header><h3>Listino standard</h3></header><div class="corpo">
        <div class="due">
          ${campo("s-sito", "Sito vetrina €", i.prezzo_sito, { tipo: "number" })}
          ${campo("s-assist", "Assistenza €/anno", i.prezzo_assistenza, { tipo: "number" })}
        </div>
        <div class="due">
          ${campo("s-host", "Dominio + hosting €/anno", i.prezzo_hosting, { tipo: "number" })}
          ${campo("s-mesi", "Mesi assistenza inclusi", i.mesi_assistenza_inclusa, { tipo: "number",
            aiuto: "l'assistenza a pagamento parte dal mese successivo" })}
        </div>
        <div class="aiuto">Cambiando questi valori si ricalcolano le scadenze future
          non ancora incassate.</div>
      </div></div>

      <div class="pannello"><header><h3>Dati per i preventivi</h3></header><div class="corpo">
        <div class="due">
          ${campo("s-nome", "Nome attività", i.azienda_nome)}
          ${campo("s-sotto", "Sottotitolo", i.azienda_sottotitolo)}
        </div>
        <div class="due">
          ${campo("s-email", "Email", i.azienda_email, { tipo: "email" })}
          ${campo("s-tel", "Telefono", i.azienda_telefono, { tipo: "tel" })}
        </div>
        ${campo("s-piva", "Partita IVA", i.azienda_piva)}
        ${area("s-fiscale", "Dicitura fiscale", i.nota_fiscale)}
      </div></div>
    </div>

    <div class="gruppo-btn" style="margin-bottom:18px">
      <button class="btn primario" id="s-salva">Salva impostazioni</button>
    </div>

    <div class="pannello" id="pannello-backup"><header><h3>I tuoi dati e il backup</h3></header><div class="corpo">
      <p style="margin-bottom:12px">I dati stanno <b>solo su questo telefono</b>: niente server, niente costi.
        Se perdi o cambi telefono, li recuperi dall'ultimo backup salvato.
        Premi <b>Salva backup</b> una volta alla settimana e mettilo su iCloud Drive o Google Drive.</p>
      <div class="dati-griglia">
        <div class="dato"><span>Ultimo backup su file</span><b>${
          gb === null ? '<span class="scaduto">mai</span>' : gb === 0 ? "oggi" : gb === 1 ? "ieri"
          : `<span class="${gb >= 7 ? "scaduto" : ""}">${gb} giorni fa</span>`}</b></div>
        <div class="dato"><span>Salvataggio sul telefono</span><b>automatico, a ogni modifica</b></div>
        <div class="dato"><span>Copie di sicurezza interne</span><b>${copie.length} (una al giorno)</b></div>
      </div>
      <div class="gruppo-btn" style="margin-top:14px">
        <button class="btn primario" id="s-backup">Salva backup</button>
        <label class="btn">Ripristina da un file
          <input type="file" id="s-ripristina" accept=".db,application/octet-stream,application/x-sqlite3" hidden></label>
        <a class="btn" href="#/esporta">Esporta le aziende in CSV</a>
      </div>
      ${copie.length ? `<details style="margin-top:14px"><summary>Torna a una copia interna dei giorni scorsi</summary>
        <div class="gruppo-btn" style="margin-top:8px">${copie.map((c) =>
          `<button class="btn mini" data-copia="${c}">${dataIt(c)}</button>`).join("")}</div>
        <div class="aiuto">Serve se hai cancellato qualcosa per sbaglio. Quello che hai fatto dopo quella data si perde.</div>
      </details>` : ""}
      <div class="aiuto" style="margin-top:12px">
        Le password degli account clienti non vanno salvate qui: usa il portachiavi.
      </div>
    </div></div>`;

  document.getElementById("s-salva").onclick = async () => {
    const r = await api.post("/api/impostazioni", {
      prezzo_sito: val("s-sito"), prezzo_assistenza: val("s-assist"),
      prezzo_hosting: val("s-host"), mesi_assistenza_inclusa: val("s-mesi"),
      azienda_nome: val("s-nome"), azienda_sottotitolo: val("s-sotto"),
      azienda_email: val("s-email"), azienda_telefono: val("s-tel"),
      azienda_piva: val("s-piva"), nota_fiscale: val("s-fiscale"),
    });
    S.boot.impostazioni = r.impostazioni;
    toast("Impostazioni salvate");
  };

  document.getElementById("s-backup").onclick = async () => {
    const r = await salvaBackup();
    if (r !== "annullato") { toast("Backup salvato"); render(el); }
  };
  document.getElementById("s-ripristina").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (!confirm(`Sostituire i dati del telefono con il file "${f.name}"?`)) return;
    try {
      await importaFile(f);
      toast("Dati ripristinati");
      setTimeout(() => location.reload(), 600);
    } catch (err) { toast(err.message, true); }
  };
  el.querySelectorAll("[data-copia]").forEach((b) => b.onclick = async () => {
    if (!confirm(`Tornare ai dati del ${dataIt(b.dataset.copia)}? Le modifiche successive si perdono.`)) return;
    await tornaACopia(b.dataset.copia);
    toast("Fatto"); setTimeout(() => location.reload(), 600);
  });
  if (parametri[0] === "backup") {
    setTimeout(() => document.getElementById("pannello-backup")?.scrollIntoView({ block: "start" }), 80);
  }
}
