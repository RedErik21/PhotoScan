# Novità di PhotoScan

Ogni versione ha una sezione `## <versione>`. Il workflow `.github/workflows/release.yml` usa la sezione
della versione taggata come testo della Release, e PhotoScan la mostra in Impostazioni > Aggiornamenti
prima dell'installazione. Per una versione senza sezione la Release usa le note generate da GitHub.

## 0.1.37

Major feature and mobile experience update.

- **Smartphone Wi-Fi access with QR code & PIN:** enable on-demand local Wi-Fi sharing right from the new unified quick-tools pill (`[QR] [?] [Language]`) in the header. Scans an offline-generated QR code on your home Wi-Fi with a temporary 6-digit PIN — 100% local and shuts down automatically when PhotoScan closes.
- **Optimized Mobile UI:** updated compact topbar with the new PhotoScan icon, single-row layout without duplicate search or QR buttons on phones, translucent bottom navigation with *People* quick access on mobile clients, and tighter Home/Gallery spacing.
- **Floating In-App Video PiP & Slideshow:** detach videos into a draggable in-app mini-player (keeping playback active while browsing other pages, showing the PhotoScan title instead of a localhost URL) and enjoy full-screen photo slideshows (`Space` to pause/resume).
- **Side-by-Side Compare, Privacy ZIP Export & Date Fix:** select 2 photos in Gallery to compare them side by side with synchronized zoom, export selected files as a ZIP archive (with optional EXIF/GPS stripping for privacy), and fix wrong EXIF timestamps in batch or from the viewer.
- **Photo Notes & Tags + Smarter Search:** add custom notes and tags to any photo or video, instantly searchable alongside AI visual search, plus new *Favorites*, *With GPS*, and *Orientation* search filter pills.
- **Blurry & Dark Photo Detector:** new card in *Free up space* that scans cached thumbnails locally to surface out-of-focus or underexposed shots for quick cleanup.
- **Organize polish:** fixed the *Physical copy* mode toggle when no destination folder is saved yet, and aligned the Organize configuration bar onto a clean single row.

## 0.1.36

Stability, reliability, and UI polish release following a full codebase audit.

- **Reliability fixes:** safely guard optional ONNX attributes in `Embedder`, keep `Embedder(cfg, device="cpu")` signature backwards-compatible while running text search in full `float32` precision, and prevent literal `"null"` text from ever rendering in Duplicates and People selection controls.
- **Test suite alignment:** updated media (WebP thumbnails), cleanup (`cancelled` field), and model profile tests so the full API test suite stays green.
- **Recent highlights included:** hybrid AI + metadata search, redesigned People directory & Organize preview, universal `?` page guide in 10 languages, resilient face model downloads, and Windows 11 taskbar icon fix.

## 0.1.35

Fix errore `TypeError: Job.update() got an unexpected keyword argument 'detail'` durante lo spostamento in blocco dei duplicati nel Cestino.

- **Job in background (`fotoscan/server/jobs.py`):** aggiunti il campo `detail: str = ""` e il parametro `detail: str | None = None` in `Job.update(...)`, così lo spostamento in blocco dei duplicati nel Cestino funziona correttamente e mostra in diretta lo spazio liberato.

## 0.1.34

Fix collegamento stato archivio nella barra laterale.

- **Barra laterale (`48.205 elementi · Analizzato`):** cliccando sul riquadro stato in fondo alla sidebar si apre sempre la pagina **Analisi** (`#/cleanup?tab=index`), anche quando ci sono file illeggibili (che restano accessibili dal pulsante «Vedi» in Home e da `/broken`).

## 0.1.33

Ricerca più precisa e ibrida (AI visiva `float32` + nomi persone, album, cartelle e file).

- **Massima precisione `float32` per le query di ricerca:** disattivata la quantizzazione `INT8` sull'encoder testuale della ricerca (`quantize=False`), eliminando lo scarto sui punteggi SigLIP 2 mantenendo risposte istantanee.
- **Ricerca ibrida (AI + metadati):** cercare un nome di persona, un album, una cartella o un nome file ora trova subito anche le corrispondenze testuali nel catalogo oltre a quelle visive dell'IA.

## 0.1.32

