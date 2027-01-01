# Konzept: Metronom im Bandplaner

Stand 22.12.2026 – Stufe 1 und Stufe 2 sind umgesetzt, auf einem echten Android-Gerät und mit Fußpedal erfolgreich getestet. Der Test auf dem iPhone (Abschnitt 8) steht noch aus. Ausgearbeitet sind Stufe 1 (Metronom am Song) und Stufe 2 (Bühnenseite). Stufe 3 (offline) und Stufe 4 (native App) sind nur so weit beschrieben, wie sie heutige Entscheidungen beeinflussen.

## 1. Ziel

- Jeder Song trägt seine Metronom-Einstellungen, einmal gepflegt und für die ganze Band gültig.
- Das Metronom startet direkt am Song, auch ohne Audiodatei.
- Aus einer Setlist öffnet sich eine Bühnenseite mit großer Anzeige, auf der man von Song zu Song schaltet.

**Nicht Teil der Stufen 1 und 2:** gemeinsamer Klick auf mehreren Geräten, Tempowechsel innerhalb eines Songs, abweichendes Tempo je Setlist, MIDI, Offline-Neustart.

## 2. Was schon da ist

| Vorhanden | Nutzung |
|---|---|
| `Song.bpm`, `Song.timeSignature` | Grundlage des Klicks, bleiben die einzige Quelle für Tempo und Taktart |
| `Song.countInBeats` | Einzähler, wird unverändert mitgenutzt |
| Klick-Spur im Übungsmodus (`practice-player.tsx`) | Klang und vorausplanender Takt über Web Audio; bisher fest mit einer Audiodatei verbunden |
| Rechte-Matrix, Modul-Schalter, Band-Backup | werden erweitert, nicht umgebaut |

`Song.clickOffsetMs` bleibt dem Übungsmodus vorbehalten: Der Wert gleicht den Klick mit einer Aufnahme ab und ist ohne Aufnahme bedeutungslos.

## 3. Datenmodell

Drei neue, optionale Felder an `Song`:

| Feld | Typ | Bedeutung | Leer bedeutet |
|---|---|---|---|
| `clickPattern` | `String?` | Eine Ziffer je Zählzeit: `2` betont, `1` normal, `0` stumm. Beispiel 4/4 mit Klick auf 2 und 4: `0101` | erste Zählzeit betont, Rest normal |
| `clickSubdivision` | `Int?` | Klicks je Zählzeit: 1, 2, 3 oder 4 | 1 |
| `clickBeatUnit` | `String?` | Worauf sich die BPM beziehen: leer oder `DOTTED` (punktierte Viertel) | auf den Nenner der Taktart, wie heute im Übungsmodus |

Neues Feld an `Band`: `metronomeEnabled Boolean @default(false)`.

**Warum `clickBeatUnit`:** Bei 6/8 ist „120 BPM“ mehrdeutig. Heute zählt der Übungsmodus sechs Schläge im angegebenen Tempo. Viele Bands meinen zwei punktierte Viertel. Die Auswahl erscheint nur bei 6/8, 9/8 und 12/8. Mit `DOTTED` hat 6/8 zwei Zählzeiten mit je drei Achteln.

**Regeln:**
- Alle Felder leer ergibt genau das heutige Verhalten. Bestehende Songs müssen nicht angefasst werden.
- Die Taktart ist ein Freitextfeld. Nicht lesbare Werte gelten wie bisher als vier Zählzeiten.
- Passt die Länge des Musters nach einer Taktänderung nicht mehr, gilt das Standardmuster. Ein Hinweis erscheint beim Bearbeiten.
- Tempo auf der Metronomseite: 20 bis 400 BPM. Werte außerhalb werden nicht abgespielt, sondern als ungültig angezeigt.

**Nur auf dem Gerät gespeichert** (`localStorage`): Klang, Lautstärken, Einzähler an/aus, Blitzanzeige und Anzeigeversatz. Diese Werte hängen von Handy, Kopfhörer und Person ab.

## 4. Rechte und Modul

- **Eigener Schalter „Metronom“** in den Band-Einstellungen, Standard aus wie bei anderen neuen Modulen. Er ist unabhängig vom Medienplayer. Die Klick-Spur im Übungsmodus bleibt auch bei ausgeschaltetem Metronom.
- **Benutzen:** alle Mitglieder und Gäste mit Zugriff auf die Band.
- **Am Song speichern:** wie bei BPM heute, also „Songs: Bearbeiten“ in der Rechte-Matrix. Die Matrix bekommt keine neue Zeile.
- **Ohne dieses Recht** lässt sich alles vorübergehend verstellen, es fehlt nur „Für die Band speichern“.

## 5. Stufe 1: Metronom am Song

