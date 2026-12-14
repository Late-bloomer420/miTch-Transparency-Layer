# Live-Browserbeleg: AskMI-Altersnachweis per Wallet-QR-Link

**Datum:** 2026-12-14  
**Tags:** `qa`, `network-observation`, `transparency`, `synthetic-only`  
**Status:** Begrenzte Browserbeobachtung der öffentlichen Testdemo. Kein Audit der Plattformen und kein Test der Extension.

## Ergebnis

Die öffentliche Demo erzeugte eine echte QR-Anfrage. Der zugehörige Link öffnete die gehostete AskMI-Wallet in einem zweiten Chromium-Tab. Das fiktive Profil **18+** wurde ausgestellt und in der Wallet freigegeben. Der Live-Verifier antwortete mit HTTP 200 und `CONFIRMED`; die Demo zeigte das Ergebnis nach der Statusabfrage an. Ein zweiter frischer Browserkontext bestätigte den Ablauf.

Die Präsentation enthielt genau **eine fachliche Offenlegung**: `age_over_18` als Boolean. Der Verifier meldete denselben Namen als geteiltes Attribut. In den inspizierten Altersnachweisen waren kein numerisches Alter, Geburtsdatum und kein Name enthalten. Die Präsentation war dennoch **kein datenfreier Ja/Nein-Kanal**: Sitzung, Schlüsselbindung und weitere technische Felder wurden übertragen.

## Methode und Herkunft

