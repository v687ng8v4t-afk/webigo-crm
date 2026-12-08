// Tutte le aziende in un file CSV (per Excel o Numbers).
import { api, oggi, toast } from "../nucleo.js";
import { scarica } from "../archivio.js";

export async function render(el) {
  const righe = await api.get("/api/esporta");
  const c = (v) => {
    const s = String(v ?? "");
    return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const testa = ["Nome", "Comune", "Zona", "Tipologia", "Telefono", "Sito", "Stato", "Canale",
                 "Contatti", "Ultima attività", "Note"];
  const corpo = righe.map((a) => [a.nome, a.comune, a.zona, a.tipologia, a.telefono, a.ha_sito,
    a.stato, a.canale, a.n, a.u || "", a.note].map(c).join(","));
  const csv = "﻿" + [testa.join(","), ...corpo].join("\r\n");
  scarica(new Blob([csv], { type: "text/csv;charset=utf-8" }), `webigo_crm_${oggi()}.csv`);
  toast("Esportate " + righe.length + " aziende");
  history.back();
  el.innerHTML = "";
}