Neue Karte „Metronom“ auf der Songseite:

- Start/Stopp, Tempo mit −/+ und Tap-Tempo, halbes und doppeltes Tempo.
- Eine Reihe Punkte zeigt die Zählzeiten. Antippen wechselt zwischen betont, normal und stumm.
- Unterteilung, bei 6/8, 9/8 und 12/8 zusätzlich die Zählweise.
- Einzähler an/aus. Die Schlagzahl kommt aus `countInBeats`, sonst aus den Zählzeiten eines Takts.
- Klang und Lautstärke, getrennt für betonte, normale und unterteilte Klicks.
- Änderungen gelten zuerst nur lokal. „Für die Band speichern“ und „Zurücksetzen“ erscheinen, sobald etwas abweicht.
- Ohne hinterlegtes Tempo zeigt die Karte „Kein Tempo hinterlegt“ und bietet Tap-Tempo an. Sie rät keinen Wert.

Im Songformular kommen die neuen Felder nicht dazu, damit es nicht länger wird. BPM, Taktart und Einzähler bleiben dort.

Startet das Metronom, hält ein laufender Audio-Player an und umgekehrt.

## 6. Stufe 2: Bühnenseite

**Adressen:** `/stage/setlists/[setlistId]` und `/stage/songs/[songId]`. Die Setlist-Seite übernimmt den gewählten Termin (`?eventId=`), ohne Angabe gilt wie auf der Setlist-Seite der nächste anstehende. Die Seiten liegen wie der Druck außerhalb des normalen Layouts, also ohne Kopfzeile und Navigation. Zugriff nur für angemeldete Mitglieder der Band.

```text
┌──────────────────────────────────────────┐
│ ✕   3 / 14   Sommerfest – Set 1      ⚙  │
│                                          │
│              SONGTITEL                   │
│          Em · 4/4 · 128 BPM              │
│                                          │
│                  2                       │
│             ●  ◉  ○  ○                   │
│                                          │
│  Danach: Nächster Song · 96 BPM          │
│   [ ◀ ]      [ START / STOPP ]     [ ▶ ] │
└──────────────────────────────────────────┘
```

**Anzeige**
- Die Zählzeit ist das größte Element. Dunkle Darstellung ist Standard, hell ist umschaltbar.
- Betonte Schläge unterscheiden sich durch Farbe und Form, nicht nur durch Farbe.
- Der Blitz über die ganze Fläche ist standardmäßig aus, weil schnelles Blinken bei lichtempfindlichen Personen Anfälle auslösen kann.
- Die persönliche Notiz zum Eintrag wird klein eingeblendet, passend zum gewählten Termin.

**Durchschalten**
- Songs und manuelle Einträge sind Stationen. Kommentare und Abschnittstrenner werden übersprungen, die Nummern entsprechen der Setlist.
- Bei Pausen und Songs ohne Tempo bleibt das Metronom stumm, die Seite zeigt nur den Titel.
- **Ein Wechsel hält den Klick immer an.** Der nächste Song startet erst auf Start.
- „Übergang ohne Pause“ wird als Hinweis angezeigt, startet aber ebenfalls nichts automatisch.
- Ein Tipp auf „3 / 14“ öffnet die Liste zum direkten Springen.

**Tastatur und Fußpedal**

| Taste | Funktion |
|---|---|
| Bild ab, Pfeil rechts | nächster Eintrag |
| Bild auf, Pfeil links | vorheriger Eintrag |
| Leertaste, Enter | Start/Stopp |
| Pfeil hoch/runter | Tempo +1/−1, nur vorübergehend |
| R | auf Zählzeit 1 zurücksetzen |

Für Pedale mit nur zwei Tasten gibt es in den Einstellungen die Belegung „vor“ und „Start/Stopp“. Unterstützt werden Pedale, die sich als Tastatur anmelden.

**Daten**
- Beim Öffnen wird die ganze Setlist geladen. Danach braucht die Seite keine Verbindung mehr, solange sie offen bleibt.
- Änderungen anderer erscheinen erst nach „Neu laden“. So springt während des Auftritts nichts um.
- Gezeigt wird immer die aktuelle Liste, auch bei vergangenen Terminen. Der eingefrorene „wie gespielt“-Stand enthält weder Song-Verweis noch Taktart.

## 7. Technik

