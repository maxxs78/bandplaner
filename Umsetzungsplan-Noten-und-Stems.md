# Umsetzungsplan: Notenanzeige (Guitar Pro) und Mehrspur (Stems)

Stand: 30. Dezember 2026, Basis Version 1.7.1. Umgesetzt sind alle sieben Stufen. Fachliche Grundlage ist Abschnitt 3.12 der [Funktionsspezifikation](Funktionsspezifikation-Bandplaner.md), technische Vorlage sind die Testseiten `guitarpro-test`, `stage-test` und `stem-test`.

## 1. Entscheidungen (30. Dezember 2026)

| Thema | Entscheidung |
|---|---|
| Notenbibliothek | alphaTab, derzeit Version 1.10.0; vor jedem Umstieg auf eine neuere Version wird deren Lizenz geprüft (5.1) |
| Demucs-Modelle | Werden nicht mitgeliefert. Jede Person lädt sie bei der ersten Verwendung nach einem Lizenzhinweis selbst herunter. Aufbewahrt werden sie im Browser, nicht auf dem Server (5.2). |
| Zuordnung der Spuren | Sie hängen an der Original-Audiodatei. Je Song gibt es höchstens eine Datei mit Spuren. Wird die Datei oder der Song gelöscht, verschwinden nach einem Hinweis auch die Spuren (2.2). |
| Ablage | Getrennt wird im Browser, das Ergebnis liegt auf dem Server. |
| Herunterladen und Mixe | Sowohl auf der Trennseite als auch später aus den gespeicherten Spuren (2.2). |
| Startrechte für Mitglieder | Anhören ja, Trennen und Herunterladen nein. Vorschlag ohne Widerspruch übernommen, vor Stufe 3 noch änderbar. |
| Vergabe der Rechte | Je Rolle (Mitglieder, Gäste), wie bei den übrigen Rechten. Ebenfalls Vorschlag ohne Widerspruch. |

## 2. Wo die Funktionen aufrufbar sind und was sie tun

### 2.1 Übungsmodus mit Noten

| Ort | Was dort erscheint | Wirkung |
|---|---|---|
| **Verwaltung (der Band) → Funktionsschalter** | kein eigener Schalter, gehört zum „Medienplayer“ | Medienplayer aus: alle Schaltflächen und der Übungsmodus entfallen. Dateien bleiben erhalten und herunterladbar. |
| **Song → Karte „Dateien“** | Schaltfläche „Noten öffnen“ an jeder Notendatei | Öffnet die Notenseite. Ein Klick auf den Dateinamen lädt wie bisher die Datei. |
| **Setliste → Song aufklappen → Dokumente** | „Noten öffnen“ neben dem Dateinamen | Wie oben. „Zurück“ führt wieder zur Setliste. |
| **Dateien** (zentrale Dateiverwaltung) | „Noten öffnen“ bei Songdateien | Wie oben. |
| **Song → Karte „Dateien“ → Hochladen** | zusätzlich MusicXML und Capella | Der Server prüft bei `.xml` und `.mxl`, ob Noten enthalten sind. |

**Der Übungsmodus** (`/bands/…/songs/…/practice/…`) ist eine eigene Seite für Audiodateien und Noten, mit gleicher Bedienung und Dateiauswahl in der Kopfzeile. Bei Noten bietet er:

- Spurauswahl, Tabs, Noten oder beides, Größe, Seiten- oder fortlaufende Ansicht
- Wiedergabe mit Markierung, Tempo, Metronom, Einzähler und Schleife über markierte Takte
- Lautstärke, Stumm und Solo je Spur
- Tonquelle „Original“, „Beides“ oder „MIDI“, wenn in der Datei eine Originalaufnahme steckt; deren Wellenform lässt sich einblenden
- Gespeicherte Abschnitte (in Takten) und Tempo-Treppe
- Klangpaket „Einfach“ (1 MB), „Standard“ (4 MB) oder „Hohe Qualität“ (75 MB, nur wenn vom Server-Admin geladen, siehe 5.3)

