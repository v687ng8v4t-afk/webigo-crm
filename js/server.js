// ============================================================================
// Webigo CRM — il "server" che gira dentro il telefono.
//
// È la traduzione in JavaScript di lib/db.php e api.php del vecchio CRM su
// Aruba: stesse rotte (/api/...), stesse query SQL, stesse regole. Cambia solo
// dove sta il database: non più su un hosting ma nel telefono, con sql.js
// (SQLite compilato per il browser). Il file .db è lo stesso di prima, e si
// porta dentro e fuori dall'app così com'è.
// ============================================================================

let DB = null;                 // database sql.js aperto
let dopoScrittura = () => {};  // chi salva su IndexedDB dopo ogni modifica

export function usaDatabase(db, salva) {
  DB = db;
  dopoScrittura = salva || (() => {});
  _indiceComuni = null;
  aggiornaSchema();
}

// ------------------------------------------------------------- vocabolari --
export const STATI_AZIENDA = ["Lead", "Contattato", "Qualificato", "Cliente", "Perso", "Non idoneo"];
export const FASI = ["Primo contatto", "Appuntamento", "Preventivo", "Negoziazione", "Vinta", "Persa"];
export const PROB_FASE = { "Primo contatto": 10, "Appuntamento": 30, "Preventivo": 55,
                           "Negoziazione": 80, "Vinta": 100, "Persa": 0 };
export const CANALI = ["Telefono", "Porta a porta", "WhatsApp", "Referenza", "Email", "Social"];
export const TIPI_ATTIVITA = ["Chiamata", "Visita", "WhatsApp", "Email", "Appuntamento",
                              "Invio preventivo", "Follow-up", "Consegna sito", "Nota"];
const TIPI_SCADENZA = ["Saldo sito", "Acconto", "Dominio + hosting", "Assistenza", "Altro"];
// Dominio e hosting li paga il cliente al provider: promemoria, non incasso.
const TIPI_PROMEMORIA = ["Dominio + hosting"];
const STATI_SCADENZA = ["Previsto", "Da incassare", "Incassato", "Annullato"];

const sqlScadenzaIncasso = (a = "s") =>
  `${a}.tipo NOT IN (${TIPI_PROMEMORIA.map((t) => `'${t.replace(/'/g, "''")}'`).join(",")})`;

/** Com'è andata la telefonata e cosa fa il CRM di conseguenza (vedi db.php). */
export const ESITI_CHIAMATA = [
  { cod: "nessuna_risposta", eti: "Non risponde",
    spiega: "Richiamo fra due ore. L’azienda resta un lead da lavorare.",
    contatto: false, proposta: "2h", seguito: "Richiamare (non rispondeva)", tipo_seg: "Chiamata" },
  { cod: "titolare_assente", eti: "Titolare assente",
    spiega: "Ha risposto qualcun altro: riprovo nel pomeriggio.",
    contatto: false, proposta: "pomeriggio", seguito: "Richiamare quando c’è il titolare", tipo_seg: "Chiamata" },
  { cod: "richiama_dopo", eti: "Ora non può parlare",
    spiega: "Ho parlato col titolare: richiamo fra due ore.",
    contatto: true, proposta: "2h", seguito: "Richiamare come d’accordo", tipo_seg: "Chiamata" },
  { cod: "manda_info", eti: "Vuole le informazioni",
    spiega: "Gli mando il materiale e lo risento fra tre giorni.",
    contatto: true, proposta: "3g", seguito: "Sentire se ha guardato il materiale", tipo_seg: "WhatsApp" },
  { cod: "interessato", eti: "Interessato, ci pensa",
    spiega: "Lo risento fra una settimana.",
    contatto: true, proposta: "7g", seguito: "Risentire: era interessato", tipo_seg: "Chiamata" },
  { cod: "appuntamento", eti: "Appuntamento preso",
    spiega: "Scegli giorno e ora concordati: apro anche la trattativa.",
    contatto: true, proposta: "scegli", trattativa: true,
    seguito: "Appuntamento in negozio", tipo_seg: "Appuntamento" },
  { cod: "non_interessato", eti: "Non interessato",
    spiega: "Chiudo qui: l’azienda passa a “Perso”.",
    contatto: true, proposta: null, stato: "Perso", motivo: "Non interessato" },
  { cod: "ha_gia_sito", eti: "Ha già un sito",
    spiega: "Chiudo e segno sulla scheda che il sito ce l’ha.",
    contatto: true, proposta: null, stato: "Perso", motivo: "Ha già un sito", ha_sito: "Sì" },
  { cod: "numero_sbagliato", eti: "Numero sbagliato o ha chiuso",
    spiega: "Tolgo l’azienda dal giro: passa a “Non idoneo”.",
    contatto: false, proposta: null, stato: "Non idoneo", motivo: "Numero sbagliato o attività chiusa" },
];
const QUANDO_RAPIDO = [
  { cod: "2h", eti: "fra 2 ore" }, { cod: "pomeriggio", eti: "oggi pomeriggio" },
  { cod: "1g", eti: "domani" }, { cod: "3g", eti: "fra 3 giorni" },
  { cod: "7g", eti: "fra una settimana" }, { cod: "scegli", eti: "data e ora…" },
];
const TENTATIVI_MAX = 5;
const PROVINCE = { LC: "Lecco", CO: "Como", MB: "Monza e Brianza", MI: "Milano",
                   BG: "Bergamo", VA: "Varese", SO: "Sondrio" };

const CAMPI = {
  aziende: ["nome", "tipologia", "indirizzo", "comune", "zona", "telefono", "email", "sito_web",
    "ha_sito", "stato", "canale", "fonte", "priorita", "info", "note", "forma_giuridica", "piva",
    "fatturato", "anno_fatturato", "dipendenti", "fonte_fatturato", "dimensione", "lat", "lon", "osm_id"],
  contatti: ["azienda_id", "nome", "ruolo", "telefono", "email", "principale", "note"],
  opportunita: ["azienda_id", "titolo", "valore", "fase", "probabilita", "chiusura_prevista",
    "chiusa_il", "esito", "motivo", "note"],
  attivita: ["azienda_id", "opportunita_id", "tipo", "oggetto", "note", "data_prevista",
    "ora_prevista", "fatta_il", "esito"],
  contratti: ["azienda_id", "opportunita_id", "data_firma", "importo", "acconto",
    "acconto_incassato", "saldo", "saldo_incassato", "assistenza", "canone", "dominio", "provider",
    "costo_hosting", "url_sito", "gmail", "gmb", "scadenza_dominio", "note_tecniche", "stato"],
  scadenze: ["contratto_id", "azienda_id", "tipo", "data", "importo", "stato", "nota", "auto", "chiave"],
  preventivi: ["azienda_id", "numero", "data", "validita", "voci", "totale", "stato", "note"],
};
const HA_AGGIORNATO = ["aziende", "opportunita", "contratti", "preventivi"];

