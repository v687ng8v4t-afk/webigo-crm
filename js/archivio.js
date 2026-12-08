// ============================================================================
// Webigo CRM — dove stanno i dati: nel telefono.
//
// Il database SQLite intero vive in IndexedDB (la memoria che il browser dà
// a ogni app). Si salva da solo dopo ogni modifica. In più:
//  - una copia di sicurezza al giorno, le ultime 5, sempre nel telefono;
//  - "Salva backup": il file .db da mettere su iCloud/Drive o mandarsi;
//  - "Ripristina": si ricarica un file .db (anche il backup del vecchio sito).
// ============================================================================
import { usaDatabase, creaSchema, controllaDatabase } from "./server.js";

const NOME_IDB = "webigo-crm";
const COPIE_DA_TENERE = 5;
let SQL = null;
let db = null;

// ------------------------------------------------------------ IndexedDB --
function apriIdb() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(NOME_IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("file");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function idb(modo, fn) {
  const d = await apriIdb();
  return new Promise((ok, ko) => {
    const tx = d.transaction("file", modo);
    const st = tx.objectStore("file");
    let ris;
    Promise.resolve(fn(st)).then((x) => { ris = x; });
    tx.oncomplete = () => { d.close(); ok(ris instanceof IDBRequest ? ris.result : ris); };
    tx.onerror = () => { d.close(); ko(tx.error); };
    tx.onabort = () => { d.close(); ko(tx.error || new Error("salvataggio interrotto")); };
  });
}
const leggiIdb = (k) => idb("readonly", (st) => st.get(k));
const scriviIdb = (k, v) => idb("readwrite", (st) => { st.put(v, k); });
const chiaviIdb = () => idb("readonly", (st) => st.getAllKeys());
const cancellaIdb = (k) => idb("readwrite", (st) => { st.delete(k); });

// ------------------------------------------------------------ metadati --
export const meta = () => JSON.parse(localStorage.getItem("crm-meta") || "{}");
const segnaMeta = (agg) => localStorage.setItem("crm-meta", JSON.stringify({ ...meta(), ...agg }));

// ------------------------------------------------------------- avvio --
async function caricaSqlJs() {
  if (SQL) return SQL;
  // vendor/sql-wasm.js è caricato in index.html e definisce initSqlJs
  SQL = await window.initSqlJs({ locateFile: (f) => "vendor/" + f });
  return SQL;
}

/** true se nel telefono c'è già un database, ed è stato aperto. */
export async function apri() {
  await caricaSqlJs();
  const byte = await leggiIdb("db");
  if (!byte) return false;
  attiva(new SQL.Database(new Uint8Array(byte)));
  copiaDelGiorno();
  return true;
}

function attiva(nuovo) {
  if (db) try { db.close(); } catch (_) {}
  db = nuovo;
  db.exec("PRAGMA foreign_keys=OFF");
  usaDatabase(db, salvaPresto);
  // chiede al telefono di non cancellare mai questi dati per fare spazio
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// ------------------------------------------------------ salvataggio --
let timer = null, inCorso = Promise.resolve();
function salvaPresto() {
  clearTimeout(timer);
  timer = setTimeout(salvaOra, 250);
}
export function salvaOra() {
  clearTimeout(timer);
  if (!db) return inCorso;
  const byte = db.export();
  inCorso = inCorso.then(() => scriviIdb("db", byte)).then(() => {
    segnaMeta({ salvato: new Date().toISOString() });
    document.body.classList.remove("non-salvato");
  }).catch((e) => {
    console.error(e);
    document.body.classList.add("non-salvato");
    alertaErrore("Non riesco a salvare sul telefono: " + (e.message || e));
  });
  return inCorso;
}
// prima che l'app vada in secondo piano, scrivo subito quello che manca
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && timer) salvaOra();
});
window.addEventListener("pagehide", () => { if (timer) salvaOra(); });

function alertaErrore(m) {
  const t = document.getElementById("toast");
  if (t) { t.innerHTML = `<div class="err">${m}</div>`; t.classList.add("on"); }
}

async function copiaDelGiorno() {
  try {
    const oggi = new Date().toISOString().slice(0, 10);
    const chiavi = (await chiaviIdb()).filter((k) => String(k).startsWith("copia-")).sort();
    if (!chiavi.includes("copia-" + oggi)) {
      await scriviIdb("copia-" + oggi, db.export());
      chiavi.push("copia-" + oggi);
    }
    for (const k of chiavi.slice(0, Math.max(0, chiavi.length - COPIE_DA_TENERE))) await cancellaIdb(k);
  } catch (e) { console.warn("copia del giorno", e); }
}
export async function copieInterne() {
  return (await chiaviIdb()).filter((k) => String(k).startsWith("copia-")).sort().reverse()
    .map((k) => k.slice(6));
}
export async function tornaACopia(giorno) {
  const byte = await leggiIdb("copia-" + giorno);
  if (!byte) throw new Error("Copia non trovata");
  await sostituisci(new Uint8Array(byte));
}

// ------------------------------------------------------ import / export --
/** Carica un file .db (backup dell'app o del vecchio sito) al posto dei dati attuali. */
export async function importaFile(file) {
  const byte = new Uint8Array(await file.arrayBuffer());
  const intestazione = new TextDecoder().decode(byte.slice(0, 15));
  if (intestazione !== "SQLite format 3") {
    throw new Error("Questo file non è un backup del CRM (deve finire con .db).");
  }
  await sostituisci(byte);
}
async function sostituisci(byte) {
  await caricaSqlJs();
  const prova = new SQL.Database(byte);
  try { controllaDatabase(prova); } catch (e) { prova.close(); throw e; }
  // il database di prima, per sicurezza, diventa la copia di oggi se non c'era
  if (db) { try { await scriviIdb("prima-del-ripristino", db.export()); } catch (_) {} }
  attiva(prova);
  await salvaOra();
}

export async function iniziaVuoto() {
  await caricaSqlJs();
  const nuovo = new SQL.Database();
  creaSchema(nuovo);
  attiva(nuovo);
  await salvaOra();
}

const nomeBackup = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `webigo-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
       + `-${p(d.getHours())}${p(d.getMinutes())}.db`;
};

/**
 * Il file di backup. Sul telefono si apre il menu Condividi (Salva su File,
 * iCloud Drive, Google Drive, WhatsApp a se stessi…); sul computer si scarica.
 */
export async function salvaBackup() {
  await salvaOra();
  const nome = nomeBackup();
  const file = new File([db.export()], nome, { type: "application/octet-stream" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Backup CRM Webigo" });
      segnaMeta({ backup: new Date().toISOString() });
      return "condiviso";
    } catch (e) {
      if (e.name === "AbortError") return "annullato";
      // se condividere non va, scarico
    }
  }
  scarica(file, nome);
  segnaMeta({ backup: new Date().toISOString() });
  return "scaricato";
}

export function scarica(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/** Giorni dall'ultimo backup su file (null = mai fatto). */
export function giorniDalBackup() {
  const b = meta().backup;
  if (!b) return null;
  return Math.floor((Date.now() - new Date(b).getTime()) / 86400000);
}
