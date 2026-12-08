# CRM Webigo — app per il telefono

L'app gira tutta nel telefono: niente server, niente hosting, niente costi.
È ospitata gratis da GitHub Pages; i **dati dei clienti non stanno qui**:
si caricano nell'app dal file di backup (`.db`) e restano salvati sul telefono.

- Salvataggio automatico a ogni modifica, più una copia interna al giorno (ultime 5).
- *Impostazioni → Salva backup*: crea il file da tenere su iCloud Drive o Google Drive.
- *Impostazioni → Ripristina da un file*: ricarica un backup (anche quelli del vecchio sito).

Tecnica: le stesse schermate del vecchio CRM PHP; `js/server.js` è la traduzione
di `api.php` + `lib/db.php` e lavora su SQLite nel browser (sql.js, licenza MIT,
in `vendor/`). Il database è lo stesso file `.db` di prima.