Sehen darf die Noten, wer auch die Datei sehen darf. Private Dateien bleiben privat. Ein eigenes Recht gibt es dafür nicht.

### 2.2 Mehrspur (Stems)

| Ort | Was dort erscheint | Wer sieht es | Wirkung |
|---|---|---|---|
| **Verwaltung (der Band) → Funktionsschalter → Medienplayer** | Unterschalter „Mehrspur“, Standard aus | Admins | Aus: Icon, Umschalter, Trennen und Herunterladen entfallen. Gespeicherte Spuren bleiben erhalten. |
| **Verwaltung (der Band) → Rechte für Mitglieder und Gäste** | Zeilen „Spuren trennen“ und „Spuren herunterladen“ | Admins | Siehe Abschnitt 3. |
| **Song-Seite** neben dem Titel und **Songbibliothek** in der Liste | Mehrspur-Icon mit der Anzahl der Spuren | alle Bandmitglieder und Gäste | Zeigt, dass Mehrspur verfügbar ist. Auf der Song-Seite öffnet ein Klick den Übungsmodus. |
| **Song → Karte „Dateien“** | dasselbe Icon an der Audiodatei mit den Spuren | wie oben | Zeigt, zu welcher Datei die Spuren gehören. |
| ebenda, an jeder Audiodatei | „In Spuren trennen“ | Recht „Spuren trennen“ | Öffnet die Trennseite. Hat der Song schon Spuren, auch an einer anderen Datei, nennt die App diese Datei und ersetzt die Spuren erst beim Speichern und nach Bestätigung. |
| ebenda, Menü „⋯“ | „Spuren hochladen“, „Spuren löschen“ | Recht „Spuren trennen“ | Nimmt anderswo getrennte Spuren auf bzw. entfernt nur die Spuren, nie die Originaldatei. |
| **Übungsmodus** am Song | Umschalter „Einspur / Mehrspur“ | alle mit Zugriff auf die Datei | Regler, Stumm und Solo je Spur. Tempo, Tonart, Schleife, Klick und Einzähler wirken auf alle Spuren. **Hat der Song Spuren, startet der Übungsmodus immer mehrspurig.** Umschalten auf Einspur gilt nur, bis der Übungsmodus geschlossen wird. |
| ebenda | „Herunterladen“ | Recht „Spuren herunterladen“ | Gespeicherte Spuren oder den gerade eingestellten Mix (z. B. ohne Gitarre) als WAV oder MP3, mit denselben Möglichkeiten wie auf der Testseite. |
| **Verwaltung (der Band) → Besetzungsrollen** | Spur je Rolle | Admins | Die eigene Spur wird beim Öffnen abgesenkt. |
| **Mein Profil** | „Meine Spur im Mehrspur-Modus“: normal, leiser, stumm | jede Person | Gilt auf allen Geräten. |

**Die Trennseite** (`/bands/…/songs/…/stems/…`) führt durch vier Schritte:

1. Modell wählen (vier oder sechs Spuren), beim ersten Mal mit Hinweis zu Herkunft, Größe und Lizenz.
2. Trennen auf dem eigenen PC. Der Server rechnet nicht mit, der Tab muss offen bleiben.
3. Vorhören, leere Spuren auf Rückfrage löschen. Bis hier ist nichts übertragen.
4. „Für die Band speichern“ überträgt die Spuren auf den Server, „Verwerfen“ lässt den Song unverändert. Mit dem Recht „Spuren herunterladen“ lassen sich hier außerdem einzelne Spuren und ein eigener Mix als WAV oder MP3 herunterladen, wie auf der Testseite. Das geht vor und nach dem Speichern, solange die Seite offen ist. Am PC mit Chrome oder Edge landen die Dateien im Unterordner „Stems“.

Ohne HTTPS oder ohne passende Grafikkarte erklärt die Seite den Grund und verweist auf „Spuren hochladen“.

**Regeln für die Zuordnung:**