Fix definitivo dell'icona di PhotoScan nella barra delle applicazioni di Windows 11.

- **Identità finestra in `PhotoScan.exe`:** rimossa la forzatura dell'AUMID `FotoScan.App` su `PhotoScan.exe` (`FROZEN`), così Windows 11 usa direttamente l'icona incorporata dell'eseguibile + `Form.Icon` / `WM_SETICON` invece di cercare un AUMID non registrato nel Menu Start (causa del foglio bianco).

## 0.1.31

Restyling visivo della pagina **Cerca**.

- **Layout arioso a tutta larghezza:** rimosso il limite stretto di `760px`, con le card *Idee di ricerca* e *Ricerche recenti* disposte in griglia a 2 colonne su schermi ampi.
- **Filtri Anno e Persona in stile pill M3:** stilizzati con icone integrate (`calendar_today`, `face`), bordi arrotondati e focus coordinato con la barra di ricerca Spotlight.

## 0.1.30

Animazioni più fluide e caricamento istantaneo nella Rubrica Persone e in Organizza.

- **Caricamento progressivo in Persone:** il passaggio da Rubrica a **«Persone da identificare»** ora carica blocchi da 80 volti alla volta con scorrimento automatico (`IntersectionObserver`), rendendo il cambio vista istantaneo anche con oltre 1.000 volti invece di bloccare l'interfaccia.
- **Transizioni morbide e skeleton:** aggiunta la transizione `.fs-panel-enter` (`190ms`) al cambio scheda/cartella e skeleton fotografico durante l'anteprima delle cartelle in **Organizza**.

## 0.1.29

Layout a tutta larghezza su tutte le pagine.

- **Rimosso il limite orizzontale (`max-width`)** dalle pagine *Organizza*, *Aiuto*, *NAS*, *Telefono*, *Impostazioni* e *File illeggibili*, così tutte le viste sfruttano l'intera larghezza della finestra.
- **File illeggibili:** allineata orizzontalmente la card «Stato nel catalogo» (`flex-direction: row`).

## 0.1.28

Pagina **Luoghi** ripulita e resa più utile.

- **Rimosso il selettore «Quartiere»** (che spezzava la stessa città in celle duplicate senza nomi reali di quartiere): i luoghi ora sono raggruppati in modo naturale per città/zona.
- **Ricerca istantanea e ordinamento:** aggiunti la barra **«Cerca città o luogo…»** e il selettore di ordinamento **Più foto / A–Z**.
- **Rimossa la sezione Persone duplicata** in fondo a Luoghi (le persone hanno già la loro Rubrica dedicata).

## 0.1.27

Rifiniture UI in Galleria, Aiuto e Libera spazio.

- **Galleria (Foto e video) senza vibrazioni su hover:** rimosso il `scale(1.02)` sulle miniature al passaggio del mouse che causava vibrazioni sub-pixel sulle foto adiacenti su Windows/HiDPI, mantenendo lo state layer M3 pulito.
- **Pagina Aiuto sistemata:** corretta la card «Sostieni lo sviluppo» (`flex-direction: row`, eliminato lo spazio vuoto verticale) e risolto il taglio/overflow orizzontale della scheda «Identico o quasi uguale?».
- **Etichette aggiornate:** «Torna a Organizza» → **«Torna a Libera spazio»** e «Apri Organizza» → **«Apri Libera spazio»**.

## 0.1.26

Fix definitivo dell'icona di PhotoScan nella barra delle applicazioni di Windows 11.