const esitoChiamata = (cod) => ESITI_CHIAMATA.find((e) => e.cod === cod) || null;
const esitiNonContatto = () => ESITI_CHIAMATA.filter((e) => !e.contatto).map((e) => e.cod);
const sqlContattoVero = (a = "t") =>
  `${a}.fatta_il IS NOT NULL AND COALESCE(${a}.esito,'') NOT IN (${
    esitiNonContatto().map((c) => `'${c}'`).join(",")})`;
const SENZA_SITO = "(a.ha_sito='' OR lower(a.ha_sito) NOT LIKE 's%')";
const CON_TELEFONO = "(a.telefono<>'' AND lower(a.telefono) NOT LIKE 'no tel%')";

const oraHHMM = (s) => {
  s = String(s ?? "").trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : "";
};

// ------------------------------------------------------------------ date --
// Tutto in ora del telefono: è lo stesso orologio di oggi() in nucleo.js.
const due = (n) => String(n).padStart(2, "0");
const giornoDi = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
const oggi = () => giornoDi(new Date());
const ora = () => {
  const d = new Date();
  return `${giornoDi(d)}T${due(d.getHours())}:${due(d.getMinutes())}:${due(d.getSeconds())}`;
};
const fraGiorni = (g, base = null) => {
  const d = base ? new Date(base.slice(0, 10) + "T12:00") : new Date();
  d.setDate(d.getDate() + g);
  return giornoDi(d);
};
function piuMesi(iso, mesi) {
  let [a, m, g] = iso.slice(0, 10).split("-").map(Number);
  m += mesi;
  a += Math.floor((m - 1) / 12);
  m = ((m - 1) % 12 + 12) % 12 + 1;
  const ultimo = new Date(a, m, 0).getDate();
  return `${a}-${due(m)}-${due(Math.min(g, ultimo))}`;
}

// ------------------------------------------------------------------- SQL --
function righe(sql, par = []) {
  const s = DB.prepare(sql);
  try {
    s.bind(par.map((v) => (v === undefined ? null : typeof v === "boolean" ? +v : v)));
    const out = [];
    while (s.step()) out.push(s.getAsObject());
    return out;
  } finally { s.free(); }
}
const riga = (sql, par = []) => righe(sql, par)[0] || null;
const valore = (sql, par = []) => {
  const r = riga(sql, par);
  return r ? Object.values(r)[0] : null;
};
const esegui = (sql, par = []) =>
  DB.run(sql, par.map((v) => (v === undefined ? null : typeof v === "boolean" ? +v : v)));
const ultimoId = () => valore("SELECT last_insert_rowid()");

function traccia(entita, id, azione, dettaglio = "") {
  esegui("INSERT INTO audit (quando,entita,entita_id,azione,dettaglio) VALUES (?,?,?,?,?)",
    [ora(), entita, id, azione, String(dettaglio).slice(0, 200)]);
}

/** Insert o update generico: aggiorna solo i campi presenti. */
function salva(tabella, dati) {
  const campi = CAMPI[tabella].filter((k) => k in dati);
  const vals = campi.map((k) => dati[k]);
  const id = parseInt(dati.id, 10) || 0;
  if (id > 0) {
    let sets = campi.map((k) => `${k}=?`).join(", ");
    if (HA_AGGIORNATO.includes(tabella)) { sets += (sets ? ", " : "") + "aggiornato=?"; vals.push(ora()); }
    if (sets) esegui(`UPDATE ${tabella} SET ${sets} WHERE id=?`, [...vals, id]);
    if (tabella === "aziende") allineaAzienda(id);
    traccia(tabella, id, "modifica");
    return id;
  }
  campi.push("creato"); vals.push(ora());
  if (HA_AGGIORNATO.includes(tabella)) { campi.push("aggiornato"); vals.push(ora()); }
  esegui(`INSERT INTO ${tabella} (${campi.join(",")}) VALUES (${campi.map(() => "?").join(",")})`, vals);
  const nuovo = ultimoId();
  if (tabella === "aziende") allineaAzienda(nuovo);
  traccia(tabella, nuovo, "creazione", dati.nome ?? dati.titolo ?? "");
  return nuovo;
}

function eliminaRiga(tabella, id) {
  if (!(tabella in CAMPI)) return;
  // a mano quello che faceva ON DELETE CASCADE, per sicurezza anche senza foreign_keys
  if (tabella === "aziende") {
    for (const t of ["contatti", "opportunita", "attivita", "contratti", "scadenze", "preventivi"]) {
      esegui(`DELETE FROM ${t} WHERE azienda_id=?`, [id]);
    }
  }
  if (tabella === "contratti") esegui("DELETE FROM scadenze WHERE contratto_id=?", [id]);
  esegui(`DELETE FROM ${tabella} WHERE id=?`, [id]);
  traccia(tabella, id, "eliminazione");
}

function impostazioni() {
  const out = {};
  for (const r of righe("SELECT * FROM impostazioni")) out[r.chiave] = r.valore;
  return out;
}
const imposta = (k, v) => esegui("INSERT OR REPLACE INTO impostazioni VALUES (?,?)", [k, String(v)]);

// ---------------------------------------------------------------- comuni --
const ACCENTI = { à: "a", á: "a", â: "a", ä: "a", å: "a", è: "e", é: "e", ê: "e", ë: "e",
  ì: "i", í: "i", î: "i", ï: "i", ò: "o", ó: "o", ô: "o", ö: "o", ø: "o",
  ù: "u", ú: "u", û: "u", ü: "u", ç: "c", ñ: "n", ý: "y" };