- **Eine Datei je Song:** Die Datenbank lässt je Song nur einen Spurensatz zu. Beim Ersetzen bleiben die bisherigen Spuren erhalten, bis die neuen vollständig auf dem Server liegen.
- **Löschen der Audiodatei:** Der Hinweis lautet zum Beispiel: „Zu dieser Datei gehören 6 getrennte Spuren. Sie werden ebenfalls gelöscht.“ Wer die Datei löschen darf, löscht damit auch die Spuren, unabhängig vom Recht „Spuren trennen“.
- **Löschen des Songs:** Der vorhandene Löschhinweis nennt zusätzlich die Spuren.
- **Private Dateien:** Trennen und Hochladen von Spuren gehen nur bei Dateien, die für die Band sichtbar sind. Sonst würde eine private Datei den einzigen Platz am Song belegen, ohne dass die Band ihre Spuren hört. Um eine Datei mit Spuren privat zu stellen, müssen zuerst die Spuren gelöscht werden; die App weist darauf hin.

**Mixe aus gespeicherten Spuren:** Die Spuren kommen vom Server, gemischt wird im Browser. Das geht ohne besondere Grafikkarte und ohne Demucs-Modell und belastet den Server nicht. Auf Handys begrenzt der Arbeitsspeicher, was möglich ist (Stufe 3). Gespeichert sind die Spuren als MP3 mit 192 kbit/s. Ein späterer WAV-Export klingt deshalb nicht besser als diese Fassung. Unkomprimiert gibt es die Spuren nur auf der Trennseite. Darauf weist die App beim Herunterladen hin. Mixe werden heruntergeladen, nicht auf dem Server abgelegt.

### 2.3 Metronom und Bühnenanzeige

Voraussetzung sind die Module „Metronom“ und „Medienplayer“ sowie eine Notendatei am Song.

| Ort | Was dort erscheint | Wirkung |
|---|---|---|
| **Song → Karte „Metronom“** und **Bühnenanzeige → Zahnrad** | „Klang: Klick / Schlagzeug mit Klick in Pausen / nur Schlagzeug / beides“, dazu Lautstärke Schlagzeug | Spielt die Schlagzeugspur der Datei im Tempo des Songs. Standard bleibt der Klick. |
| **Bühnenanzeige → Zahnrad** | „Meine Spur: aus / Tabs / Noten / beides“, Spur, Größe, Taktbreite | Zeigt die eigene Spur als laufendes Notenband unter der Zählzeit. Die Spur wird je Song und Konto gemerkt. |
| **Bühnenanzeige → Zahnrad** | „Songteil ansagen: aus / Deutsch / Englisch“ mit Lautstärke | Name des nächsten Teils, danach „3, 2, 1“ auf den Einsen. |
| **Song → Karte „Dateien“** | Markierung „Für Metronom und Bühne“ | Nur bei mehreren Notendateien. Setzen darf sie, wer Songs bearbeiten darf. Ohne Markierung gilt die neueste Datei, die für die Band sichtbar ist. |

### 2.4 Info-Button

**Kopfzeile → ⓘ → „Verwendete Pakete und Lizenzen“** öffnet die neue Seite `/licenses` (Aufbau in 5.4).

## 3. Rechte

Zwei neue, voneinander unabhängige Ja/Nein-Rechte in der vorhandenen Rechte-Matrix, je Spalte für Mitglieder und Gäste:

| Recht | erlaubt | Standard Mitglied | Standard Gast |
|---|---|---|---|
| **Spuren trennen** (`stemSeparation`) | trennen, hochladen, ersetzen, löschen | nein | nein |
| **Spuren herunterladen** (`stemDownload`) | Spuren und Mixe als Datei speichern | nein | nein |