- **Windows 11 taskbar icon (`PKEY_AppUserModel_RelaunchIconResource`):** corretto il valore passato a Windows Shell da `,0` (ID risorsa inesistente che faceva mostrare il foglio bianco) al percorso diretto di `photoscan.ico` (con ripiego `,-1` sul `RT_GROUP_ICON` ID `1` dell'eseguibile).

## 0.1.25

Centratura pixel-perfect delle icone in tutta l'app e rifinitura della Rubrica **Persone**.

- **Centratura globale delle icone:** allineati `md-icon` e `.material-symbols-outlined` (`inline-flex`, `--md-icon-size`) così ogni icona dentro cerchi, pulsanti pill, barra duplicati, vista Organizza e pulsante guida `?` risulta perfettamente centrata.
- **Persone — pulsante «Persone da identificare (N)»:** la Rubrica mostra di default le persone già nominate in modo pulito e nasconde i volti non identificati (e i suggerimenti di unione) dietro il pulsante dedicato **«Persone da identificare (N)»**, con ritorno immediato alla rubrica.
- **Rifinitura pulsante `?`:** migliorato il posizionamento e il bordo del tasto guida flottante in alto a destra.

## 0.1.24

Pagina **Persone** ripensata come **Rubrica** per gestire facilmente anche centinaia di volti.

- **Vista Rubrica (Contacts Directory):** elenco compatto con avatar circolare, nome, numero di foto e azioni rapide (Rinomina, Unisci, Nascondi) mantenendo anche il drag-and-drop e la selezione multipla.
- **Schede separate e ricerca istantanea:** separa **Con nome** (raggruppate alfabeticamente **A–Z** con barra di salto rapido), **Da nominare** (ordinate per numero di foto con filtro rapido **`≥ 5 foto`** per nascondere le comparse) e **Tutte**, più barra di ricerca in tempo reale e switch tra **Vista rubrica** e **Vista griglia**.

## 0.1.23

Download resiliente dei modelli Volti (retry + mirror), analisi non bloccante, tasto guida `?` su tutte le pagine e fix controllo nuovi file.

- **Volti più affidabili senza bloccare l'analisi:** `ensure_models` esegue ora **3 tentativi automatici** con pausa crescente e **mirror di riserva su Hugging Face** (sempre verificato con SHA-256). Se manca internet o il DNS fallisce, l'analisi delle foto si conclude comunque con successo invece di fallire, mostrando un messaggio chiaro e permettendo di riprovare dalla pagina **Persone**.
- **Tasto guida `?` visibile su tutte le pagine:** aggiunto il pulsante contestuale `?` in alto a destra anche nelle viste desktop che nascondono la topbar (*Cerca*, *Persone*, *Statistiche*, *Libera spazio*, *Organizza*, *Telefono*, *NAS*, *Impostazioni*, *Aiuto*).
- **Pagina dedicata «File illeggibili e mancanti» (`/broken`):** cliccando sugli errori di analisi o sui file illeggibili (da Home o dalla barra laterale) si apre ora una vista dedicata con elenco, motivo leggibile, pulsante **«Riprova tutti»** e pulizia sicura dal catalogo, senza aprire erroneamente *Organizza*.
- **Fix controllo rapido nuovi file:** corretto `/api/index/quick-check` per leggere `cfg.source_dir` senza errori nel log.

## 0.1.22

Navbar laterale per sezioni, nuova vista **Organizza** con anteprima fotografica, guida contestuale `?` in tutte le pagine, Aiuto completo, traduzioni aggiornate e fix icona taskbar Windows.

- **Navbar verticale divisa per sezioni:** *Libreria*, *Strumenti* (*Libera spazio* + *Organizza*), *Importa e Backup* (*Telefono* + *NAS*) e *Sistema*, con separatori visivi puliti e correzione dell'evidenziazione singola della voce attiva.
- **Nuova vista Organizza (`/organize`):** layout pulito con scelta destinazione, **Collegamenti (`hardlink`, 0 byte extra)** o **Copia fisica**, albero delle cartelle proposte e **anteprima fotografica interattiva** dei file in ciascuna cartella prima di applicare.
- **Tasto `?` contestuale nell'header di tutte le pagine:** spiega subito cosa si fa nella pagina corrente, tradotto in tutte le 10 lingue.
- **Pagina Aiuto arricchita:** aggiunta la sezione **«Guida alle funzionalità»** completa allineata al manuale utente.
- **Traduzioni complete (10 lingue):** aggiornati tutti i dizionari (`en`, `es`, `fr`, `de`, `pt`, `zh`, `ja`, `hi`, `ar`) con tutti i nuovi testi di `v0.1.21` e `v0.1.22`.
- **Fix UI Duplicati e icona Windows:** aumentata la spaziatura della barra sticky sopra la linea divisoria e impostata l'icona di PhotoScan direttamente su WinForms `Form.Icon` + `SetClassLongPtrW` + `WM_SETICON` per la barra delle applicazioni di Windows.

## 0.1.21

Ricerca avanzata per similarità, privacy, miniature WebP, ONNX/DirectML e rifiniture UI.

- **Trova foto simili & filtri combinati:** nuovo pulsante **«Trova foto simili»** nel visualizzatore e filtri opzionali per **Anno** e **Persona** nella ricerca.
- **Esportazione senza metadati (privacy):** nuova azione **«Scarica senza metadati»** nel visualizzatore per condividere immagini ripulite da EXIF, GPS, XMP e IPTC.
- **Miniature WebP:** le miniature in cache vengono salvate in formato WebP, risparmiando circa il 30-40% di spazio su disco e velocizzando lo scorrimento della Galleria.
- **Controllo rapido nuovi file all'avvio:** verifica non bloccante in Home che segnala eventuali nuove foto aggiunte nelle cartelle configurate.
- **Supporto ONNX / DirectML per gli embedding:** se disponibile un modello esportato in ONNX con `onnxruntime` / `onnxruntime-directml`, `Embedder` lo usa automaticamente con ripiego trasparente su PyTorch.
- **UI Duplicati:** rimosso il testo `null` nella barra azioni, centrato perfettamente le icone di scelta visualizzazione e aumentata la spaziatura della barra superiore.

## 0.1.20

Prestazioni su PC senza GPU NVIDIA (AMD, Intel, CPU e PC datati).

- **Rilevazione automatica + scelta utente:** riconosciute le GPU AMD/Intel su Windows e i PC con poca RAM/pochi core, proponendo automaticamente il profilo più adatto (e lasciando all'utente la scelta in Onboarding, Impostazioni e Installer).
- **Modalità veloce su processore (INT8):** attiva di default su CPU (`cpu_fast`), ottimizza thread fisici e quantizzazione dinamica `INT8` (disattivabile in Impostazioni > Generale > Modello AI e calcolo).
- **Nuovo modello ultra veloce (`CLIP ViT-B/32`, ~600 MB):** ~4× più rapido su CPU rispetto a SigLIP 2, consigliato automaticamente su PC con < 8 GB di RAM o ≤ 4 core senza NVIDIA e selezionabile anche in `PhotoScan-Setup.exe`.
- **Volti su GPU AMD/Intel (Windows DirectML):** supporto a `DmlExecutionProvider` in `onnxruntime` con ripiego automatico su CPU.

## 0.1.19

Icona barra delle applicazioni su Windows e aggiornamento automatico di piano e duplicati.

- Windows: impostata l'icona di PhotoScan direttamente sulla finestra (`WM_SETICON` e `AppUserModel`) così nella barra delle applicazioni e in `Alt+Tab` compare l'icona corretta invece del foglio bianco.
- Analisi: al termine dell'indicizzazione, se ci sono nuove foto analizzate non ancora nel piano, PhotoScan ricalcola automaticamente piano e duplicati.
- Duplicati: aggiunto un avviso in alto con pulsante **«Ricalcola ora»** quando ci sono foto analizzate non ancora incluse nell'elenco.

## 0.1.18

Installer multilingua e rifinitura grafica di Avanzate e NAS.

- `PhotoScan-Setup.exe` ora supporta le stesse **10 lingue** dell'app (`it`, `en`, `es`, `fr`, `de`, `pt`, `zh`, `ja`, `hi`, `ar` con RTL), con rilevamento automatico della lingua del sistema e selettore nella barra in alto.
- **Impostazioni > Avanzate**: ridisegnata con schede Material 3 (`.settings-card`), icone dedicate, sezione collassabile rifinita per calibrazione/modelli personalizzati e barra inferiore per il ripristino predefiniti.
- **NAS**: colonne *Invia* e *Ricevi* allineate in altezza su desktop, barra percorso centrata, card KPI con hover e griglia contatori adattiva su schermi stretti.

## 0.1.17

Download modelli AI più affidabile e visibile.

- Disattivato `hf_xet` (`HF_HUB_DISABLE_XET=1`) in favore del download HTTPS standard di Hugging Face, risolvendo gli stalli allo `0%` su Windows / reti con firewall.
- Avanzamento live durante il primo download del modello AI: l'interfaccia mostra ora la fase dedicata *«Download del modello AI in corso»* con barra animata e **MB scaricati in tempo reale**.
- Soppresso il falso avviso sui symlink / privilegi di amministratore di `huggingface_hub` su Windows (`HF_HUB_DISABLE_SYMLINKS_WARNING=1`).

## 0.1.16

Traduzione completa dell'interfaccia (10 lingue).

- Tradotte tutte le **~1.750 stringhe** dell'intera applicazione in 9 lingue straniere (`en`, `es`, `fr`, `de`, `pt`, `zh`, `ja`, `hi`, `ar` con RTL), oltre all'italiano predefinito.
- Dizionari separati per lingua (`frontend/js/locales/<lingua>.json`) caricati su richiesta solo per la lingua attiva.
- Motore multilingua potenziato: traduzione automatica di etichette con contatori o dimensioni tra parentesi (es. `Identici (120)`, `Cestina solo le copie (90 GB)`), contatori plurali (`12 foto`, `24 gruppi`, `48.682 file`), righe di stato con `·` e testi `supporting-text` dei campi Material Web.

## 0.1.15

Correzioni e riorganizzazione Impostazioni.

- Duplicati: risolto un errore `500 KeyError` su `GET /api/duplicates` quando `plan` conteneva riferimenti a file appena rimossi dal catalogo.
- Impostazioni: spostata la sezione «Per esperti» (calibrazione modelli e modelli personalizzati) da Generali ad Avanzate.

## 0.1.14

Duplicati: avanzamento live, Annulla, Ripristina dal Cestino e UI più chiara.

- Spostamento massivo nel Cestino (`Cestina solo le copie`) ora gira come job in background con barra di avanzamento live (file elaborati e spazio liberato) e pulsante **Annulla**; se provi a chiudere PhotoScan mentre è in corso, l'app ti avvisa.
- **Ripristina dal Cestino**: l'ultimo lotto spostato nel Cestino viene ricordato nel catalogo e può essere ripristinato istantaneamente nei percorsi originali (Windows `$Recycle.Bin` e Linux XDG Trash) senza mai sovrascrivere file esistenti, sia dallo snackbar sia dalla barra azioni.
- Pulsanti di densità in Duplicati ridisegnati come barra compatta solo icone con tooltip.
- Testi e conferme di eliminazione in Duplicati resi espliciti (*«Cestina solo le copie»*, *«Originale (resta salvo)»*) per chiarire che 1 originale per gruppo resta sempre al sicuro.

## 0.1.13

Multilingua, duplicati e backup dal telefono.

- Supporto multilingua nell'applicazione (10 lingue: Italiano, English, Español, Français, Deutsch, Português, 中文, 日本語, हिन्दी, العربية con supporto RTL), con rilevamento automatico della lingua del sistema, date/numeri localizzati e selettore nella barra in alto e in Impostazioni > Aspetto.
- Duplicati: risolto il bug della paginazione infinita che ricaricava tutti i gruppi in catena anche senza scorrere la pagina.
- Importazione dal telefono (Windows): polling adattivo in `Wait-CopyDone` (50 → 400 ms), cache delle cartelle di staging e risoluzione percorso calcolata una sola volta per sessione.

## 0.1.12

Correzioni e diagnostica.

- Indicizzazione: se il caricamento iniziale di PyTorch fallisce (DLL mancanti, file di paging insufficiente o antivirus), l'app non maschera più il problema con il secondo errore `torch can only be initialized once per process` e registra subito il motivo reale.
- Indicizzazione: anche gli errori durante la scansione iniziale dei file vengono registrati e mostrati all'utente.
- Metadati video (`ffprobe`), rilevamento hardware e controllo processi (`tasklist`): forzata la decodifica UTF-8 su Windows per evitare errori con percorsi o tag non-ASCII; riconosciuto `PhotoScan.exe` nel fallback del monitoraggio processi.
- Aggiornamenti: aggiunto `timeout` alla connessione SQLite usata per il backup del catalogo.
- NAS: il cambio della disposizione delle cartelle mostra un avviso e ripristina la scelta se il salvataggio fallisce.

## 0.1.11

Avvio, aggiornamenti e pacchetti.

- Aggiornamenti molto più leggeri su Windows: PyTorch, torchvision e transformers escono dal pacchetto dell'app e diventano un "runtime" a parte, scaricato solo quando cambia la sua versione. Un aggiornamento normale pesa poche centinaia di MB invece di alcuni GB. Le versioni fino alla 0.1.10 continuano ad aggiornarsi dal pacchetto completo, che resta in ogni Release.
- Ogni Release pubblica `SHA256SUMS`: l'aggiornamento e `PhotoScan-Setup` verificano ogni file prima di estrarlo. Le parti `.001/.002` incomplete (Release ancora in caricamento) non vengono più offerte e i download riprendono dopo un'interruzione; i file `.part` non restano più sul disco.
- La Release nasce come bozza e diventa pubblica solo dopo il caricamento di tutti i file e dopo le prove di fumo (l'exe importa PyTorch e transformers, anche col runtime a parte).
- «Installa automaticamente» ora funziona anche nell'eseguibile Windows e nell'AppImage (prima l'aggiornamento scaricato restava fermo).
- Impostazioni > Aggiornamenti: «Altre versioni» (elenco delle Release con note, «Scarica installer» e «Installa questa versione», anche più vecchia: prima del downgrade si salva una copia del catalogo) e «Disinstalla».
- Disinstallazione: PhotoScan compare in «App installate» di Windows (senza amministratore). Il disinstallatore chiude l'app, mostra cosa toglie e quanto spazio libera, e conserva di default catalogo, cache e impostazioni. Non tocca mai le cartelle delle foto. Su Linux toglie il collegamento nel menu e, a scelta, i dati.
- `PhotoScan-Setup` accetta `--version`, `--silent` e `--uninstall`, sceglie la versione dalla finestra e non distrugge più l'installazione esistente se PhotoScan è aperto (la vecchia cartella torna al suo posto).
- Il collegamento sul Desktop e nel menu Start si crea anche con nomi utente con apostrofi o accenti e con il Desktop spostato da OneDrive; se non si riesce lo dice.
- Avvio: due doppi clic ravvicinati non lanciano più due server sullo stesso catalogo; la finestra di attesa compare se l'avvio è lento; il server si spegne con l'ultima finestra chiusa; il processo del server non viene più terminato se il suo numero è stato riutilizzato da un altro programma; la porta resta la stessa a ogni avvio; WebView2 assente o rotto ripiega su Edge/Chrome; preferenze e «Più tardi» del banner restano tra un avvio e l'altro.
- Linux: Chromium e zenity partono anche dall'AppImage (variabile `LD_LIBRARY_PATH` ripulita); senza browser né zenity il server non si spegne subito; l'AppImage si sostituisce anche su un altro disco; «Installa e riavvia» riapre l'app.
- Aggiornamento di `PhotoScan.exe`: messaggio chiaro se la cartella non è scrivibile (Program Files) o se Windows blocca lo script PowerShell; il runtime vecchio si toglie solo dopo un avvio riuscito.
- `importazione dal telefono` funziona di nuovo nell'exe (`phone_mtp.ps1` mancava nel pacchetto).
- Confronto delle versioni corretto con quattro numeri e con etichette di prova (alpha, beta, rc).
- Dipendenze bloccate alle versioni provate (`requirements.txt`, `requirements-runtime.txt`).

Sicurezza e protezione dei file.

- Il server risponde solo a richieste dirette a questo PC (`127.0.0.1`, `localhost`): una pagina web aperta nel browser non può più leggere le foto né comandare l'app.
- Nomi di album, persone ed etichette non vengono più interpretati come HTML nei messaggi.
- Cestino sicuro su Windows e Linux: se un file non può andare nel Cestino (Cestino disattivato o pieno, disco di rete) PhotoScan si ferma e lo dice, invece di cancellarlo per sempre.
- Duplicati: se l'originale di un gruppo sparisce, al suo posto va una copia identica e non una foto solo simile; «Cestina copie» salta i gruppi il cui originale non è più sul disco; la scelta manuale dell'originale non lascia più spostamenti sbagliati dopo un ricalcolo.
- Importazione dal telefono: i file copiati a metà (cavo staccato, annullamento) non finiscono più nell'archivio; foto diverse con lo stesso nome non vengono più scartate né duplicate a ogni importazione; un telefono scollegato non blocca più l'importazione per ore.
- NAS: invio e pulizia rifiutano una cartella NAS uguale alla sorgente; la pulizia conferma l'elenco esatto dei file mostrato in anteprima; operazioni di rete con tempo massimo.
- Crea cartelle: mai sovrascrivere, nomi riservati di Windows e nomi troppo lunghi gestiti, controllo dello spazio e dei collegamenti prima di iniziare, arresto a disco pieno.

Correzioni.

- La data di ripresa dei video viene letta correttamente (prima veniva usata la data del file): alla prossima analisi PhotoScan la ricalcola per i video già presenti.
- Senza ffmpeg, con un disco scollegato o con un formato non supportato i file non vengono più nascosti per sempre come «danneggiati»; «Rimuovi danneggiati» ricontrolla ogni file prima di toglierlo.
- Persone: un errore della GPU o di lettura non segna più le foto come «analizzate senza volti»; «Azzera scansione volti» conserva i nomi; avatar sempre del volto giusto; ripiego automatico sulla CPU; «Annulla esclusione» riporta il volto alla sua persona.
- Analisi: ripiego sulla CPU se la GPU non funziona, lotto ridotto se la memoria finisce, disco scollegato senza errori permanenti, cartelle di servizio dei NAS (`@eaDir`, `#recycle`…) ignorate, percorsi lunghi su Windows, «Ferma» su Linux, messaggio chiaro se il modello cambia.
- Un NAS o un disco di rete spento non blocca più l'interfaccia; meno errori «database is locked» durante l'analisi.
- Link «Vedi dettagli», «Vedi nei duplicati» e fine del primo avvio aprono la pagina giusta; doppio clic sul Cestino innocuo; l'app aspetta il server anche se parte lentamente.
- `config.json` danneggiato salvato come `config.json.bad` invece di essere perso; salvataggi atomici.

## 0.1.10

- Indicizzazione nell'eseguibile Windows corretta: l'errore "operator torchvision::nms does not exist" su AutoProcessor è risolto.
- Build Linux (AppImage) funzionante.
- Risorsa di versione di `PhotoScan.exe` solo su Windows.

## 0.1.8

Non pubblicata da sola: la build Windows e Linux di questa versione è fallita (vedi 0.1.9). Il contenuto è nella 0.1.9.

- NAS: invio e ricezione verificati con hash, pulizia nel Cestino, rifiuto dei dischi di rete.
- Ricerca: modello caricato al primo uso e scaricato dopo 10 minuti di inattività.
- Video: correzione dei fotogrammi uguali nei video lunghi.
- Server: cache di stato, limiti su job e cache in memoria, errori interni non esposti.
- Database: schema e migrazioni eseguite una volta per catalogo, indici aggiuntivi.
- Frontend: polling fermo con finestra nascosta, SSE con backoff, asset in cache.
- Indicizzazione: embedding letti una volta, benchmark con il batch reale.
- Opzioni avanzate: raggruppamento volti approssimato (spento di default).

## 0.1.7

- Persone: gruppi di suggerimento, segnala «Diverse», unione annullabile, divisione di una persona.
- Indicizzazione: stato con codice di errore, ultimo ribasamento e sorgente raggiungibile.
- Disco di rete: rilevamento della raggiungibilità.

## 0.1.6

- Linux: finestra con l'icona di PhotoScan e voce nel menu applicazioni.
- Sito: download diretto per Linux (AppImage).

## 0.1.5

- Release automatica per Windows e Linux.
- Aggiornamento: scelta della versione CPU o GPU.
- Test automatici di installazione e aggiornamento.

## 0.1.4

- Aggiornamento automatico di `PhotoScan.exe`: download, installazione alla chiusura e ripristino se il pacchetto è rotto.
- Nome del prodotto unificato in «PhotoScan».
- Nuova sezione Aiuto.
- Launcher di installazione che sceglie CPU o GPU in base all'hardware.

## 0.1.3

- Banner degli aggiornamenti in fondo alla pagina: download con avanzamento, installa al riavvio, «Più tardi».
- Aggiornamenti dal repository GitHub ufficiale.
