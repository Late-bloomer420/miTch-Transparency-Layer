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