- Admins und Finanzadmins dürfen beides immer, wie bei den übrigen Inhalten.
- Beide Rechte gelten nur für Dateien, die die Person ohnehin sehen darf. „Songs bearbeiten“ schließt sie nicht ein.
- Das Recht „Spuren herunterladen“ gilt auch auf der Trennseite. Wer nur trennen darf, kann dort anhören und für die Band speichern, aber nicht herunterladen.
- **Spuren trennen** heißt praktisch: für die Band speichern. Der Server prüft das Recht beim Hochladen, Ersetzen und Löschen.
- **Grenze des Download-Rechts:** Zum Anhören muss der Browser die Tondaten bekommen. Das Recht steuert die Schaltflächen und die Download-Adresse auf dem Server. Eine technisch versierte Person kann die Spuren trotzdem mitschneiden.
- Die Originaldatei bleibt wie bisher für alle herunterladbar, die sie sehen dürfen.
- Die Zeilen erscheinen in den Einstellungen nur bei eingeschaltetem Mehrspur-Modul, gespeicherte Werte bleiben erhalten.

## 4. Umsetzung in Stufen

Jede Stufe ist einzeln nutzbar und auslieferbar. Neue Module sind zunächst aus, bestehende Bands merken also nichts.

### Stufe 1: Grundlagen (umgesetzt am 30.12.2026)

- **Lizenzseite** hinter dem Info-Button samt automatisch erzeugter Paketliste und Prüfung in der CI (5.4). Sie kommt zuerst, damit kein Paket ohne Nachweis ausgeliefert wird.
- **Auslieferung der Browser-Pakete:** `scripts/copy-browser-packages.mjs` (vorher `copy-audio-worklet.mjs`) kopiert die Dateien aus einer Paketliste samt Lizenztexten. Neue Pakete kommen nach `public/vendor/<Paket>/`; der Ordner ist in `.gitignore` und `Dockerfile` berücksichtigt.
- **Dateizeile am Song neu ordnen:** „Löschen“ und „Bearbeiten“ wandern in ein Menü „⋯“. Das erledigt den Merker für das nächste Release und schafft Platz für die neuen Schaltflächen. Die übrigen Dateilisten werden mitgeprüft.
- **Drei Lücken im heutigen Code schließen,** beim Lesen aufgefallen:
  - Zugriffsprüfung bei Songdateien, Song-Links und persönlichen Notizen verbessern. *Behoben.*
  - Beim Löschen eines Songs bleiben seine Dateien auf der Festplatte liegen. *Behoben, samt Coverbild.*
  - Das Kontingent von 2 GB je Band wird beim Hochladen von Songdateien nicht geprüft, nur bei Banddateien. *Behoben.*
- **Speicherplatz pro Band einstellbar** (nachträglich gewünscht, vor allem für die Stems): in der Server-Administration unter „Einstellungen & Konten“, 1 bis 1000 GB, Standard 2 GB, gleich für alle Bands. Stems zählen ab Stufe 3 mit.

### Stufe 2: Notenanzeige (umgesetzt am 30.12.2026, Gerätetest offen)

Das Klangpaket „Hohe Qualität“ (5.3) kam nachträglich dazu. Zusätzlich umgesetzt: Schleife über Taktnummern, weil sich Takte auf dem Touchscreen nicht durch Ziehen markieren lassen; hochgeladene Dateien werden nur noch mit einem aus der Endung abgeleiteten, sicheren Typ ausgeliefert; Audio-Symbol an Dateien mit Originalaufnahme; Tonquelle in der Bedienleiste („Künstlich“ heißt jetzt „MIDI“); Tonhöhe einstellbar.

- Übungsmodus und Notenanzeige sind auf einer Seite zusammengelegt, ein eigener Schalter entfällt. Datenbank: `PracticeLoop` mit Takten, `SongFile.hasAudio`.
- Upload um `.musicxml`, `.mxl`, `.xml`, `.capx` erweitern.
- Notenseite und Schaltflächen nach 2.1, Logik aus `guitarpro-test`. alphaTab wird erst beim Öffnen geladen.
- alphaTab hinter einer eigenen Schnittstelle kapseln: Notenseite, Metronom und Bühne sprechen nur diese an. So bleibt ein späterer Wechsel der Bibliothek möglich.
- Klangpakete „Einfach“ und „Standard“ vom eigenen Server, danach „Hohe Qualität“ (5.3).
- Test auf echtem Handy und Tablet, auch iPhone.

