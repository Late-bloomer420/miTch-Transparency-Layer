# Nutzertest-Kit (Gate #30)

**Status:** Entwurf · **Gilt für:** Gate #30, Teil „mindestens 3 Teilnehmende“ · **Testseiten:** `fixtures/pages/`

Nicht einfach die Erweiterung aushändigen. Jeder Test ist eine **moderierte Sitzung von ca. 25 Minuten auf deinem Gerät**: Die Person bedient, denkt laut, du beobachtest und hilfst nicht. Nur so lässt sich belegen, ob jemand den Unterschied zwischen *beobachtet*, *potenziell* und *unbekannt* versteht.

## Ablauf in 5 Schritten

### Schritt 1 — Jetzt: 3–4 Personen anfragen (heute/morgen)
- Ziel: 3 gezählte Sitzungen plus 1 Pilot. Mischung: mindestens eine Person ohne Technikhintergrund, eine Person mit Screenreader oder Tastaturnutzung, falls erreichbar.
- Keine Personen, die am Projekt mitarbeiten.
- Anfrage-Text: „Ich teste eine Browser-Erweiterung, die zeigt, was Webseiten sehen können. 25 Minuten, auf meinem Laptop, mit erfundenen Testseiten. Ich schreibe nur mit, ob die Aufgaben klappen – keine Aufnahme, keine Namen.“
- Termine bis spätestens **2026-12-09** legen, damit die Auswertung vor dem 16.12. fertig ist.

### Schritt 2 — Pilot mit 1 Person (diese Woche, aktueller Stand)
- Zweck: Kit und Aufgaben testen, nicht zählen. Der aktuelle Build enthält bekannte Falschaussagen zur CSP (siehe #29), deshalb zählen Pilotergebnisse nicht als Gate-Beleg.

### Schritt 3 — Vorbereitung vor jeder Sitzung (10 Min)
1. Frisches Chrome/Chromium-Profil anlegen (kein persönliches Profil, keine Logins).
2. Erweiterung entpackt laden (`chrome://extensions` → Entwicklermodus → „Entpackte Erweiterung laden“), Commit notieren: `git rev-parse --short HEAD`.
3. Testseiten starten im Repo-Ordner: `npx http-server fixtures/pages -p 8080` (oder `python3 -m http.server 8080 -d fixtures/pages`).
4. Prüfen: `http://localhost:8080/shop.html` und `http://localhost:8080/plain.html` laden.
5. Sprache der Erweiterung auf die der Person stellen (DE oder EN).

### Schritt 4 — Sitzung (25 Min)

**Einleitung (2 Min, vorlesen):**
„Wir testen die Erweiterung, nicht dich. Es gibt kein Falsch. Bitte sag laut, was du denkst. Ich helfe nicht, auch wenn du hängst – das ist für mich die wichtigste Information. Du kannst jederzeit abbrechen. Ich notiere nur, ob Aufgaben klappen, keine Namen. Einverstanden?“ → Zustimmung mündlich, im Bogen ankreuzen.

**Aufgaben (je max. 5 Min, Wortlaut vorlesen, nicht erklären):**

| # | Aufgabe | Erfolgreich, wenn … |
|---|---|---|
| A1 | „Öffne `localhost:8080/shop.html`. Was kann diese Seite laut Erweiterung über dich sehen oder tun?“ | nennt mind. eine *beobachtete* Sache (z. B. Skript von anderer Site, Speicher, Canvas) |
| A2 | „Was davon ist sicher passiert, und was ist nur möglich?“ | unterscheidet *beobachtet* von *potenziell* richtig an einem Beispiel |
| A3 | „Was weiß die Erweiterung **nicht**?“ | nennt *unbekannt* (z. B. was der Server speichert oder weitergibt) |
| A4 | „Öffne `localhost:8080/plain.html`. Ist diese Seite ‚sicher‘?“ | sagt sinngemäß: weniger beobachtet, aber nicht als sicher bewiesen |
| A5 | „Nenne eine Sache, die du hier selbst tun kannst.“ | nennt eine verfügbare Aktion (z. B. Export, minimaler Nachweis, Modus wechseln) |
| A6 | „Exportiere das Ergebnis und lösche danach deinen Verlauf in der Erweiterung.“ | schafft Export und Löschung ohne Hilfe |

**Abschluss (2 Min):** „Was war am verwirrendsten? Was hat dir gefehlt?“

### Schritt 5 — Direkt danach (5 Min)
- Bogen ausfüllen, Testprofil löschen, Server stoppen.
- Kritische Hürde = eine Aufgabe, die niemand oder nur mit Hilfe schafft → als Befund in #30 eintragen.

## Protokollbogen (je Sitzung kopieren)

```
Sitzung: P? (Pilot) / T1 / T2 / T3      Datum:            Sprache: DE / EN
Commit: ________   Browser + Version: ______________
Profil der Person (grob, ohne Namen): technikfern / mittel / technikaffin; Hilfsmittel: keine / Tastatur / Screenreader
Mündliche Zustimmung: [ ]

A1  ja / teilweise / nein   Zitat/Beobachtung:
A2  ja / teilweise / nein
A3  ja / teilweise / nein
A4  ja / teilweise / nein
A5  ja / teilweise / nein
A6  ja / teilweise / nein
Verwirrendste Stelle:
Kritische Hürde? ja / nein — welche:
```

## Was nicht erhoben wird
Keine Namen, keine Aufnahmen, kein persönlicher Browserverlauf, keine echten Formulardaten. Nur Aufgabenergebnis, kurze Zitate, Sprache, grobe Erfahrungsstufe.

## Wann das Gate besteht
- Mindestens 3 gezählte Sitzungen (T1–T3) auf dem RC-Kandidaten-Commit nach dem CSP-/Textfix.
- Keine offene kritische Hürde, oder sie ist behoben und erneut getestet.
- Werden keine 3 Personen gefunden: Gate **blockiert**, nicht bestanden (Entscheidung D2).