export function chiaveComune(s) {
  s = String(s ?? "").trim().toLowerCase();
  s = s.replace(/[àáâäåèéêëìíîïòóôöøùúûüçñý]/g, (c) => ACCENTI[c]);
  s = s.replace(/['’`´\-./,]/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

let _indiceComuni = null;
function indiceComuni() {
  if (_indiceComuni) return _indiceComuni;
  const peso = { LC: 0, CO: 1, MB: 2, MI: 3, BG: 4, VA: 5, SO: 6 };
  const idx = {};
  let elenco = [];
  try { elenco = righe("SELECT codice,nome,provincia FROM comuni"); } catch (_) {}
  for (const c of elenco) {
    const k = chiaveComune(c.nome);
    const att = idx[k];
    if (!att || (peso[c.provincia] ?? 9) < (peso[att[2]] ?? 9)) idx[k] = [c.codice, c.nome, c.provincia];
  }
  return (_indiceComuni = idx);
}

function risolviComune(scritto) {
  const alias = { "uggiate trevano": "uggiate con ronago" };
  let k = chiaveComune(scritto);
  if (!k) return null;
  k = alias[k] || k;
  const idx = indiceComuni();
  if (idx[k]) return [idx[k][0], idx[k][1], ""];
  const parole = k.split(" ");
  for (let n = parole.length - 1; n > 0; n--) {
    const pref = parole.slice(0, n).join(" ");
    if (idx[pref]) {
      const fraz = parole.slice(n).join(" ").replace(/\b\w/g, (c) => c.toUpperCase());
      return [idx[pref][0], idx[pref][1], fraz];
    }
  }
  return null;
}

function allineaAzienda(id) {
  const a = riga("SELECT comune FROM aziende WHERE id=?", [id]);
  if (a && a.comune) {
    const t = risolviComune(a.comune);
    if (t) esegui("UPDATE aziende SET comune_id=?, comune=?, frazione=? WHERE id=?", [...t, id]);
  }
  ricalcolaRicerca(id);
}
function ricalcolaRicerca(soloId = null) {
  const elenco = righe("SELECT id,nome,comune,indirizzo,tipologia FROM aziende"
    + (soloId !== null ? " WHERE id=?" : ""), soloId !== null ? [soloId] : []);
  for (const r of elenco) {
    esegui("UPDATE aziende SET nome_norm=?, comune_norm=?, indirizzo_norm=?, tipologia_norm=? WHERE id=?",
      [chiaveComune(r.nome), chiaveComune(r.comune), chiaveComune(r.indirizzo),
       chiaveComune(r.tipologia), r.id]);
  }
}

// ---------------------------------------------------------------- schema --
const SCHEMA_BASE = `
CREATE TABLE IF NOT EXISTS aziende (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, tipologia TEXT DEFAULT '', indirizzo TEXT DEFAULT '',
  comune TEXT DEFAULT '', zona TEXT DEFAULT '', telefono TEXT DEFAULT '', email TEXT DEFAULT '',
  sito_web TEXT DEFAULT '', ha_sito TEXT DEFAULT '', stato TEXT DEFAULT 'Lead', canale TEXT DEFAULT '',
  fonte TEXT DEFAULT '', priorita INTEGER DEFAULT 0, info TEXT DEFAULT '', note TEXT DEFAULT '',
  creato TEXT, aggiornato TEXT, forma_giuridica TEXT DEFAULT '', piva TEXT DEFAULT '',
  fatturato REAL DEFAULT 0, anno_fatturato TEXT DEFAULT '', dipendenti INTEGER DEFAULT 0,
  fonte_fatturato TEXT DEFAULT '', dimensione TEXT DEFAULT '', lat REAL DEFAULT 0, lon REAL DEFAULT 0,
  osm_id TEXT DEFAULT '', comune_id TEXT, frazione TEXT NOT NULL DEFAULT '',
  nome_norm TEXT NOT NULL DEFAULT '', comune_norm TEXT NOT NULL DEFAULT '',
  indirizzo_norm TEXT NOT NULL DEFAULT '', tipologia_norm TEXT NOT NULL DEFAULT '',
  tentativi INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS contatti (id INTEGER PRIMARY KEY, azienda_id INTEGER NOT NULL,
  nome TEXT NOT NULL, ruolo TEXT DEFAULT '', telefono TEXT DEFAULT '', email TEXT DEFAULT '',
  principale INTEGER DEFAULT 0, note TEXT DEFAULT '', creato TEXT);
CREATE TABLE IF NOT EXISTS opportunita (id INTEGER PRIMARY KEY, azienda_id INTEGER NOT NULL,
  titolo TEXT DEFAULT '', valore REAL DEFAULT 0, fase TEXT DEFAULT 'Primo contatto',
  probabilita INTEGER DEFAULT 10, chiusura_prevista TEXT, chiusa_il TEXT, esito TEXT DEFAULT '',
  motivo TEXT DEFAULT '', note TEXT DEFAULT '', creato TEXT, aggiornato TEXT);
CREATE TABLE IF NOT EXISTS attivita (id INTEGER PRIMARY KEY, azienda_id INTEGER, opportunita_id INTEGER,
  tipo TEXT DEFAULT 'Chiamata', oggetto TEXT DEFAULT '', note TEXT DEFAULT '', data_prevista TEXT,
  fatta_il TEXT, esito TEXT DEFAULT '', creato TEXT, ora_prevista TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS contratti (id INTEGER PRIMARY KEY, azienda_id INTEGER NOT NULL,
  opportunita_id INTEGER, data_firma TEXT, importo REAL DEFAULT 0, acconto REAL DEFAULT 0,
  acconto_incassato INTEGER DEFAULT 0, saldo REAL DEFAULT 0, saldo_incassato INTEGER DEFAULT 0,
  assistenza INTEGER DEFAULT 1, canone REAL DEFAULT 100, dominio TEXT DEFAULT '', provider TEXT DEFAULT '',
  costo_hosting REAL DEFAULT 40, url_sito TEXT DEFAULT '', gmail TEXT DEFAULT '', gmb INTEGER DEFAULT 0,
  scadenza_dominio TEXT, note_tecniche TEXT DEFAULT '', stato TEXT DEFAULT 'Attivo', creato TEXT, aggiornato TEXT);
CREATE TABLE IF NOT EXISTS scadenze (id INTEGER PRIMARY KEY, contratto_id INTEGER, azienda_id INTEGER NOT NULL,
  tipo TEXT DEFAULT 'Assistenza', data TEXT NOT NULL, importo REAL DEFAULT 0, stato TEXT DEFAULT 'Previsto',
  nota TEXT DEFAULT '', auto INTEGER DEFAULT 1, chiave TEXT, creato TEXT);
CREATE TABLE IF NOT EXISTS preventivi (id INTEGER PRIMARY KEY, azienda_id INTEGER NOT NULL, numero TEXT,
  data TEXT, validita INTEGER DEFAULT 30, voci TEXT DEFAULT '[]', totale REAL DEFAULT 0,
  stato TEXT DEFAULT 'Bozza', note TEXT DEFAULT '', creato TEXT, aggiornato TEXT);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, quando TEXT, entita TEXT, entita_id INTEGER,
  azione TEXT, dettaglio TEXT);
CREATE TABLE IF NOT EXISTS impostazioni (chiave TEXT PRIMARY KEY, valore TEXT);
CREATE TABLE IF NOT EXISTS comuni (codice TEXT PRIMARY KEY, nome TEXT NOT NULL, provincia TEXT NOT NULL,
  lat REAL, lon REAL, km_base REAL);
CREATE INDEX IF NOT EXISTS ix_at_az ON attivita(azienda_id);
CREATE INDEX IF NOT EXISTS idx_attivita_quando ON attivita(data_prevista, ora_prevista);
CREATE INDEX IF NOT EXISTS idx_aziende_comune ON aziende(comune_id);
CREATE INDEX IF NOT EXISTS idx_aziende_stato ON aziende(stato);
CREATE INDEX IF NOT EXISTS ix_sc_az ON scadenze(azienda_id);
CREATE INDEX IF NOT EXISTS ix_op_az ON opportunita(azienda_id);
`;
const IMPOSTAZIONI_BASE = {
  azienda_nome: "Webigo", azienda_sottotitolo: "Siti web per la ristorazione",
  azienda_email: "", azienda_telefono: "", azienda_piva: "",
  prezzo_sito: "300", prezzo_assistenza: "100", prezzo_hosting: "40", mesi_assistenza_inclusa: "2",
  nota_fiscale: "Operazione non soggetta a IVA ai sensi dell'art. 1, commi 54-89, Legge 190/2014 — regime forfettario.",
  prossimo_numero_preventivo: "1", versione_schema: "4",
};

/** Un database vuoto, per chi parte da zero senza backup. */
export function creaSchema(db) {
  db.exec(SCHEMA_BASE);
  const ins = db.prepare("INSERT OR IGNORE INTO impostazioni VALUES (?,?)");
  for (const [k, v] of Object.entries(IMPOSTAZIONI_BASE)) ins.run([k, v]);
  ins.free();
}

/** Il database deve sembrare un CRM Webigo: altrimenti è il file sbagliato. */
export function controllaDatabase(db) {
  const t = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
  const nomi = t.length ? t[0].values.map((r) => r[0]) : [];
  for (const n of ["aziende", "attivita", "impostazioni"]) {
    if (!nomi.includes(n)) throw new Error("Questo file non è un backup del CRM Webigo.");
  }
}

function colonnaEsiste(tab, col) {
  return righe(`PRAGMA table_info(${tab})`).some((c) => c.name === col);
}

/** I backup del vecchio CRM sono già alla versione 4; per sicurezza completo i pezzi. */
function aggiornaSchema() {
  DB.exec(SCHEMA_BASE.replace(/CREATE INDEX IF NOT EXISTS idx_attivita_quando[^;]*;/, ""));
  if (!colonnaEsiste("attivita", "ora_prevista")) {
    esegui("ALTER TABLE attivita ADD COLUMN ora_prevista TEXT NOT NULL DEFAULT ''");
  }
  if (!colonnaEsiste("aziende", "tentativi")) {
    esegui("ALTER TABLE aziende ADD COLUMN tentativi INTEGER NOT NULL DEFAULT 0");
  }
  for (const [c, t] of [["comune_id", "TEXT"], ["frazione", "TEXT NOT NULL DEFAULT ''"],
    ["nome_norm", "TEXT NOT NULL DEFAULT ''"], ["comune_norm", "TEXT NOT NULL DEFAULT ''"],
    ["indirizzo_norm", "TEXT NOT NULL DEFAULT ''"], ["tipologia_norm", "TEXT NOT NULL DEFAULT ''"]]) {
    if (!colonnaEsiste("aziende", c)) esegui(`ALTER TABLE aziende ADD COLUMN ${c} ${t}`);
  }
  DB.exec("CREATE INDEX IF NOT EXISTS idx_attivita_quando ON attivita(data_prevista, ora_prevista)");
  for (const [k, v] of Object.entries(IMPOSTAZIONI_BASE)) {
    esegui("INSERT OR IGNORE INTO impostazioni VALUES (?,?)", [k, v]);
  }
}

// -------------------------------------------------------------- scadenze --
function rigeneraScadenze(contrattoId) {
  const ct = riga("SELECT * FROM contratti WHERE id=?", [contrattoId]);
  if (!ct) return;
  const esistenti = {};
  for (const r of righe("SELECT * FROM scadenze WHERE contratto_id=? AND auto=1", [contrattoId])) {
    esistenti[r.chiave] = r;
  }
  const tenute = {};
  const metti = (chiave, tipo, data, imp, nota = "", statoVoluto = null) => {
    tenute[chiave] = true;
    const v = esistenti[chiave];
    if (v) {
      if (v.stato === "Annullato") return;
      if (statoVoluto === null) {
        if (v.stato === "Incassato") return;
        esegui("UPDATE scadenze SET tipo=?,data=?,importo=?,nota=? WHERE id=?", [tipo, data, imp, nota, v.id]);
      } else {
        esegui("UPDATE scadenze SET tipo=?,data=?,importo=?,nota=?,stato=? WHERE id=?",
          [tipo, data, imp, nota, statoVoluto, v.id]);
      }
    } else {
      esegui(`INSERT INTO scadenze (contratto_id,azienda_id,tipo,data,importo,stato,nota,auto,chiave,creato)
              VALUES (?,?,?,?,?,?,?,1,?,?)`,
        [contrattoId, ct.azienda_id, tipo, data, imp, statoVoluto ?? "Previsto", nota, chiave, ora()]);
    }
  };
  const firma = String(ct.data_firma || "").slice(0, 10);
  if (firma) {
    if (+ct.acconto > 0) metti("acconto", "Acconto", firma, +ct.acconto, "Acconto alla firma",
      ct.acconto_incassato ? "Incassato" : "Previsto");
    if (+ct.saldo > 0) metti("saldo", "Saldo sito", piuMesi(firma, 1), +ct.saldo, "Saldo alla consegna",
      ct.saldo_incassato ? "Incassato" : "Previsto");
    const orizzonte = fraGiorni(1095);
    if (+ct.assistenza) {
      const inclusi = parseInt(impostazioni().mesi_assistenza_inclusa ?? "2", 10) || 0;
      let data = piuMesi(firma, inclusi + 1), n = 0;
      while (data <= orizzonte) {
        metti(`assist-${n}`, "Assistenza", data, +ct.canone, "Copertura 12 mesi");
        n++; data = piuMesi(data, 12);
      }
    }
    if (+ct.costo_hosting > 0) {
      let data = String(ct.scadenza_dominio || piuMesi(firma, 12)).slice(0, 10), n = 0;
      while (data <= orizzonte) {
        metti(`host-${n}`, "Dominio + hosting", data, +ct.costo_hosting, String(ct.provider || ""));
        n++; data = piuMesi(data, 12);
      }
    }
  }
  for (const [chiave, r] of Object.entries(esistenti)) {
    if (!tenute[chiave] && r.stato !== "Incassato") esegui("DELETE FROM scadenze WHERE id=?", [r.id]);
  }
}

/** Tiene coerenti stato azienda e fase opportunità. */
function sincronizzaStato(aid) {
  const a = riga("SELECT * FROM aziende WHERE id=?", [aid]);
  if (!a) return;
  if (valore("SELECT COUNT(*) FROM contratti WHERE azienda_id=?", [aid]) && a.stato !== "Cliente") {
    esegui("UPDATE aziende SET stato='Cliente' WHERE id=?", [aid]);
    return;
  }
  if (["Perso", "Non idoneo", "Cliente"].includes(a.stato)) return;
  const op = riga(`SELECT fase FROM opportunita WHERE azienda_id=? AND fase NOT IN ('Vinta','Persa')
                   ORDER BY id DESC LIMIT 1`, [aid]);
  const muti = esitiNonContatto();
  const fatte = valore(`SELECT COUNT(*) FROM attivita WHERE azienda_id=? AND fatta_il IS NOT NULL
      AND COALESCE(esito,'') NOT IN (${muti.map(() => "?").join(",")})`, [aid, ...muti]);
  const nuovo = op ? "Qualificato" : fatte ? "Contattato" : "Lead";
  if (nuovo !== a.stato) esegui("UPDATE aziende SET stato=? WHERE id=?", [nuovo, aid]);
}

// ----------------------------------------------------------------- ricerca --
function ricercaTesto(testo) {
  const k = chiaveComune(testo);
  const parole = k.split(" ").filter(Boolean).slice(0, 5);
  if (!parole.length) return ["0", [], "", []];
  const punti = [], parPunti = [], cond = [], parCond = [];
  for (const p of parole) {
    const inizio = p + "%", dentro = "%" + p + "%", parola = "% " + p + "%";
    punti.push(`CASE
      WHEN a.comune_norm = ? THEN 120 WHEN a.nome_norm = ? THEN 100
      WHEN a.nome_norm LIKE ? THEN 80 WHEN a.nome_norm LIKE ? THEN 65
      WHEN a.comune_norm LIKE ? THEN 55 WHEN a.tipologia_norm LIKE ? THEN 45
      WHEN a.frazione LIKE ? THEN 40 WHEN a.indirizzo_norm LIKE ? THEN 30
      WHEN a.telefono LIKE ? THEN 25 ELSE 0 END`);
    parPunti.push(p, p, inizio, parola, inizio, dentro, dentro, dentro, dentro);
    cond.push(`(a.comune_norm=? OR a.nome_norm LIKE ? OR a.comune_norm LIKE ?
      OR a.tipologia_norm LIKE ? OR a.frazione LIKE ? OR a.indirizzo_norm LIKE ? OR a.telefono LIKE ?)`);
    parCond.push(p, dentro, inizio, dentro, dentro, dentro, dentro);
  }
  return [punti.join(" + "), parPunti, `(${cond.join(" AND ")})`, parCond];
}

function schedaAzienda(aid) {
  const a = riga("SELECT * FROM aziende WHERE id=?", [aid]);
  if (!a) return null;
  return {
    azienda: a,
    contatti: righe("SELECT * FROM contatti WHERE azienda_id=? ORDER BY principale DESC, nome", [aid]),
    opportunita: righe("SELECT * FROM opportunita WHERE azienda_id=? ORDER BY id DESC", [aid]),
    attivita: righe(`SELECT * FROM attivita WHERE azienda_id=?
        ORDER BY COALESCE(fatta_il,data_prevista) DESC, id DESC`, [aid]),
    contratti: righe("SELECT * FROM contratti WHERE azienda_id=? ORDER BY id DESC", [aid]),
    scadenze: righe("SELECT * FROM scadenze WHERE azienda_id=? ORDER BY data", [aid]),
    preventivi: righe("SELECT * FROM preventivi WHERE azienda_id=? ORDER BY id DESC", [aid]),
  };
}

// =================================================================== ROTTE
class ErroreApi extends Error {
  constructor(msg, codice = 400) { super(msg); this.codice = codice; }
}

function leggi(rotta, Q) {
  const q = (k, def = "") => String(Q.get(k) ?? def).trim();

  if (rotta === "/api/bootstrap") {
    return {
      impostazioni: impostazioni(),
      vocabolari: {
        stati_azienda: STATI_AZIENDA, fasi: FASI, prob_fase: PROB_FASE,
        canali: CANALI, tipi_attivita: TIPI_ATTIVITA,
        esiti_chiamata: ESITI_CHIAMATA.map((e) => ({
          proposta: null, seguito: "", tipo_seg: "Follow-up", ...e, chiude: !!e.stato })),
        quando_rapido: QUANDO_RAPIDO, tentativi_max: TENTATIVI_MAX,
        tipi_scadenza: TIPI_SCADENZA, stati_scadenza: STATI_SCADENZA,
        tipi_promemoria: TIPI_PROMEMORIA,
        zone: righe("SELECT DISTINCT zona FROM aziende WHERE zona<>'' ORDER BY zona").map((r) => r.zona),
        comuni: righe("SELECT DISTINCT comune FROM aziende WHERE comune<>'' ORDER BY comune").map((r) => r.comune),
      },
      oggi: oggi(),
    };
  }

  if (rotta === "/api/aziende") {
    const dove = []; let par = []; let parPunti = []; let punteggio = "0";
    const t = q("q");
    if (t) {
      const [p, pp, filtro, pf] = ricercaTesto(t);
      punteggio = p; parPunti = pp;
      if (filtro) { dove.push(filtro); par.push(...pf); }
    }
    for (const c of ["stato", "zona", "canale", "comune", "comune_id", "tipologia"]) {
      const v = q(c);
      if (v) { dove.push(`a.${c}=?`); par.push(v); }
    }
    if (q("provincia")) {
      dove.push("a.comune_id IN (SELECT codice FROM comuni WHERE provincia=?)"); par.push(q("provincia"));
    }
    if (q("senza_sito") === "1") dove.push(SENZA_SITO);
    if (q("con_telefono") === "1") dove.push(CON_TELEFONO);
    if (q("mai_contattati") === "1") dove.push(`NOT EXISTS (SELECT 1 FROM attivita t
        WHERE t.azienda_id=a.id AND ${sqlContattoVero()})`);
    // "da chiamare": niente richiamo già in agenda e non chiusa
    if (q("da_chiamare") === "1") {
      dove.push("a.stato IN ('Lead','Contattato','Qualificato')");
      dove.push("NOT EXISTS (SELECT 1 FROM attivita t WHERE t.azienda_id=a.id AND t.fatta_il IS NULL)");
      dove.push(CON_TELEFONO);
    }
    const w = dove.length ? " WHERE " + dove.join(" AND ") : "";
    const ordini = { nome: "a.nome", comune: "a.comune, a.nome", zona: "a.zona", stato: "a.stato",
      recente: "a.aggiornato DESC", attivita: "ultima_attivita DESC",
      via: "CASE WHEN a.indirizzo_norm='' THEN 1 ELSE 0 END, a.indirizzo_norm, a.nome",
      priorita: "a.priorita DESC, a.tentativi, a.nome" };
    let ordine = ordini[q("sort", "nome")] || "a.nome";
    if (t) ordine = `rilevanza DESC, ${ordine}`;
    const limite = Math.min(Math.max(parseInt(q("limit", "100"), 10) || 100, 1), 1000);
    const salto = Math.max(parseInt(q("offset", "0"), 10) || 0, 0);

    const tot = valore(`SELECT COUNT(*) FROM aziende a${w}`, par);
    const dati = righe(`SELECT a.*, (${punteggio}) rilevanza,
        (SELECT MAX(fatta_il) FROM attivita t WHERE t.azienda_id=a.id) ultima_attivita,
        (SELECT COUNT(*) FROM attivita t WHERE t.azienda_id=a.id AND ${sqlContattoVero("t")}) n_contatti,
        (SELECT MIN(data_prevista) FROM attivita t WHERE t.azienda_id=a.id AND t.fatta_il IS NULL) prossima,
        (SELECT oggetto FROM attivita t WHERE t.azienda_id=a.id AND t.fatta_il IS NULL
           ORDER BY data_prevista LIMIT 1) prossima_cosa,
        (SELECT fase FROM opportunita o WHERE o.azienda_id=a.id AND o.fase NOT IN ('Vinta','Persa')
           ORDER BY o.id DESC LIMIT 1) fase
      FROM aziende a${w} ORDER BY ${ordine} LIMIT ${limite} OFFSET ${salto}`, [...parPunti, ...par]);
    const sugg = t ? risolviComune(t) : null;
    return { totale: tot, aziende: dati,
             comune_suggerito: sugg ? { codice: sugg[0], nome: sugg[1] } : null };
  }

  let m = rotta.match(/^\/api\/azienda\/(\d+)$/);
  if (m) {
    const s = schedaAzienda(+m[1]);
    if (!s) throw new ErroreApi("non trovata", 404);
    return s;
  }

  if (rotta === "/api/comuni") {
    const dove = [], par = [];
    if (q("provincia")) { dove.push("c.provincia=?"); par.push(q("provincia")); }
    if (q("q")) { dove.push("c.nome LIKE ?"); par.push("%" + q("q") + "%"); }
    const w = dove.length ? " WHERE " + dove.join(" AND ") : "";
    const having = q("vuoti") === "1" ? "" : " HAVING n > 0";
    const ordini = { nome: "c.nome", km: "c.km_base, c.nome", attivita: "n DESC, c.nome",
      da_chiamare: "n_da_chiamare DESC, c.nome", clienti: "n_clienti DESC, c.nome" };
    const ordine = ordini[q("sort", "nome")] || "c.nome";
    const comuni = righe(`SELECT c.codice, c.nome, c.provincia, c.km_base,
        COUNT(a.id) n,
        SUM(CASE WHEN ${SENZA_SITO} THEN 1 ELSE 0 END) n_senza_sito,
        SUM(CASE WHEN ${SENZA_SITO} AND ${CON_TELEFONO} THEN 1 ELSE 0 END) n_da_chiamare,
        SUM(CASE WHEN a.stato='Cliente' THEN 1 ELSE 0 END) n_clienti,
        SUM(CASE WHEN t.azienda_id IS NOT NULL THEN 1 ELSE 0 END) n_lavorate,
        MAX(t.ultima) ultimo_contatto
      FROM comuni c
      LEFT JOIN aziende a ON a.comune_id = c.codice
      LEFT JOIN (SELECT azienda_id, MAX(fatta_il) ultima FROM attivita x
                 WHERE ${sqlContattoVero("x")} GROUP BY azienda_id) t ON t.azienda_id = a.id
      ${w} GROUP BY c.codice, c.nome, c.provincia, c.km_base${having}
      ORDER BY ${ordine}`, par);
    const province = Object.entries(PROVINCE).map(([sigla, nome]) => ({
      sigla, nome, n: valore(`SELECT COUNT(*) FROM aziende a
        WHERE a.comune_id IN (SELECT codice FROM comuni WHERE provincia=?)`, [sigla]) }));
    return { comuni, province };
  }

  if (rotta === "/api/dashboard") {
    const aperte = righe(`SELECT o.*, a.nome azienda, a.comune, a.zona FROM opportunita o
        JOIN aziende a ON a.id=o.azienda_id WHERE o.fase NOT IN ('Vinta','Persa') ORDER BY o.valore DESC`);
    const forecast = aperte.reduce((t, o) => t + (+o.valore || 0) * (+o.probabilita || 0) / 100, 0);
    const agenda = righe(`SELECT t.*, a.nome azienda, a.comune, a.telefono, a.zona, a.tentativi
        FROM attivita t LEFT JOIN aziende a ON a.id=t.azienda_id
        WHERE t.fatta_il IS NULL AND t.data_prevista IS NOT NULL AND t.data_prevista<=?
        ORDER BY t.data_prevista, t.ora_prevista='', t.ora_prevista`, [fraGiorni(7)]);
    const scadute = righe(`SELECT s.*, a.nome azienda FROM scadenze s JOIN aziende a ON a.id=s.azienda_id
        WHERE s.stato IN ('Previsto','Da incassare') AND s.data<? ORDER BY s.data`, [oggi()]);
    const serie = [];
    const ora_ = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(ora_.getFullYear(), ora_.getMonth() - i, 1);
      const mm = `${d.getFullYear()}-${due(d.getMonth() + 1)}`;
      serie.push({ mese: mm,
        contatti: valore("SELECT COUNT(*) FROM attivita WHERE substr(fatta_il,1,7)=?", [mm]),
        firmati: valore("SELECT COUNT(*) FROM contratti WHERE substr(data_firma,1,7)=?", [mm]),
        venduto: valore("SELECT SUM(importo) FROM contratti WHERE substr(data_firma,1,7)=?", [mm]) ?? 0 });
    }
    const tot = valore("SELECT COUNT(*) FROM aziende");
    const contattate = valore(`SELECT COUNT(DISTINCT azienda_id) FROM attivita t WHERE ${sqlContattoVero("t")}`);
    const clienti = valore("SELECT COUNT(*) FROM aziende WHERE stato='Cliente'");
    const oggiN = agenda.filter((x) => (x.data_prevista || "") <= oggi()).length;
    const perFase = FASI.filter((f) => f !== "Vinta" && f !== "Persa").map((f) => {
      const qq = aperte.filter((o) => o.fase === f);
      return { fase: f, n: qq.length, valore: qq.reduce((t, o) => t + (+o.valore || 0), 0) };
    });
    return {
      kpi: {
        aziende: tot, contattate, vergini: tot - contattate, clienti, opportunita: aperte.length,
        valore_pipeline: aperte.reduce((t, o) => t + (+o.valore || 0), 0), forecast,
        ricorrente_12m: valore(`SELECT SUM(importo) FROM scadenze s WHERE stato IN ('Previsto','Da incassare')
            AND ${sqlScadenzaIncasso("s")} AND data BETWEEN ? AND ?`, [oggi(), fraGiorni(365)]) ?? 0,
        da_incassare_60g: valore(`SELECT SUM(importo) FROM scadenze s WHERE stato IN ('Previsto','Da incassare')
            AND ${sqlScadenzaIncasso("s")} AND data<=?`, [fraGiorni(60)]) ?? 0,
        venduto_totale: valore("SELECT SUM(importo) FROM contratti") ?? 0,
        incassato: valore(`SELECT SUM(importo) FROM scadenze s WHERE stato='Incassato'
            AND ${sqlScadenzaIncasso("s")}`) ?? 0,
        attivita_oggi: oggiN, scadute: scadute.length,
      },
      funnel: [
        { fase: "Censite", n: tot }, { fase: "Contattate", n: contattate },
        { fase: "Qualificate", n: valore("SELECT COUNT(*) FROM aziende WHERE stato IN ('Qualificato','Cliente')") },
        { fase: "In trattativa", n: valore("SELECT COUNT(*) FROM opportunita WHERE fase IN ('Preventivo','Negoziazione')") + clienti },
        { fase: "Clienti", n: clienti },
      ],
      per_fase: perFase, agenda, scadute,
      prossime_scadenze: righe(`SELECT s.*, a.nome azienda FROM scadenze s JOIN aziende a ON a.id=s.azienda_id
          WHERE s.stato IN ('Previsto','Da incassare') AND s.data BETWEEN ? AND ? ORDER BY s.data LIMIT 12`,
          [oggi(), fraGiorni(90)]),
      serie, opportunita: aperte.slice(0, 10),
    };
  }

  if (rotta === "/api/rapporti") {
    return {
      per_canale: righe(`SELECT COALESCE(NULLIF(a.canale,''),'Non indicato') canale, COUNT(*) aziende,
          SUM(CASE WHEN EXISTS(SELECT 1 FROM attivita t WHERE t.azienda_id=a.id AND ${sqlContattoVero("t")})
            THEN 1 ELSE 0 END) contattate,
          SUM(CASE WHEN a.stato='Cliente' THEN 1 ELSE 0 END) clienti
        FROM aziende a GROUP BY canale ORDER BY contattate DESC`),
      per_zona: righe(`SELECT a.zona, COUNT(*) aziende,
          SUM(CASE WHEN EXISTS(SELECT 1 FROM attivita t WHERE t.azienda_id=a.id AND ${sqlContattoVero("t")})
            THEN 1 ELSE 0 END) contattate,
          SUM(CASE WHEN a.stato='Cliente' THEN 1 ELSE 0 END) clienti,
          SUM(CASE WHEN a.ha_sito='' OR lower(a.ha_sito) NOT LIKE 's%' THEN 1 ELSE 0 END) senza_sito
        FROM aziende a WHERE a.zona<>'' GROUP BY a.zona ORDER BY aziende DESC`),
      per_tipo: righe(`SELECT tipo, COUNT(*) n FROM attivita WHERE fatta_il IS NOT NULL
          GROUP BY tipo ORDER BY n DESC`),
      perse: righe(`SELECT COALESCE(NULLIF(motivo,''),'Non indicato') motivo, COUNT(*) n
          FROM opportunita WHERE fase='Persa' GROUP BY motivo ORDER BY n DESC`),
      audit: righe("SELECT * FROM audit ORDER BY id DESC LIMIT 60"),
    };
  }

  if (rotta === "/api/agenda") {
    const fatte = q("filtro", "aperte") === "fatte";
    const w = fatte ? "t.fatta_il IS NOT NULL" : "t.fatta_il IS NULL";
    const o = fatte ? "t.fatta_il DESC, t.id DESC"
      : "t.data_prevista IS NULL, t.data_prevista, t.ora_prevista='', t.ora_prevista";
    return righe(`SELECT t.*, a.nome azienda, a.comune, a.telefono, a.zona, a.tentativi
        FROM attivita t LEFT JOIN aziende a ON a.id=t.azienda_id WHERE ${w} ORDER BY ${o} LIMIT 400`);
  }
  if (rotta === "/api/pipeline") {
    return righe(`SELECT o.*, a.nome azienda, a.comune, a.zona, a.telefono
        FROM opportunita o JOIN aziende a ON a.id=o.azienda_id
        WHERE o.fase NOT IN ('Vinta','Persa') ORDER BY o.valore DESC`);
  }
  if (rotta === "/api/scadenze") {
    return righe(`SELECT s.*, a.nome azienda, a.telefono FROM scadenze s
        JOIN aziende a ON a.id=s.azienda_id ORDER BY s.data`);
  }
  if (rotta === "/api/clienti") {
    return righe(`SELECT a.*, c.id contratto_id, c.data_firma, c.importo, c.dominio,
          c.url_sito, c.provider, c.gmail, c.gmb, c.assistenza, c.saldo,
          c.saldo_incassato, c.note_tecniche, c.canone, c.costo_hosting
        FROM aziende a LEFT JOIN contratti c ON c.azienda_id=a.id
        WHERE a.stato='Cliente' ORDER BY c.data_firma DESC`);
  }
  if (rotta === "/api/preventivi") {
    return righe(`SELECT p.*, a.nome azienda FROM preventivi p
        JOIN aziende a ON a.id=p.azienda_id ORDER BY p.id DESC`);
  }
  m = rotta.match(/^\/api\/preventivo\/(\d+)$/);
  if (m) {
    const p = riga("SELECT * FROM preventivi WHERE id=?", [+m[1]]);
    if (!p) throw new ErroreApi("Preventivo non trovato", 404);
    return { preventivo: p, azienda: riga("SELECT * FROM aziende WHERE id=?", [p.azienda_id]),
             impostazioni: impostazioni() };
  }
  if (rotta === "/api/esporta") {
    return righe(`SELECT a.*,
        (SELECT COUNT(*) FROM attivita t WHERE t.azienda_id=a.id AND ${sqlContattoVero("t")}) n,
        (SELECT MAX(fatta_il) FROM attivita t WHERE t.azienda_id=a.id) u
      FROM aziende a ORDER BY a.zona, a.nome`);
  }
  throw new ErroreApi("rotta sconosciuta: " + rotta, 404);
}

function scrivi(rotta, c) {
  if (rotta === "/api/azienda") {
    const id = salva("aziende", c);
    sincronizzaStato(id);
    return { ok: true, id, scheda: schedaAzienda(id) };
  }
  if (rotta === "/api/contatto") {
    salva("contatti", c);
    return { ok: true, scheda: schedaAzienda(+c.azienda_id) };
  }
  if (rotta === "/api/opportunita") {
    if (c.probabilita === undefined && c.fase) c.probabilita = PROB_FASE[c.fase] ?? 10;
    if (["Vinta", "Persa"].includes(c.fase) && !c.chiusa_il) c.chiusa_il = oggi();
    const id = salva("opportunita", c);
    sincronizzaStato(+c.azienda_id);
    return { ok: true, id, scheda: schedaAzienda(+c.azienda_id) };
  }
  if (rotta === "/api/attivita") {
    if ("ora_prevista" in c) c.ora_prevista = oraHHMM(c.ora_prevista);
    const id = salva("attivita", c);
    if (c.azienda_id) {
      sincronizzaStato(+c.azienda_id);
      return { ok: true, id, scheda: schedaAzienda(+c.azienda_id) };
    }
    return { ok: true, id };
  }

  if (rotta === "/api/chiamata") {
    const aid = parseInt(c.azienda_id, 10) || 0;
    const e = esitoChiamata(String(c.esito || ""));
    const a = aid ? riga("SELECT * FROM aziende WHERE id=?", [aid]) : null;
    if (!a || !e) throw new ErroreApi("azienda o esito non validi", 400);

    const data = c.data || oggi();
    const tipo = TIPI_ATTIVITA.includes(c.tipo) ? c.tipo : "Chiamata";
    const oraSeguito = oraHHMM(c.seguito_ora);
    const archivia = !!c.archivia && !e.contatto && !e.stato;
    const statoFinale = archivia ? "Perso" : (e.stato || "");
    const motivoFinale = archivia ? `Non risponde mai (${(+a.tentativi || 0) + 1} tentativi)` : (e.motivo || "");

    let idChiamata, idSeguito = null;
    DB.exec("BEGIN");
    try {
      const att = { azienda_id: aid, tipo, oggetto: e.eti, note: String(c.note || "").trim(),
                    data_prevista: data, fatta_il: data, esito: e.cod };
      if (c.attivita_id) {
        const vecchia = riga("SELECT * FROM attivita WHERE id=? AND azienda_id=?", [+c.attivita_id, aid]);
        if (vecchia) {
          att.id = vecchia.id;
          att.data_prevista = vecchia.data_prevista || data;
          att.opportunita_id = vecchia.opportunita_id;
        }
      }
      idChiamata = salva("attivita", att);

      if (c.seguito_data && !archivia) {
        idSeguito = salva("attivita", {
          azienda_id: aid, opportunita_id: null,
          tipo: TIPI_ATTIVITA.includes(c.seguito_tipo) ? c.seguito_tipo : (e.tipo_seg || "Follow-up"),
          oggetto: String(c.seguito_oggetto || "").trim() || e.seguito || "Richiamare",
          note: "", data_prevista: c.seguito_data, ora_prevista: oraSeguito, fatta_il: null, esito: "",
        });
      }
      if (e.trattativa) {
        const aperta = riga(`SELECT id FROM opportunita WHERE azienda_id=?
                             AND fase NOT IN ('Vinta','Persa') ORDER BY id DESC LIMIT 1`, [aid]);
        if (!aperta) {
          salva("opportunita", {
            azienda_id: aid, titolo: "Sito web — " + a.nome,
            valore: parseFloat(impostazioni().prezzo_sito ?? "300") || 300,
            fase: "Appuntamento", probabilita: PROB_FASE.Appuntamento,
            chiusura_prevista: fraGiorni(30, data), chiusa_il: null, esito: "", motivo: "",
            note: "Aperta dall’esito della telefonata del " + data,
          });
        }
      }
      const agg = {};
      if (statoFinale) agg.stato = statoFinale;
      if (e.ha_sito) agg.ha_sito = e.ha_sito;
      const chiavi = Object.keys(agg);
      if (chiavi.length) {
        esegui(`UPDATE aziende SET ${chiavi.map((k) => `${k}=?`).join(", ")}, aggiornato=? WHERE id=?`,
          [...chiavi.map((k) => agg[k]), ora(), aid]);
        for (const k of chiavi) traccia("aziende", aid, k, agg[k]);
      }
      if (statoFinale === "Perso") {
        esegui(`UPDATE opportunita SET fase='Persa', probabilita=0, chiusa_il=?, esito='Persa', motivo=?
                WHERE azienda_id=? AND fase NOT IN ('Vinta','Persa')`, [data, motivoFinale, aid]);
      }
      esegui(e.contatto ? "UPDATE aziende SET tentativi=0 WHERE id=?"
                        : "UPDATE aziende SET tentativi=tentativi+1 WHERE id=?", [aid]);
      DB.exec("COMMIT");
    } catch (ex) {
      DB.exec("ROLLBACK");
      throw new ErroreApi("salvataggio non riuscito: " + ex.message, 500);
    }
    sincronizzaStato(aid);
    return { ok: true, id: idChiamata, id_seguito: idSeguito,
             tentativi: valore("SELECT tentativi FROM aziende WHERE id=?", [aid]),
             archiviata: archivia, scheda: schedaAzienda(aid) };
  }

  if (rotta === "/api/attivita/completa") {
    const t = riga("SELECT * FROM attivita WHERE id=?", [+c.id]);
    esegui("UPDATE attivita SET fatta_il=?, esito=? WHERE id=?", [c.data || oggi(), c.esito || "", +c.id]);
    if (t && t.azienda_id) sincronizzaStato(t.azienda_id);
    return { ok: true };
  }
  if (rotta === "/api/contratto") {
    const id = salva("contratti", c);
    rigeneraScadenze(id);
    sincronizzaStato(+c.azienda_id);
    const op = riga(`SELECT id FROM opportunita WHERE azienda_id=? AND fase NOT IN ('Vinta','Persa')
                     ORDER BY id DESC LIMIT 1`, [+c.azienda_id]);
    if (op) {
      esegui("UPDATE opportunita SET fase='Vinta',probabilita=100,chiusa_il=?,esito='Vinta' WHERE id=?",
        [c.data_firma || oggi(), op.id]);
    }
    return { ok: true, id, scheda: schedaAzienda(+c.azienda_id) };
  }
  if (rotta === "/api/scadenza") {
    c.auto = c.auto ?? 0;
    salva("scadenze", c);
    return { ok: true, scheda: schedaAzienda(+c.azienda_id) };
  }
  if (rotta === "/api/scadenza/stato") {
    if (!STATI_SCADENZA.includes(c.stato)) throw new ErroreApi("stato non valido", 400);
    esegui("UPDATE scadenze SET stato=? WHERE id=?", [c.stato, +c.id]);
    traccia("scadenze", +c.id, "stato", c.stato);
    return { ok: true };
  }
  if (rotta === "/api/preventivo") {
    const imp = impostazioni();
    if (!c.id && !c.numero) {
      const n = parseInt(imp.prossimo_numero_preventivo ?? "1", 10) || 1;
      c.numero = `${new Date().getFullYear()}-${String(n).padStart(3, "0")}`;
      imposta("prossimo_numero_preventivo", n + 1);
    }
    c.voci = JSON.stringify(c.voci || []);
    const id = salva("preventivi", c);
    return { ok: true, id, scheda: schedaAzienda(+c.azienda_id) };
  }
  if (rotta === "/api/impostazioni") {
    const vecchi = impostazioni();
    for (const [k, v] of Object.entries(c)) if (v === null || typeof v !== "object") imposta(k, v ?? "");
    // come diceva la schermata: cambiando i mesi inclusi si ricalcolano le scadenze
    if (String(c.mesi_assistenza_inclusa ?? vecchi.mesi_assistenza_inclusa) !== String(vecchi.mesi_assistenza_inclusa)) {
      for (const r of righe("SELECT id FROM contratti")) rigeneraScadenze(r.id);
    }
    return { ok: true, impostazioni: impostazioni() };
  }
  if (rotta === "/api/elimina") {
    eliminaRiga(String(c.tabella), +c.id);
    if (c.azienda_id) return { ok: true, scheda: schedaAzienda(+c.azienda_id) };
    return { ok: true };
  }
  throw new ErroreApi("rotta sconosciuta", 404);
}

/**
 * Il punto d'ingresso: stessa forma di fetch() verso il vecchio api.php.
 * Restituisce i dati, o lancia un errore col messaggio da mostrare.
 */
export async function richiesta(percorso, metodo = "GET", corpo = null) {
  if (!DB) throw new Error("Nessun dato caricato");
  const [rotta, query] = percorso.split("?");
  const Q = new URLSearchParams(query || "");
  // una copia: le rotte modificano l'oggetto ricevuto
  const dati = metodo === "POST" ? scrivi(rotta, JSON.parse(JSON.stringify(corpo || {}))) : leggi(rotta, Q);
  if (metodo === "POST") dopoScrittura();
  return dati;
}

export const _perProve = { righe, valore, oggi };