### Stufe 3: Mehrspur anhören (umgesetzt am 30.12.2026, Gerätetest offen)

Offen ist der Test auf echten Handys und Tablets. Abweichend vom Plan: Ein Spurensatz entsteht unsichtbar und wird erst beim Abschluss mit dem Song verknüpft; Reste abgebrochener Uploads räumt die App beim nächsten Hochladen auf, sobald sie älter als 24 Stunden sind. Den MP3-Vorlauf misst der Browser an einer kleinen Probedatei, weil er je nach Browser verschieden ist. Nachträglich gewünscht: Spuren lassen sich auch ohne vorhandene Audiodatei hochladen; aus ihnen entsteht ein Mix als Datei des Songs, an der sie dann hängen.

Bewusst vor dem Trennen: Der Nutzen für die Band entsteht hier, und Spuren aus anderen Programmen lassen sich schon verwenden.

- Datenbank: `Band.stemsEnabled`; `StemSet` (hängt an der Songdatei, höchstens einer je Song, beides von der Datenbank erzwungen; dazu Anzahl, Herkunft, Modell, Ersteller:in) und `Stem` (Rolle, Stereo- und Mono-Datei, Größe); Einstellungen je Konto; Spur je Bandrolle.
- Beide Rechte nach Abschnitt 3 in `band-permissions.ts`.
- „Spuren hochladen“ über eine eigene Adresse, Datei für Datei. Ein Spurensatz wird erst sichtbar, wenn er vollständig ist. Der Browser wandelt vorher in MP3 um.
- Übungsmodus mehrspurig: alle Spuren laufen über einen gemeinsamen Tempo- und Tonart-Baustein und bleiben dadurch synchron. Der kurze Vorlauf der MP3-Dateien (rund 0,03 s) wird ausgeglichen, damit Klick und Schleifen passen.
- Herunterladen gespeicherter Spuren über eine eigene, geprüfte Adresse; Mixe daraus im Browser, WAV oder MP3, Logik aus `stem-test`.
- Icon auf Song-Seite, in der Songbibliothek und an der Datei; Löschhinweise und Zuordnungsregeln nach 2.2.
- **Überall mitziehen:** Kontingent und Speicheranzeige, Löschen von Datei, Song und Band, Band-Backup und Wiederherstellung (ältere Backups bleiben lesbar), Datenexport, Kontolöschung.

**Speicherbedarf** für einen Song von 4 Minuten, bei Stereo mit 192 kbit/s und Mono mit 96 kbit/s:

| | vier Spuren | sechs Spuren |
|---|---|---|
| auf dem Server | rund 35 MB | rund 52 MB |
| Songs je 2 GB Speicherplatz (ohne andere Dateien) | rund 60 | rund 40 |
| Arbeitsspeicher beim Abspielen, Stereo / Mono | 340 / 170 MB | 510 / 255 MB |

Ob ältere Handys sechs Mono-Spuren schaffen, muss ein Gerätetest zeigen. Reicht es nicht, startet der Übungsmodus dort einspurig und nennt den Grund.

### Stufe 4: Trennen im Browser (umgesetzt am 30.12.2026)

Abweichend vom Plan: Aufnahmen dürfen höchstens 15 Minuten lang sein, weil alle Spuren unkomprimiert im Arbeitsspeicher liegen. `onnxruntime-web` läuft nur im Browser; das Docker-Image enthält deshalb nur die drei benötigten Dateien (rund 29 MB) statt des ganzen Pakets.

- Trennseite nach 2.2, Logik aus `stem-test` samt Rückfrage zu leeren Spuren. Herunterladen und Mixe verwenden die Bausteine aus Stufe 3.
- Lizenzhinweis, Download und Aufbewahrung der Modelle im Browser nach 5.2. Die Modelldateien werden auf eine feste Fassung und Prüfsumme festgelegt, die Prüfsumme wird nach dem Laden kontrolliert.
- Datenschutz: Abruf bei Hugging Face in Abschnitt 6.2 der Spezifikation ergänzen.