- **Klick-Logik als eigenes Modul** ohne Oberfläche, genutzt von Songkarte und Bühnenseite. Die Klicks werden auf der Audio-Uhr vorausgeplant, die Anzeige liest dieselbe Uhr.
- **Muster und Zählweise** werden an einer gemeinsamen Stelle ausgewertet, die auch der Übungsmodus nutzt. Die Unterteilung übernimmt er nicht.
- **Das Tempo im Übungsmodus** kommt weiterhin zuerst aus der Aufnahme und erst danach aus `Song.bpm`, damit der Klick zur Aufnahme passt. Er kann dort also vom Metronom abweichen. Songkarte und Bühnenseite nutzen immer `Song.bpm`.
- **Tempoänderung im Lauf** gilt ab der nächsten Zählzeit, ohne Aussetzer.
- **Band-Backup:** Export und Import bekommen die neuen Songfelder und den Modul-Schalter. Fehlen sie in einem älteren Backup, gelten sie als leer beziehungsweise aus. Die Formatversion bleibt 1, weil der Import sonst alle älteren Backups ablehnen würde.
- **Texte** in allen fünf Sprachen, dazu Handbuch, README und Changelog.

**Grenzen im Browser**

| Punkt | Umgang |
|---|---|
| Ton startet nur nach einem Tippen | Start ist immer eine bewusste Aktion |
| Display wach halten geht nur über HTTPS | Ohne HTTPS erscheint ein Hinweis, die Bildschirmsperre selbst zu verlängern. Das betrifft Adressen wie `http://diskstation.local:3000` |
| Gesperrtes Gerät oder App im Hintergrund | Klick wird nicht zugesichert. Bei der Rückkehr wird sauber neu angesetzt statt nachgeholt |
| Vollbild fehlt auf manchen iPhones | Die Seite füllt auch ohne Vollbild den ganzen sichtbaren Bereich |
| Stummschalter am iPhone | Kann den Klick stumm schalten, auf echtem Gerät zu prüfen |
| Bluetooth-Kopfhörer verzögern den Ton | Anzeigeversatz pro Gerät einstellbar. Empfohlen ist ein Kabel |

## 8. Wann ist es fertig?

**Stufe 1**
- Songs ohne neue Einstellungen klicken im Übungsmodus genau wie vorher.
- 4/4, 3/4, 7/8 und 6/8 in beiden Zählweisen stimmen in Betonung und Tempo.
- Über 10 Minuten bei 120 BPM weicht der Klick auf der Audio-Uhr nicht vom Soll ab, auch während die Seite nebenbei belastet wird.
- Wer nur „Ansehen“ hat, kann weder über die Oberfläche noch direkt am Server speichern.
- Ein altes Backup lässt sich weiterhin einspielen, ein neues enthält die Einstellungen.

**Stufe 2**
- Eine Setlist mit Songs, Pause, Kommentar, Trenner und Song ohne Tempo lässt sich komplett durchschalten.
- Nach dem Laden funktioniert alles auch bei getrenntem Netz.
- Hoch- und Querformat sind auf dem Handy ohne Scrollen bedienbar.
- Getestet auf echtem Android-Gerät, iPhone und mit einem Fußpedal. Das lässt sich am PC nicht ersetzen. Stand: Android-Gerät und Fußpedal erledigt, iPhone offen.

## 9. Spätere Stufen

- **Stufe 3, offline:** installierbare Web-App. Setlists werden vor dem Auftritt aufs Gerät geladen. Zunächst nur lesend, damit keine Konflikte beim Abgleich entstehen. Dafür sind HTTPS und eine Lösung für abgelaufene Gastzugänge nötig. Ausführlich in der Funktionsspezifikation, Abschnitt 3.12, „Offline-Modus für den Gig“.
- **Stufe 4, native App:** nur, wenn der Klick bei gesperrtem Display gebraucht wird. Damit das möglich bleibt, liefert der Server die Bühnendaten schon in Stufe 2 als ein in sich geschlossenes Datenpaket mit Versionsnummer.

## 10. Offene Entscheidungen

Umgesetzt ist jeweils der Vorschlag.

| Nr. | Frage | Vorschlag |
|---|---|---|
| 1 | Bluetooth-Fußschalter sind in Abschnitt 5 der Funktionsspezifikation bewusst ausgeschlossen. Aufheben? | Ja, aber nur für Pedale, die sich als Tastatur anmelden. MIDI, DMX und externe Click-Hardware bleiben ausgeschlossen |
| 2 | Modul standardmäßig an oder aus? | Aus, wie bei den anderen neuen Modulen |
| 3 | Soll ein Songwechsel den Klick anhalten? | Ja, immer. Ein ungewollter Klick auf der Bühne ist schlimmer als ein zusätzlicher Tritt |
| 4 | Abweichendes Tempo je Setlist, etwa für eine Akustikversion? | Zunächst nein. Lässt sich später am Setlist-Eintrag ergänzen |

**Reihenfolge:** erst Stufe 1 bauen und in einer Probe testen, dann Stufe 2. Mit der Umsetzung wird die Funktionsspezifikation angepasst (Abschnitte 2.1, 3.3, 3.4, 3.12 und 5).