- Erster Lauf gestartet **2026-12-14, 08:08:54 UTC**, Linux Chromium **158.0.8127.0**, Playwright **1.62.0**, frischer Browserkontext ohne frühere Benutzerdaten. Aus der [öffentlichen Pages-Demo](https://late-bloomer420.github.io/miTch/#live-crypto-proof) wurde der Wallet-Link des erzeugten QR geöffnet. Kein physischer Kamerascan, kein iOS, kein Standalone-Fenster, keine separate Browser-Simulation, kein realer Ausweis.
- Die ausgelieferte Pages-HTML hatte SHA-256 `7be134bd57c56187fa8812679789cb8fbc112c4f647e08bcc69ae7bc7c0cd84e`. Bytegleich mit [site/index.html an 3f5fbfa](https://github.com/Late-bloomer420/miTch/blob/3f5fbfad1f1c886ab49496536ab53f74b8e146af/site/index.html). Der Live-Worker meldete denselben Git-Tag in `/health`. [Pages-Deploy](https://github.com/Late-bloomer420/miTch/actions/runs/49157202401) · [Worker-Deploy](https://github.com/Late-bloomer420/miTch/actions/runs/49157109034) · [Wallet-Deploy](https://github.com/Late-bloomer420/miTch/actions/runs/49156917797). Der während des Tests kontaktierte Wallet-Origin wurde beobachtet; die Wallet-Bundle-Dateien wurden nicht unabhängig gegen den Build gehasht.
- Browser-Response-Ereignisse für beide Tabs ab Navigation bis zum sichtbaren Ergebnis. Je Ereignis Methode, Zielhost, redigierte Route, ausgewählte Headernamen und Status. JSON-Nutzlasten und SD-JWT-Struktur ausschließlich für eigene synthetische Testendpunkte im Arbeitsspeicher ausgewertet. Für externe Assets nur Zielhost und Status. Kein Roh-HAR, keine Protokollierung von Headerwerten, vollständigen URLs, Token, Sitzungs- oder Schlüsselwerten. Kein Anspruch auf vollständige Erfassung von Preflights, Hintergrunddiensten, späterem Verkehr oder Server-zu-Server-Anfragen. Der Browser lief in der verwalteten TLS-Umgebung; kein TLS-Bypass.
- Die Quelle bestimmt die Aussage: Parserbeobachtung ≠ Verifier-Selbstauskunft ≠ Quellcodebefund ≠ verifizierte Betriebsdaten.

## Beobachtete Wege

| Station → tatsächliches Ziel | Browserbeobachtung | Speicher, Zugriff und Löschfrist |
| --- | --- | --- |
| Browser → `late-bloomer420.github.io` | Seiten-HTML und gleichoriginiges QR-Skript, jeweils HTTP 200. Gewöhnliche Browser-/Client-Hinweise in den beobachteten Headern. | Pages-/CDN-Zugriffsprotokolle, IP-Aufbewahrung und Zugriff nicht geprüft. |
| Pages → `fonts.googleapis.com`, `fonts.gstatic.com` | Externe Schriftressourcen: ein Request an den ersten, zwei an den zweiten Host im ersten Lauf, alle HTTP 200. Nur Host und Status erfasst. | Keine Aussage über die dortigen Logs oder Zwecke; beobachteter Kontakt, kein Tracker-Urteil. |
| Pages → `askmi-live-api.askmi.workers.dev` | `GET /health` 200; `POST /askmi/connect/sessions` 201 mit `policyId`. Antwort enthielt u. a. Sitzungskennung, Ablaufzeit und Wallet-Link. Statusabfragen `GET /askmi/connect/sessions/:id` 200, in den beiden Läufen zehn- bzw. neunmal; nach Abschluss u. a. `result.eligible`, `outcome` und vom Verifier gemeldete `claimsShared`. Die Sitzung ist zum Abruf nötig und technisch zuordenbar. | Browser kann Storage, Telemetrie, Zugriff und Löschfristen des Workers oder der Plattform nicht prüfen. Eine Ablaufzeit für die Sitzung ist keine Löschfrist für sämtliche Kopien. |
| Browser → `askmi-wallet.pages.dev` | Wallet-Dokument 200; Query-**Namen** `state`, `nonce`, `request_uri`; Wallet-Assets vom selben Origin. Die in `request_uri` eingebettete URL zeigte auf den Worker-Pfad `/askmi/connect/sessions/:id/request`. Die Anfrage-URL trägt damit Sitzungs- und Anfragekontext, auch ohne fachliche Personenattribute. | Ob Host-, Proxy- oder Security-Logs vollständige URLs oder Query-Werte übernehmen, blieb offen. |
| Wallet → Worker als **Demo-Aussteller** | `POST /credential` 200. Request enthält `profile`, `policyId`, `credential_definition` und `proof.jwk` mit öffentlichem Schlüsselmaterial (`kty`, `crv`, `x`, `y`; kein privates `d` in den inspizierten Schlüsselfeldern). Antwort enthält einen signierten Testnachweis. Das fiktive Profil ist damit dem Aussteller bekannt. | Browser-Wallet-Speicher, Worker-/Cloud-Logs und etwaige weitere Verarbeitung wurden nicht inspiziert. |
| Wallet → Worker als **Verifier** | `GET /askmi/connect/sessions/:id/request` 200; Anfrage enthielt u. a. `client_id`, `nonce`, `state` und `presentation_definition`. `POST /askmi/connect/sessions/:id/opened` 204 ohne erfassten JSON-Nutzinhalt; dieses Öffnungssignal und der Nachweis sind getrennte Schritte. `POST /askmi/connect/sessions/:id/presentation` 200 mit `vp_token`, `state`, `presentation_submission` und `padding`. | Kein Zugriff auf interne Speicherung, Persistenz, Status-/Trust-Abfragen des Servers, Backups oder vollständige Cloud-Logs. |
| Verifier → Pages | Abschluss im gepollten Sitzungsstatus: `CONFIRMED`, explizites Ergebnis und als fachliches Feld `age_over_18` gemeldet. | Die Demo zeigt den Verifierstatus, ist kein Handelssystem. Kein Händler-Backend, kein Kassen-, Liefer- oder Auftragslog getestet. |

### Technische Lesart

- Der SD-JWT enthält neben der einzigen fachlichen Offenlegung u. a. Aussteller/Typ, Zeiten, Disclosure-Hashes und einen im Credential gebundenen öffentlichen Holder-Schlüssel. Der Key-Binding-JWT enthielt `aud`, `iat`, `nonce` und `sd_hash`. Keine private Schlüsselkomponente in den beobachteten öffentlichen Schlüsselfeldern. Das belegt keine allgemeine Schlüssel-, Replay- oder Unverknüpfbarkeitsgarantie.
- Aussteller und Verifier sind hier **derselbe Worker-Origin** mit verschiedenen Rollen und Endpunkten. Keine organisatorische Trennung angenommen. Wiederverwendung oder Korrelation zwischen zwei Personen, Diensten oder Verifikationen war kein Testziel.
- Die frühere 18+-Kamerabestätigung und Browserfälle „Unter 18“/„Abbrechen“ sind eigenständige Beobachtungen. Dieser Verkehrsmitschnitt deckt nur den 18+-Pfad ab; keine neue Aussage zum Netzwerkverkehr bei Abbruch, Widerruf oder Ablehnung.

### Bestätigungslauf und offene Betriebsfragen

- Zweiter Lauf gestartet **08:10:03 UTC**, frischer Browserkontext, derselbe Worker-Git-Tag. Er bestätigte den QR-Zielhost, die drei Query-Namen, das Öffnungssignal (`/opened`, 204), die Statusabfrage und die Präsentation (200, `CONFIRMED`). Auch hier war `age_over_18` die einzige Offenlegung. Die zwei erfolgreichen Läufe erzeugten 24 bzw. 23 im Collector erfasste HTTP-Antworten; die Differenz kam aus dem Polling. Das sind keine vollständigen Paket- oder Preflight-Zählungen.
- In der explizit geprüften Ebene des zweiten Laufs bestand der SD-JWT-Payload aus `_sd`, `_sd_alg`, `cnf`, `exp`, `iat`, `iss`, `vct` und dem separaten Alters-Disclosure. Die eingebettete Holder-JWK enthielt `alg`, `crv`, `kty`, `x`, `y`. Die Ausstellung lieferte zusätzlich die Felder `c_nonce` und `c_nonce_expires_in`; keine Werte wurden exportiert. Aussage nur für die zwei synthetischen 18+-Nachweise.
- **Vom Dienst deklariert, nicht betrieblich geprüft:** `/health` meldete im zweiten Lauf `sessionStore: configured`. Der [passende Worker-Quellcode](https://github.com/Late-bloomer420/miTch/blob/3f5fbfad1f1c886ab49496536ab53f74b8e146af/deploy/cloudflare-worker/src/handler.ts) beschreibt den gebundenen Sitzungsspeicher und arbeitet bei ausgewählten Rate Limits mit der von der Plattform gelieferten IP. Das ist kein Beleg, ob oder wie lange die Betreiberplattform IPs, Query-Werte oder weitere Daten aufbewahrt. Kein internes Log für diesen Lauf gelesen.

## Was ein Nutzerbeleg nach diesem Test sagen darf

> Deine Wallet hat in diesem Test einen Nachweis zur Altersgrenze freigegeben. Die einzige fachliche Offenlegung war „18 oder älter“. Der Prüfdienst hat die Altersgrenze bestätigt. Technische Sitzungs- und Nachweisdaten wurden verarbeitet; über ihre Aufbewahrung macht dieser Beleg keine Aussage.

Das ist ein Textvorschlag aus diesem begrenzten QA-Lauf, kein neuer Wallet-Beleg und kein valider Surface Receipt. Der Transparency Layer beobachtet und erklärt; die Wallet belegt ihre eigene Freigabe und der Verifier seine Entscheidung. Browserbeobachtung darf keine der beiden Autoritäten ersetzen.

## Nächster Nachweis vor Aussagen über Speicher oder Zuordenbarkeit

1. **Pages, Wallet-Hosting und Worker getrennt prüfen:** Welche Zugriffspfade schreiben URLs inklusive Query, IP oder Header? Wenn ja: wer hat Zugriff, wohin fließt der Datensatz, wann wird er einschließlich Backups gelöscht?
2. **Worker-Sitzung gegen Logs abgrenzen:** erlaubte Felder und Ablauf-/Löschpfad am konkreten Deployment prüfen; ein abgelaufener Status ersetzt keinen Beleg der tatsächlichen Löschung. Quellcodehinweise sind keine geprüfte Betriebskonfiguration.
3. **Zuerst wiederholbare, redigierte Markdown-Nachweise und vorhandene lokale Receipts** nutzen. Ein zentrales Audit-Dashboard erst bei nachgewiesenem wiederkehrendem Bedarf prüfen. Keine Aufnahme von Roh-Nutzlasten in die Chrome-Erweiterung.

## Nachtrag am 14.12.2026: Cloudflare-Betriebsprüfung (read-only)

Dieser Nachtrag prüft zwei ausgewählte Worker-Ereignisse und ausgewählte Dashboard-Einstellungen. Der ursprüngliche Browserbeleg oben bleibt unverändert in seinem damaligen Beobachtungsumfang.

| Ebene | Geprüft | Grenze |
| --- | --- | --- |
| Worker-Observability, Produktion | Dashboard: Logs, Invocation Logs und deren Speicherung im Dashboard aktiv; Log-Sampling 100 %. Traces und ihre Speicherung im Dashboard aktiv; Trace-Sampling 10 %. Die Worker-Ansicht `Exports` zeigte keine verfügbaren Ziele. Die Sampling-Werte stimmen mit [Wrangler am beobachteten Stand](https://github.com/Late-bloomer420/miTch/blob/3f5fbfad1f1c886ab49496536ab53f74b8e146af/deploy/cloudflare-worker/wrangler.jsonc) überein. | Keine Aussage zu separatem Logpush, accountweiten Exports, Trace-Inhalten, anderen Diensten, Rechtevergabe, regionaler Speicherung oder tatsächlicher individueller Löschfrist. |
| Plattform-Invocation des ersten synthetischen 18+-Laufs | Im Zeitfilter **08:08–08:10 UTC** genau ein `POST …/presentation`-Invocation-Eintrag, separat vom Preflight. In diesem Eintrag zeigten URL und Pfad das Sitzungssegment in nicht erkennbar redigierter Form (Präfix und UUID-Form). Der Header `cf-connecting-ip` enthielt einen nicht redigierten IP-Wert. Der Präsentationsaufruf selbst hatte keinen Query-String. | Kein exakter Kennungswert, Headerwert, anderer Besucher oder Payload übernommen. Kein Beleg, dass jede Route oder jedes Ereignis identisch protokolliert wird. |
| Eng begrenzte Query-Probe | Ein eigener `GET /health` am Worker um **10:48:53 UTC** mit drei harmlosen, nicht personenbezogenen Platzhaltern unter `state`, `nonce` und `request_uri`; HTTP 200. Die Plattform-Invocation im Filter **10:48–10:50 UTC** zeigte alle drei Platzhalter unverändert im URL-Text. | Lesende Probe am Worker, kein Test der Wallet-Hosting-Logs und kein Nachweis zur Behandlung anderer Query-Namen oder Werte. Keine echten Sitzungsdaten in die Probe eingesetzt. |
| Cloudflare Pages (Wallet) | Separates Projekt `askmi-wallet` und Produktionsziel `askmi-wallet.pages.dev` im Dashboard geprüft. In den eingesehenen Projekteinstellungen kein belastbarer Befund zu Request-URL-/IP-Protokollierung oder Löschfrist statischer Wallet-Zugriffe. | [Pages-Functions-Logs](https://developers.cloudflare.com/pages/functions/debugging-and-logging/) sind nicht dasselbe wie Access-/Edge-Protokolle der statischen Wallet. Keine Aussage „Pages speichert nichts“. |
| GitHub Pages | GitHub [erklärt öffentlich](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection), dass Besucher-IP-Adressen für Sicherheitszwecke protokolliert und gespeichert werden. | Anbieterangabe: keine Einzelereignisse, projektbezogene Aufbewahrung oder Zugriffskontrolle auf GitHub geprüft. |
| Sitzung und Wiederherstellung | [Worker-Quellcode](https://github.com/Late-bloomer420/miTch/blob/3f5fbfad1f1c886ab49496536ab53f74b8e146af/deploy/cloudflare-worker/src/session-do.ts#L198-L227) plant SQLite-Löschung per Alarm zehn Minuten nach Sitzungsablauf. Cloudflare beschreibt [SQLite Point-in-Time-Recovery bis zu 30 Tage zurück](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api) separat. | Keine Löschung oder Wiederherstellung am Live-System ausgeführt. Code zum Löschen des Live-Zustands ist kein Nachweis für irreversibles Löschen von Logs oder Wiederherstellungskopien. |

**Schlussfolgerung für den Audit:** Die Kürzung im Anwendungslog begrenzt nicht die separaten [Plattform-Aufrufprotokolle](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#invocation-logs). Diese Prüfung belegt Zuordenbarkeit im beobachteten Worker-Log, nicht, dass fachliche Attribute oder vollständige Nachweise dort gespeichert werden. Keine Protokollierung deaktiviert, keine Exports angelegt, keine Rohwerte oder Screenshots übernommen.

**Entscheidung vor Umsetzung:** Für die öffentliche Demo zuerst festlegen, welche Betriebsereignisse wirklich gebraucht werden. Eine Option zur Prüfung in einer getrennten Testumgebung: Plattform-Invocation-Logs deaktivieren, bewusst begrenzte strukturierte Anwendungslogs beibehalten, Trace-Inhalte und mögliche Log-Exporte separat prüfen. Anschließend denselben synthetischen Nachweis wiederholen und prüfen, ob funktionale Fehler sichtbar bleiben, aber IP, Sitzungskennung und Query-Werte nicht mehr in dem betrachteten Logging-Pfad auftauchen. Scope und Löschgrenzen nicht von einem Dienst auf einen anderen übertragen.

## Nachtrag am 14.12.2026: isolierter Logging-Test

**Ziel:** Lässt sich die Fehlerdiagnose mit redigierten Anwendungslogs erhalten, wenn automatische Aufruflogs und Traces aus sind? Bleiben die Anfrage-Metadaten dann tatsächlich aus den gespeicherten Logs?

**Umgebung:** Separater Cloudflare-Worker `askmi-observability-sandbox`. Kein Verifier, keine Wallet, keine Credentials, keine Produktionsschlüssel, kein Produkt-Sitzungsspeicher. Ein synthetischer Canary emittiert kontrollierte App-Logs aus festen Feldern (`event`, `method`, `path`, `status`, `outcome`, bei Fehler `errorCode`). Es werden keine Anfragewerte in das Anwendungsobjekt kopiert. Alle drei Requests trugen harmlose Platzhalter in `state`, `nonce`, `request_uri`; kein echter Sitzungs- oder Personenbezug. Die Live-Demo und der Live-Worker blieben unverändert.

### Konfiguration am Test-Deployment

- Workers Logs an, Speicherung im Dashboard an, Logs-Sampling 100 %.
- **Include Invocation logs aus**, **Traces aus**. Beides in den Einstellungen nach dem Code-Deploy erneut geprüft.
- Worker-Ansicht `Exports`: keine verfügbaren Ziele angezeigt. Kein Schluss auf andere Cloudflare-Produkte, Account-weite Logpfade oder Löschfristen.
- Keine explizite Plattform-Query-Redaktion aktiviert oder mit diesem Test verifiziert.

### Eingabe, Antwort und beobachtete Logs

Drei kontrollierte HTTP-Aufrufe zwischen **10:56:34 und 10:56:45 UTC**; Cloudflare-Abfrage auf **10:56–10:58 UTC** begrenzt. Das Fenster enthielt zusätzlich einen vorangehenden Erfolgssmoke. Keine Rohwerte, vollständigen URLs, privaten Dashboard-Links oder Screenshots in diesem Bericht.

| Fall | HTTP vom Test-Worker | Ergebnis der Sichtprüfung |
| --- | --- | --- |
| Erfolg | 200, `CONFIRMED` | Positiver Status; im Fenster zwei Erfolgseinträge einschließlich des vorausgehenden Smoke-Checks. |
| Ungültige Testeingabe | 400, `UNVERIFIABLE` / `FIXTURE_INVALID` | Eindeutiges strukturiertes Fehlerereignis mit festem Routenmuster vorhanden. |
| Synthetischer Dienstausfall | 503, `UNVERIFIABLE` / `FIXTURE_DEPENDENCY_UNAVAILABLE` | Eindeutiges strukturiertes Fehlerereignis mit festem Routenmuster vorhanden. |

**Diagnose: bestanden für die zwei synthetischen Fehlerfälle.** Die App-Logs unterscheiden sie auch ohne automatische Invocation Logs und Traces. In den beiden geprüften Fehlerdetails wurde kein Ereignis vom Typ `cf-worker-event` beobachtet.

**Datenminimierung: nicht bestanden.** Neben den bewusst begrenzten App-Feldern enthielt die Cloudflare-Hülle der beiden Fehlerereignisse weiterhin URL-/Query-Metadaten. Die drei fiktiven Query-Werte waren sichtbar. Die tatsächliche Route war trotz des App-Routenmusters sichtbar. Die Plattform ergänzte technische Korrelationsfelder, darunter `requestId`, `traceId` und `rayId` im überprüften Ereignis; ein Feld namens `traceId` ist für sich genommen kein Nachweis gespeicherter Traces. In den zwei gesichteten Fehlerdetails war kein Feld `cf-connecting-ip` sichtbar; das ist keine IP- oder Aufbewahrungsgarantie. Keine Aussage zu allen Logtypen, Pfadkennungen in einem echten Wallet-Flow, Traces bei aktivierter Sammlung oder anderen Cloudflare-Oberflächen.

### Konsequenz

Nicht auf die Live-Demo übertragen. In der Sandbox separat prüfen, ob Cloudflares [`redact_query_string`-Einstellung](https://developers.cloudflare.com/api/workers/methods/edit/) auch gespeicherte Anwendungsereignisse ausreichend abdeckt. Danach die verbliebenen Pfad-/Korrelationsfelder getrennt prüfen: Query-Redaktion entfernt nicht automatisch Pfadsegmente. Falls Anwendungsereignisse weiter rohe Anfragedaten enthalten, sind eine datensparsamere URL-Gestaltung oder ein separater, bewusst begrenzter Log-Ausgabepfad vor einem Live-Einsatz zu bewerten. Der Canary ist kein End-to-End-Test der echten Wallet oder des Verifiers.

## Nachtest: Plattform-Query-Redaktion mit aktiven Fehlerlogs (16:31 UTC)

Gleicher isolierter Canary, keine echten Identitätsdaten und keine Änderung am Live-Worker, an der Wallet oder an Produktionszugängen. In den Sandbox-Einstellungen blieben gespeicherte Workers Logs (100 % Sampling) aktiv; automatische Invocation Logs und Traces waren aus. Der freigegebene befristete API-Zugang war auf genau diesen Test-Worker begrenzt und wurde unmittelbar danach im Dashboard gelöscht.

**Beobachtung statt Konfigurationsnachweis:** Der Testschritt zielte auf Cloudflares `observability.redact_query_string`. Die lokale Oberfläche meldete beim Warten auf die Antwort einen Timeout; ein erfolgreicher API-Read-back ist nicht als Evidenz verfügbar. Der folgende Verhaltensnachweis beruht auf neu erzeugten HTTP-Antworten und gespeicherten Cloudflare-Ereignissen, nicht auf einer behaupteten API-Bestätigung.

| Fall | HTTP / App-Ergebnis | Gespeichertes Ereignis (UTC) | Ergebnis |
| --- | --- | --- | --- |
| Erfolg | 200 / `CONFIRMED` | 16:31:04.610 | Erfolg sichtbar; Detailhülle hier nicht geprüft. |
| Ungültige Eingabe | 400 / `FIXTURE_INVALID` | 16:31:06.965 | Fehlercode und App-Routenmuster vorhanden; die Plattform-URL enthielt keinen Query-String. |
| Synthetischer Ausfall | 503 / `FIXTURE_DEPENDENCY_UNAVAILABLE` | 16:31:09.741 | Fehlercode und App-Routenmuster vorhanden; die Plattform-URL enthielt keinen Query-String. |

Alle drei Aufrufe enthielten getrennte synthetische Werte in `state`, `nonce` und `request_uri`. Anders als im Vormittagslauf waren in keinem der zwei geprüften Fehlerdetails diese Werte oder ein separates `search`-Feld sichtbar. **Die zwei Fehler blieben unterscheidbar.** Der konkrete HTTP-Pfad und technische Korrelationsfelder (`requestId`, `traceId`, `rayId`) blieben sichtbar. Das beweist weder, dass überall keine Query-Werte gespeichert werden, noch dass alle technischen Kennungen entfernt wurden. Historische Einträge, andere Logtypen, Provider-Speicherung, Trace-Erfassung sowie Wallet-Funktion und Login/QR in Produktion waren nicht Teil dieses Nachtests.

**Nächster Schritt vor einer Live-Empfehlung:** Die effektive Einstellung nach einem Sandbox-Deploy per API rücklesen und den selben Vorher/Nachher-Nachweis wiederholen. Danach einen synthetischen Vorgang mit einer Kennung im Pfad prüfen und bewerten, ob sie durch einen festen Pfad und datensparsame Felder ersetzt werden kann, ohne Fehlerdiagnose zu verlieren.

## Kontrolllauf und Abnahmekriterien für den Nach-Deploy-Test (14. Dezember)

**Kontrolllauf vor jedem weiteren Sandbox-Deploy, kein neues Deployment in diesem Schritt.** Ein erster HTTP-Client erhielt für alle drei Fälle 403 ohne Fixture-Nachweis (16:43:55–16:44:10 UTC). Ursache nicht belegt; dieser Lauf ist kein Funktionsnachweis und wurde nicht als bestanden gewertet. Ein zweiter Lauf mit dem bereits im vorigen Test verwendeten HTTP-Client prüfte Antwortcode und JSON getrennt mit jeweils neuen fiktiven Query-Werten. Ein absichtlich falscher HTTP-Status, falscher Fehlercode, falscher Fixture-Marker und fehlender Inhalt wurden vom Prüfer als Fehler erkannt.

| Fall | UTC-Zeitfenster | HTTP- und JSON-Kontrolle |
| --- | --- | --- |
| Erfolg | 16:44:46.796–16:44:52.945 | 200, `CONFIRMED`, Fixture-Marker korrekt |
| Ungültig | 16:44:52.945–16:44:56.989 | 400, `UNVERIFIABLE` / `FIXTURE_INVALID` |
| Dienstausfall | 16:44:56.989–16:44:59.782 | 503, `UNVERIFIABLE` / `FIXTURE_DEPENDENCY_UNAVAILABLE` |

**Vorab festgelegte Abnahme.** Für denselben isolierten Sandbox-Worker und die dokumentierte Deploy-Version sind drei unabhängige Spuren nötig:

1. **Einstellung:** Vor und nach einem Sandbox-Deploy getrennt per autorisiertem read-only GET auslesen: exakter Worker, Redaction an, Logs gespeichert, Invocation Logs und Traces aus. `false` ist ein Gegenbefund; fehlendes Feld, nicht identifizierter Worker oder Timeout bedeutet „nicht verifiziert“. Kein Rückschluss aus fehlenden Logwerten auf die Einstellung.
2. **Funktion:** 200, 400 und 503 mit den jeweils erwarteten JSON-Werten einzeln belegen. Für den Nach-Deploy-Lauf neue, klar fiktive Marker für jede Query-Kategorie **und separat im Pfad** verwenden. Der Canary soll nur feste Fehlercodes und ein normalisiertes Routenmuster loggen; keine echten Personen-, Sitzungs- oder Zugangsdaten.
3. **Protokolle:** Im eingeschränkten UTC-Fenster jeden erwarteten Eintrag einzeln dem Lauf zuordnen und das normalisierte App-Feld von der Plattform-URL, `search`, dem konkreten Pfad und Korrelationsfeldern trennen. Den erwarteten Fehlercode als Positivkontrolle der Log-Sichtbarkeit prüfen; den lokalen Marker-Detektor mit einem absichtlich vorhandenen Marker gegenprüfen. Ein fehlender oder nicht eindeutig zuordenbarer Eintrag ist kein Nachweis für Redaktion. Die Sichtbarkeit des Pfadmarkers ist ein separater Befund, den erfolgreiche Query-Redaktion nicht ausräumt.

Für diesen Kontrolllauf sind weder ein erneuter API-Read-back noch Pfadmarker oder neue gespeicherte Logdetails abgenommen. Keine Änderung an Live-Worker, Wallet, Logging in Produktion oder Release-Gates.

## Nach-Deploy-Abnahme in der Sandbox (14. Dezember, 16:49 UTC)

**Aufbau:** Nur der eigenständige Test-Worker wurde neu ausgerollt (Cloudflare-Version `61c2dfb0` → `180af55a`, synthetische Antwortrevision `sandbox-path-v2`). Die Änderung erlaubt je Fall zusätzlich einen streng begrenzten fiktiven Pfadmarker und kennzeichnet die Fixture-Antwort mit ihrer Revision. App-Logs behalten das feste Routenmuster `/audit/:case` und kopieren keine Anfragewerte. Keine Änderungen an Live-Worker, Wallet, Produktions-Logs oder Release-Gates.

### 1. Wirksame Einstellung: eigener API-Nachweis

Um **16:47:40 UTC vor** und **16:49:14 UTC nach** dem Deploy bestätigte ein GET per Worker-Name und unveränderlicher Worker-ID jeweils denselben Sandbox-Worker und dieselben Einstellungen: `redact_query_string=true`, Logs an, Speicherung an, Invocation Logs aus, Traces aus. Der befristete Metadaten-Lesezugang war auf diesen Worker begrenzt und wurde nach dem zweiten Lesen im Cloudflare-Dashboard entfernt. Keine Schreibaktion mit dem Token.

### 2. Funktion und gespeicherter Eintrag: getrennte Nachweise je Fall

Jede HTTP-Anfrage hatte einen eigenen fiktiven Pfadmarker und eigene Werte in `state`, `nonce` und `request_uri`. HTTP-Status, JSON-Felder und Fixture-Revision wurden am Netzaufruf geprüft, die Logs unabhängig im gespeicherten UTC-Fenster **16:49–16:51**. Jeder Eintrag wurde über Zeitpunkt, passende Version, erwartetes App-Ereignis und den einzigartigen Pfadmarker zugeordnet. Die Ergebnisprüfung erkannte absichtlich falsche Statuscodes oder Inhalte; die Markersuche erkannte einen absichtlich vorhandenen Query-Marker in einem lokalen Kontrollwert. Das sind Prüferkontrollen, keine Plattformtests mit ausgeschalteter Redaktion.

| Fall | HTTP / Antwort | Gespeichert (UTC) | App-Log | Query-Marker / URL-Query / `search` | Fiktiver Pfadmarker |
| --- | --- | --- | --- | --- | --- |
| Erfolg | 200 / `CONFIRMED` | 16:49:35.339 | Ereignis und normierte Route vorhanden | nicht sichtbar | sichtbar |
| Ungültig | 400 / `UNVERIFIABLE` / `FIXTURE_INVALID` | 16:49:38.536 | Fehlercode und normierte Route vorhanden | nicht sichtbar | sichtbar |
| Dienstausfall | 503 / `UNVERIFIABLE` / `FIXTURE_DEPENDENCY_UNAVAILABLE` | 16:49:40.644 | Fehlercode und normierte Route vorhanden | nicht sichtbar | sichtbar |

**Bewertung:** Einstellung bestätigt; alle drei Funktionsfälle und die gespeicherte Fehlerdiagnose bestanden für diese Version. Query-Werte waren in 0/3 geprüften Plattform-Ereignissen sichtbar; der fiktive Pfadmarker war in 3/3 konkreten Plattform-URLs sichtbar. Technische Plattform-Kennungen (`requestId`, `traceId`, `rayId`) blieben ebenfalls vorhanden. Das normalisierte App-Feld redigiert die Cloudflare-Hülle nicht. Dies ist ein reproduzierbarer Nachweis für genau diese drei Ereignisse, keine Zusage über andere Logpfade, alte Daten, exportierte Logs, die Aufbewahrung oder den produktiven Wallet-Ablauf.

**Entscheidung:** Die Query-Redaktion ist für den geprüften Sandbox-Umfang bestätigt, aber allein keine Live-Freigabe. Nächster separater Schritt: eine Route ohne Sitzungskennung im URL-Pfad entwerfen und in der Sandbox bei unverändert aussagekräftigen Fehlerlogs nachweisen; dann prüfen, ob der gewählte Ersatztransport und weitere Plattformfelder die Daten wieder offenlegen. Keine Rohmarker, Zugangsdaten, vollständigen URLs oder internen Referenzen veröffentlicht.

## Transportvergleich: fester Pfad und synthetischer JSON-Body (14. Dezember, 16:55–16:56 UTC)

**Aufbau.** Nur der eigenständige Cloudflare-Test-Worker bekam Version `09850898`. Die neue Route `POST /audit/session` verarbeitet einen begrenzten (512 Byte), synthetischen JSON-Body. Die Kennung wird nicht in App-Logs, Fehlermeldungen oder Antworten übernommen. Sie ist nur ein Fixture-Wert, kein echter Sitzungsschlüssel und keine Zustands- oder Autorisierungsprüfung. Die bisherige dynamische GET-Route lief als Positivkontrolle auf **derselben Worker-Version** weiter. Im Dashboard waren Logs mit 100 % Sampling und Speicherung an, Invocation Logs und Traces aus. Dieser Test prüfte die beobachtete URL-Hülle; er führte keinen neuen API-Read-back der Query-Einstellung durch. Kein neuer Token, keine Produktionsänderung.

**Methode.** HTTP-Status, JSON-Ergebnis und Fixture-Revision wurden per HTTPS getrennt geprüft. Anschließend wurden die sieben vollständigen, nicht als abgeschnitten markierten Ereignisse jeweils über Zeit, Worker-Version, Status und App-Ereignis zugeordnet. Die vollständigen strukturierten Log-Objekte wurden nur flüchtig auf die exakt gesendeten Marker geprüft; veröffentlicht werden nur die Befunde.

| Fall | HTTP / festes Ergebnis | Gespeichertes Ereignis (UTC) | Gesendeter Body-Marker | Pfad im Plattform-Log |
| --- | --- | --- | --- | --- |
| Erfolg | 200 / `CONFIRMED` | 16:55:37.746 | nicht sichtbar | `/audit/session` |
| Ungültige Fachprüfung | 400 / `FIXTURE_INVALID` | 16:55:44.619 | nicht sichtbar | `/audit/session` |
| Synthetischer Ausfall | 503 / `FIXTURE_DEPENDENCY_UNAVAILABLE` | 16:55:48.746 | nicht sichtbar | `/audit/session` |
| Kennung fehlt | 400 / `FIXTURE_INVALID_ENVELOPE` | 16:55:51.087 | nicht gesendet, also kein Negativbefund zur Sichtbarkeit | `/audit/session` |
| Defektes JSON | 400 / `FIXTURE_INVALID_ENVELOPE` | 16:55:56.052 | nicht sichtbar | `/audit/session` |
| Zu großer Body | 400 / `FIXTURE_INVALID_ENVELOPE` | 16:55:59.205 | nicht sichtbar | `/audit/session` |
| Dynamischer Pfad als Kontrolle | 200 / `CONFIRMED` | 16:56:04.434 | nicht verwendet | eindeutiger fiktiver Pfadmarker sichtbar |

**Befund.** In den fünf festen Anfragen mit Body-Marker war keiner im zugeordneten Cloudflare-Ereignis sichtbar. Der Pfadmarker der dynamischen Kontrollanfrage war sichtbar. Die beiden separat eingespeisten Query-Marker (Erfolg der festen Route und Pfadkontrolle) sowie URL-Queries waren nicht sichtbar. Beide fachlichen Fehler und der gemeinsame technische Eingabefehler blieben unterscheidbar. Cloudflare zeigte weiterhin Methode, URL/Pfad und technische Korrelationsfelder, darunter `requestId`, `traceId` und `rayId`. Der Test sagt nichts über andere Cloudflare-Produkte, Log-Exporte, Proxy-/APM-Body-Erfassung, Aufbewahrung oder reale Sitzungen aus.

**Nächster Schritt vor Live:** Die feste Route als kleinen, rückwärtskompatiblen Entwurf im miTch-Repo vorbereiten. Dabei die echte Session-Autorisierung, Ablauf und einmalige Nutzung unverändert nachweisen und den ganzen Wallet-/Verifier-Pfad mit synthetischen Daten in Staging testen. Body-Logging und Exporte dort separat auditieren. Für den Umstieg die alte Route ausdrücklich begrenzen; solange sie produktiv aufgerufen wird, kann sie die Kennung weiterhin im Pfad hinterlassen. Keine Produktionsfreigabe aus diesem Canary ableiten.