### Stufe 5: Schlagzeugspur im Metronom (umgesetzt am 30.12.2026, Gerätetest offen)

Abweichend von `stage-test` spielt auf der Bühne nicht der Player von alphaTab. alphaTab liefert nur den Ablauf der Datei und einmalig die Schlagzeugklänge; das vorhandene Metronom spielt sie auf seiner eigenen Uhr. So wirken Tempoänderungen sofort, Klickklang und Betonung bleiben erhalten. Am Ende des Songs hält das Metronom an. Zählt eine Datei doppelt oder halb so schnell wie der Song (z. B. 190 statt 96 BPM), läuft sie im Tempo des Songs und zählt wie in der Datei.

- Klangauswahl nach 2.3 für Song-Metronom und Bühne, Logik aus `stage-test`. Benötigt Stufe 2.
- Für die Bühne werden alle Notendateien der Setliste vorab geladen, damit sie ohne Verbindung weiterläuft.

### Stufe 6: Eigene Spur auf der Bühne (umgesetzt am 30.12.2026, Gerätetest offen)

Auf Handys im Querformat wird das Notenband verkleinert, damit es in die Höhe passt. Offen ist „Eigene Spur mithören“ aus der Spezifikation; es war in 2.3 nicht vorgesehen.

- Notenband nach 2.3, Vorbelegung aus der Bandrolle. Benötigt Stufe 5, für die Vorbelegung auch Stufe 3.
- Songs ohne Notendatei behalten die heutige Anzeige.

### Stufe 7: Ansage der Songteile (umgesetzt am 30.12.2026, Gerätetest offen)

Die Ansagen laufen wie Klick und Schlagzeug auf der Uhr des Metronoms, die Zahlen liegen dadurch genau auf der Eins. Die Stimme lädt erst nach einem Tipp, danach entstehen die Ansagen für alle Songs der Setliste vorab und bleiben im Browser gespeichert. Gespeichert wird in IndexedDB, weil andere Browserspeicher ohne HTTPS fehlen; ohne HTTPS wird nach dem Laden nur die Dateigröße geprüft, nicht die Prüfsumme.

- Nach 2.3. Benötigt Stufe 5.
- Offen: Verständlichkeit im Proberaum. Je Stimme lädt das Gerät einmalig 63 MB von Hugging Face, dazu einmal rund 35 MB vom eigenen Server.

**Nicht enthalten:** die synchrone Bühnenanzeige auf mehreren Geräten. Sie ist noch nicht erprobt und wird eigens geplant.

### In jeder Stufe

- Texte in allen fünf Sprachen, Handbuch, Spezifikation und Changelog nachführen.
- Prüfen: Lint, Typen, Übersetzungen, Build sowie ein Docker-Image, in dem die Browser-Pakete tatsächlich vorhanden sind.
- Rechte je Rolle direkt an den Server-Adressen prüfen, nicht nur an den Schaltflächen.

## 5. Lizenzen

Bandplaner steht unter AGPL-3.0. Die folgende Einschätzung beruht auf den Lizenztexten der Pakete, sie ist keine Rechtsberatung.

### 5.1 Verwendete Pakete

| Paket | Wofür | Lizenz | Was zu tun ist |
|---|---|---|---|
| alphaTab 1.10.0 | Noten und Player | MPL-2.0 | Unverändert ausliefern, Lizenz und Quelle nennen. **Das alphaTab-Logo im Notenbild muss sichtbar bleiben:** nicht verdecken, abschneiden oder ausblenden. Der Eintrag auf der Lizenzseite ersetzt es nicht. |
| Bravura | Notenschrift | SIL OFL 1.1 | Lizenztext beilegen |
| SONiVOX | Klang „Einfach“ | Apache-2.0 | Lizenztext beilegen |
| GeneralUser GS 2.0.3 | Klang „Standard“ | eigene, freie Lizenz | Text beilegen, nicht auf die Download-Dateien des Autors verlinken. Er weist darauf hin, dass er die Herkunft nicht aller Klänge sicher kennt. |
| Alex's GM 1.3 | Klang „Hohe Qualität“ | CC BY 3.0 | Urheber, Lizenz und Quelle nennen |
| ONNX Runtime Web 1.31.1 | Trennung, Ansage | MIT | Lizenztext und die Liste der darin enthaltenen Fremdpakete beilegen |
| Demucs und demucs-web, nur Rechenweg | Trennung | MIT | Copyright-Hinweise in den übernommenen Code |
| **Demucs-Modelldaten** | Trennung | **ungeklärt** | siehe 5.2 |
| wasm-media-encoders 0.7.0 | MP3 | MIT | Lizenztext beilegen |
| darin: LAME | MP3 | LGPL-2.0 oder neuer | Als eigene, austauschbare Datei ausliefern, Lizenztext beilegen, Link auf den passenden Quellcode. Das Paket nennt LAME in seiner Lizenzangabe nicht. |
| Piper, eSpeak NG (piper-wasm 1.0.0) | Ansage | MIT, GPL-3.0 oder neuer; das Paket nennt nur MIT | Mit AGPL-3.0 vereinbar. Lizenztexte und Quellcode-Links. |
| Stimmen Thorsten, LJ Speech, Bryce | Ansage | CC0, gemeinfrei | Freiwillige Nennung |
| Stimme Kerstin | Ansage | CC0; Grundstimme Hi-Fi TTS (NVIDIA) CC BY 4.0 | Grundstimme nennen (Lizenzseite) |

**alphaTab plant einen Lizenzwechsel:** Eine [künftige Version](https://alphatab.net/docs/attribution) soll unter eine Lizenz mit Pflicht zur Namensnennung gestellt werden, Favorit ist CPAL-1.0. Termin und Lizenz stehen noch nicht fest. Die Free Software Foundation stuft CPAL als unvereinbar mit der GPL ein, das dürfte auch die AGPL betreffen. Deshalb gilt: **Vor jedem Umstieg auf eine neuere Version wird deren Lizenz geprüft, erst danach wird entschieden.** Eine dauerhafte Festlegung auf 1.10.0 ist das nicht. Damit keine Version ungeprüft hereinkommt, steht in `package.json` die genaue Versionsnummer, ohne automatische Updates. Passt die neue Lizenz nicht, bleibt 1.10.0 weiter unter MPL-2.0 nutzbar. Korrekturen gibt es dafür dann voraussichtlich keine mehr, die MPL erlaubt aber, sie selbst zu pflegen.

**Alternativen:** Eine gleichwertige Bibliothek wurde bei der Suche nicht gefunden. Als Rückfallweg, noch nicht erprobt, käme infrage: Guitar Pro mit [guitarpro](https://github.com/slundi/guitarpro) (MIT) in MusicXML umwandeln und mit [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) (BSD-3) anzeigen. Der Player wäre dann selbst zu bauen.

**Folge für die Bühne:** Im Notenband steht das Logo am ersten Takt und wandert mit den Noten hinaus. Zusätzlich steht dort deshalb dauerhaft ein anklickbarer Hinweis „Noten: alphaTab“.

### 5.2 Demucs-Modelldaten

Die beiden Download-Seiten nennen MIT. Der Autor von Demucs widerspricht dem in der [Projektbeschreibung](https://github.com/adefossez/demucs#license):

- Die Lizenz der Modelldaten sei nicht klar, weil ein Teil der Trainingsdaten nur für Forschungszwecke nutzbar war.
- Für das **6-Spur-Modell** gelte vermutlich eine Lizenz, die **kommerzielle Nutzung ausschließt**. Eine Band mit bezahlten Auftritten könnte darunter fallen.
- Er könne keine Lizenz erteilen. 2022 schrieb er, die Modelldaten seien [nur für wissenschaftliche Zwecke](https://github.com/facebookresearch/demucs/issues/327) bereitgestellt.

Daraus folgt für die Umsetzung:

- Die Modelle liegen weder im Repository noch im Docker-Image noch auf dem Bandplaner-Server. Der Server leitet sie auch nicht durch.
- Der Browser lädt sie erst nach ausdrücklicher Zustimmung direkt vom Anbieter. Der Hinweis nennt Quelle, Größe, die ungeklärte Lizenz und dass der Anbieter die IP-Adresse erfährt. Die App schreibt nirgends „MIT“ an die Modelle.
- Vor dem Laden bestätigt die Person: „Ich habe den Lizenzhinweis gelesen und lade das Modell selbst herunter.“ Ohne Bestätigung beginnt kein Download.
- Das Modul ist standardmäßig aus, derselbe Hinweis erscheint beim Einschalten.
- „Spuren hochladen“ funktioniert ganz ohne diese Modelle.

**Aufbewahrung im Browser:**

- Das Modell bleibt im Speicher des Browsers und wird dort bei jeder weiteren Trennung wiederverwendet, auch für andere Songs und Bands auf demselben Server. Die Testseite macht das bereits so.
- Das gilt je Gerät und Browser. An einem anderen PC wird es einmal neu geladen (126 MB bei vier, 285 MB bei sechs Spuren).
- Die App bittet den Browser, die Daten dauerhaft zu behalten. Garantiert ist das nicht: Bei Platzmangel oder beim Löschen der Websitedaten gehen sie verloren und werden nach erneutem Hinweis wieder geladen.
- Die Trennseite zeigt gespeicherte Modelle mit Größe, Quelle und Lizenzhinweis und bietet „Modell löschen“ an.

**Warum nicht auf dem Server:** Technisch wäre das einfach. Der Server würde die Modelle dann aber selbst an andere weitergeben, und genau dafür fehlt eine klare Erlaubnis. Das Risiko läge bei jeder Person, die einen Bandplaner-Server betreibt. Nötig ist es auch nicht: Fertige Spuren liegen auf dem Server, das Modell braucht nur, wer trennt.

Ein Restrisiko bleibt bei der Person, die trennt. „Spuren hochladen“ ist der Weg ohne diese Modelle.

### 5.3 Klangpaket „Hohe Qualität“

Die Testseite lädt es von der Demoseite von alphaTab. Für die Anwendung ist das keine verlässliche Quelle, und 75 MB in jedem Image wären unnötig. Vorschlag: Die Datei liegt als Anhang im eigenen GitHub-Repository, CC BY 3.0 erlaubt das mit Namensnennung. Ein Server-Admin lädt sie unter **Server-Administration → Einstellungen & Konten** einmalig auf den Server. Erst dann ist sie auf der Notenseite wählbar.

Umgesetzt am 30.12.2026. Der Server lädt im Hintergrund und prüft die Datei anhand einer festen Prüfsumme. **Offen:** Die Datei liegt noch nicht im eigenen Repository (vorgesehen: Anhang `Alex-GM.v1.3.sf3` am Tag `klangpaket-1`). Bis dahin greift die Ersatzquelle, die Demoseite von alphaTab.

### 5.4 Die Lizenzseite

Sie ist für alle angemeldeten Personen sichtbar und hat drei Teile:

1. **Bandplaner:** AGPL-3.0, Version, Link zum Quellcode.
2. **Noten, Klang und Mehrspur:** alle Einträge aus 5.1 mit Zweck, Version, Urheber, Lizenz, Quelle und vollständigem Lizenztext. Die Demucs-Modelle stehen getrennt unter „Wird nicht mitgeliefert“ mit dem Hinweis aus 5.2. Aufgeführt wird nur, was die installierte Version tatsächlich enthält.
3. **Alle weiteren Pakete:** Liste mit Lizenztexten, bei der Installation automatisch erzeugt. Damit sind auch die schon heute verwendeten Pakete nachgewiesen, etwa SoundTouch (MPL-2.0) und chord-recognition (GPL-3.0, fehlt in dessen Paketangaben).

Die CI bricht ab, wenn ein Paket keine oder eine nicht freigegebene Lizenz hat. Eine neue Lizenz fällt damit vor dem Release auf.
