# Umsetzungsplan: Notenanzeige (Guitar Pro) und Mehrspur (Stems)

Stand: 30. Dezember 2026, Basis Version 1.7.1. Umgesetzt sind die Stufen 1 bis 8; offen sind die unter „Noch zu testen“ genannten Punkte. Fachliche Grundlage ist Abschnitt 3.12 der [Funktionsspezifikation](Funktionsspezifikation-Bandplaner.md), technische Vorlage sind die Testseiten `guitarpro-test`, `stage-test` und `stem-test`.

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
| Aufnahmen synchronisieren | Mehrere Audio- oder Videodateien lassen sich mit einer Notendatei synchronisieren. Die Sync-Punkte gehören zur jeweiligen Audio- oder Videodatei (2.5). |
| Klick im Übungsmodus | Nur bei synchronisierten Aufnahmen, bei der in der Notendatei eingebetteten Aufnahme und bei künstlichen Klängen (MIDI). Sonst ist er deaktiviert (2.5). |
| Vorzähler | Das Feld „Einzähler-Schläge“ am Song bleibt erhalten. Zuschaltbar: im Übungsmodus und auf der Notenseite 1 Takt, in der Bühnenanzeige wahlweise 1 oder 2 Takte. Bei nicht synchronisierten Aufnahmen ist er wie der Klick deaktiviert, weil Tempo und Taktanfang nicht gesichert sind (2.3, 2.5). |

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
- Wiedergabe mit Markierung, Tempo, Metronom, Vorzähler (1 Takt) und Schleife über markierte Takte
- Lautstärke, Stumm und Solo je Spur
- Tonquelle „Original“, „Beides“ oder „MIDI“, wenn in der Datei eine Originalaufnahme steckt oder eine Aufnahme des Songs synchronisiert ist (2.5); deren Wellenform lässt sich einblenden. Bei mehreren Aufnahmen ist wählbar, welche läuft. Synchronisierte Aufnahmen kommen mit Stufe 8.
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
| **Übungsmodus** am Song | Umschalter „Einspur / Mehrspur“ | alle mit Zugriff auf die Datei | Regler, Stumm und Solo je Spur. Tempo, Tonart, Schleife, Klick und Vorzähler wirken auf alle Spuren, Klick und Vorzähler ab Stufe 8 nach den Regeln in 2.5. **Hat der Song Spuren, startet der Übungsmodus immer mehrspurig.** Umschalten auf Einspur gilt nur, bis der Übungsmodus geschlossen wird. |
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

Voraussetzung sind die Module „Metronom“ und „Medienplayer“ sowie eine Notendatei am Song. Nur der Vorzähler braucht keine Notendatei und kein Modul „Medienplayer“.

| Ort | Was dort erscheint | Wirkung |
|---|---|---|
| **Song → Karte „Metronom“** und **Bühnenanzeige → Zahnrad** | „Klang: Klick / Schlagzeug mit Klick in Pausen / nur Schlagzeug / beides“, dazu Lautstärke Schlagzeug | Spielt die Schlagzeugspur der Datei im Tempo des Songs. Standard bleibt der Klick. |
| **Bühnenanzeige → Zahnrad** | „Meine Spur: aus / Tabs / Noten / beides“, Spur, Größe, Taktbreite | Zeigt die eigene Spur als laufendes Notenband unter der Zählzeit. Die Spur wird je Song und Konto gemerkt. |
| **Bühnenanzeige → Zahnrad** | „Songteil ansagen: aus / Deutsch / Englisch“ mit Lautstärke | Name des nächsten Teils, danach „3, 2, 1“ auf den Einsen. |
| **Bühnenanzeige → Zahnrad** | „Vorzähler: aus / 1 Takt / 2 Takte“ | Ersetzt den heutigen Schalter „Einzähler“. Gezählt wird in Taktart und Tempo des Songs; bei „1 Takt“ gehen eigene „Einzähler-Schläge“ des Songs vor (2.5). Die Auswahl gilt je Gerät. „Neu auf der Eins beginnen“ startet wie bisher ohne Vorzähler. |
| **Song → Karte „Dateien“** | Markierung „Für Metronom und Bühne“ | Nur bei mehreren Notendateien. Setzen darf sie, wer Songs bearbeiten darf. Ohne Markierung gilt die neueste Datei, die für die Band sichtbar ist. |

### 2.4 Info-Button

**Kopfzeile → ⓘ → „Verwendete Pakete und Lizenzen“** öffnet die neue Seite `/licenses` (Aufbau in 5.4).

### 2.5 Aufnahmen mit den Noten synchronisieren

Umgesetzt wird das in Stufe 8. Bis dahin bleiben Klick und Einzähler im Übungsmodus wie heute. „Notenseite“ meint hier den Übungsmodus mit geöffneter Notendatei, „Übungsmodus“ den mit einer Audiodatei; beide liegen seit Stufe 2 auf einer Seite.

Voraussetzung ist das Modul „Medienplayer“, zu dem die Notenanzeige gehört.

| Ort | Was dort erscheint | Wirkung |
|---|---|---|
| **Notenseite → „Aufnahmen“** | Audio- und Videodateien des Songs, jeweils „synchronisiert“ oder „nicht synchronisiert“ | Auswahl der Aufnahme, zu der die Noten mitlaufen. Video erscheint neben den Noten. |
| ebenda | „Synchronisieren“ bzw. „Bearbeiten“ und „Synchronisation entfernen“ | Öffnet die Zeitleiste mit Wellenform. „Entfernen“ löscht nur die Sync-Punkte. |
| **Song → Karte „Dateien“** | Kennzeichen „Synchronisiert“ an der Audio- oder Videodatei, sonst im Menü „⋯“ der Eintrag „Mit Noten synchronisieren“ | Führt zur Zeitleiste auf der Notenseite. Gibt es mehrere Notendateien, fragt die App nach der passenden. |
| **Übungsmodus** | Klick und Vorzähler | Verfügbar nach der Tabelle unten. |
| **Song → Karte „Dateien“ → Hochladen** | zusätzlich Video (MP4, WebM) | Bisher sind am Song nur Audio, PDF und Noten bis 25 MB erlaubt. |

**So wird synchronisiert** (auf der Testseite `guitarpro-test` erprobt):

- **Startpunkt:** Die App schätzt Takt 1 und das Songende aus der Lautstärke der Aufnahme. Bei Intro oder Einzählen muss Takt 1 von Hand gesetzt werden. Eine automatische Takterkennung bietet alphaTab nach seiner Dokumentation nicht.
- **Zeitleiste:** Sie liegt mit der Wellenform unter den Noten und bleibt beim Scrollen sichtbar. Taktmarken werden an die richtige Stelle gezogen, die Takte dazwischen rücken mit, auch während der Wiedergabe. Oft reichen Anfang, Ende und Stellen mit Tempowechsel.
- **Im Notenblatt:** Jeder Takt trägt seine Nummer, bei Sync-Punkten ausgefüllt. Ein Klick springt dorthin, ein Doppelklick setzt oder entfernt den Punkt. Bei Wiederholungen hat jeder Durchgang eigene Punkte.
- **Antippen:** Beim Abspielen auf jeder „Eins“ die Taste T oder die Schaltfläche drücken.
- **Feinarbeit:** Pfeiltasten verschieben um 10 ms, mit Umschalt um 100 ms. Dazu Zoom, Rückgängig und Wiederholen.
- **Verlauf:** „Jedem Sync-Punkt folgen“ für live Gespieltes, „Gleichmäßiges Tempo“ für Aufnahmen mit Klick.
- **Kontrolle:** Künstliche Klänge und Klick können beim Synchronisieren mitlaufen. So ist am besten zu hören, ob die Punkte stimmen.
- **Speichern:** Als synchronisiert gilt die Aufnahme erst nach „Speichern“, denn erst dann hat eine Person das Raster geprüft. Eine reine Schätzung reicht nicht.

**Grenzen:** Verschieben lassen sich ganze Takte, keine einzelnen Schläge. Welche Formate laufen, hängt vom Browser ab; MP3, WAV, M4A und MP4 (H.264) gehen fast überall. Hat ein Video keine lesbare Tonspur, sagt die App das, statt es stumm abzuspielen.

**YouTube ist nicht vorgesehen** (Entscheidung vom 30. Dezember 2026). alphaTab könnte es, aber ohne Wellenform und Schätzung, nur mit bestimmten Geschwindigkeiten und mit Datenübertragung an Google. Voraussetzung für eine spätere Umsetzung: Zuerst ist zu prüfen, wie sich eine Wellenform anzeigen lässt, denn ohne sie als Sichthilfe lässt sich nicht sinnvoll synchronisieren. Der eingebettete Player gibt den Ton nicht an die Seite weiter.

**Regeln für die Zuordnung:**

- **Mehrere Aufnahmen je Notendatei:** zum Beispiel Studiofassung, Probenmitschnitt und Live-Video. Jede hat eigene Sync-Punkte.
- **Eine Notendatei je Aufnahme:** Die Sync-Punkte hängen an der Audio- oder Videodatei und merken sich, zu welcher Notendatei sie gehören. So ist immer eindeutig, welches Raster der Klick verwendet. Wer eine andere Notendatei zuordnet, ersetzt die Sync-Punkte nach einer Rückfrage.
- **Getrennte Spuren (Stems) haben keinen Einfluss auf die Synchronisation:** Synchronisiert wird immer die Originaldatei, auch wenn Spuren an ihr hängen. Die Spuren haben dieselbe Zeitachse und verwenden dieselben Sync-Punkte, eigene gibt es nicht.
  - Spuren trennen, hochladen, ersetzen oder löschen ändert die Sync-Punkte nicht. Umgekehrt lässt Synchronisieren die Spuren unverändert. Die Reihenfolge ist egal.
  - Klick, Vorzähler und Schleife liegen bei Einspur und Mehrspur an derselben Stelle, auch beim Umschalten und unabhängig davon, welche Spuren stumm sind.
- **Eingebettete Aufnahme:** Ihre Sync-Punkte stecken bereits in der Guitar-Pro-Datei und werden unverändert verwendet.
- **Löschen:** Mit der Audio- oder Videodatei verschwinden ihre Sync-Punkte. Wird die Notendatei gelöscht, nennt der Hinweis die betroffenen Aufnahmen; die Aufnahmen bleiben, ihre Synchronisation entfällt.
- **Private Dateien:** Ist die Aufnahme oder die Notendatei privat, sieht die Synchronisation nur, wer beide Dateien sehen darf.

**Klick und Vorzähler, auf der Notenseite und im Übungsmodus gleich:**

| Was läuft | Klick | Vorzähler (1 Takt) |
|---|---|---|
| Künstliche Klänge (MIDI) | ja | ja |
| In der Notendatei eingebettete Aufnahme | ja | ja |
| Synchronisierte Audio- oder Videodatei, auch als Spuren | ja | ja |
| Nicht synchronisierte Aufnahme | deaktiviert | deaktiviert |

- Deaktivierte Schalter bleiben sichtbar und nennen den Grund: „Klick und Vorzähler gibt es nur bei synchronisierten Aufnahmen“. Wer synchronisieren darf, sieht dort auch den Weg dorthin.
- **Der Klick folgt den Sync-Punkten,** auch bei schwankendem Tempo und Taktwechseln. Tempoänderung und Schleife wirken auf beides.
- **Der Vorzähler** zählt einen Takt in Taktart und Tempo des Taktes, an dem die Wiedergabe beginnt, bei Schleifen wie bisher vor jeder Wiederholung. Die erste Zählzeit der Aufnahme folgt genau im Takt. Klick und Vorzähler sind getrennt zuschaltbar.
- **Das Feld „Einzähler-Schläge“ am Song bleibt.** Ist dort ein Wert eingetragen (z. B. 3), gilt er wie heute anstelle des einen Takts, auch bei „1 Takt“ in der Bühnenanzeige und im Metronom am Song. „2 Takte“ zählt immer zwei volle Takte. Ohne Wert zählt ein voller Takt.

**Änderung gegenüber heute:** Der Übungsmodus klickt bisher bei jeder Audiodatei nach geschätztem oder eingetragenem Tempo. Songs ohne Notendatei haben dort künftig weder Klick noch Vorzähler. Das Metronom am Song und die Bühnenanzeige sind davon nicht betroffen. Tempoerkennung und „Tempo übernehmen“ bleiben. Der Klick-Versatz am Song (`clickOffsetMs`) wird überflüssig und verschwindet aus der Oberfläche.

**Noch zu bestätigen:** Größengrenze für Videos am Song. Vorschlag 200 MB wie bei den Banddateien. Videos zählen zum Speicherplatz der Band.

## 3. Rechte

Zwei neue, voneinander unabhängige Ja/Nein-Rechte in der vorhandenen Rechte-Matrix, je Spalte für Mitglieder und Gäste:

| Recht | erlaubt | Standard Mitglied | Standard Gast |
|---|---|---|---|
| **Spuren trennen** (`stemSeparation`) | trennen, hochladen, ersetzen, löschen | nein | nein |
| **Spuren herunterladen** (`stemDownload`) | Spuren und Mixe als Datei speichern | nein | nein |

- Admins und Finanzadmins dürfen beides immer, wie bei den übrigen Inhalten.
- Beide Rechte gelten nur für Dateien, die die Person ohnehin sehen darf. „Songs bearbeiten“ schließt sie nicht ein.
- **Synchronisieren** braucht kein neues Recht: Sync-Punkte darf ändern, wer Songs bearbeiten darf, bei einer eigenen privaten Aufnahme auch die Person selbst. Abspielen mit Noten und Klick dürfen alle, die beide Dateien sehen dürfen.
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
- „Spuren hochladen“ über eine eigene Adresse, Datei für Datei. Ein Spurensatz wird erst sichtbar, wenn er vollständig ist. Weicht die Länge der Spuren deutlich von der Originaldatei ab, warnt die App, weil sie dann wahrscheinlich zeitlich versetzt sind und nicht zu Klick und Noten passen. Der Browser wandelt vorher in MP3 um.
- Übungsmodus mehrspurig: alle Spuren laufen über einen gemeinsamen Tempo- und Tonart-Baustein und bleiben dadurch synchron. Der kurze Vorlauf der MP3-Dateien (rund 0,03 s) wird ausgeglichen, damit Klick und Schleifen passen. Der Klick arbeitet hier noch wie bisher mit dem geschätzten Tempo, ab Stufe 8 mit den Sync-Punkten der Originaldatei.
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

### Stufe 8: Aufnahmen synchronisieren, Klick und Vorzähler

Setzt 2.5 um. Benötigt Stufe 2, für getrennte Spuren auch Stufe 3. Von den Stufen 5 bis 7 hängt sie nicht ab.

**Aufbau**

- Datenbank: `ScoreSync`, höchstens ein Eintrag je Audio- oder Videodatei (von der Datenbank erzwungen), mit Verweis auf die Notendatei, Sync-Punkten, Verlauf (live oder gleichmäßig) und bearbeitender Person. Wird eine der beiden Dateien gelöscht, verschwindet der Eintrag mit.
- Beim Speichern legt die App zusätzlich eine fertige Taktliste ab (Beginn jedes gespielten Takts in der Aufnahme, Taktart). Der Übungsmodus braucht dadurch für Klick und Vorzähler weder alphaTab noch die Notendatei.
- Zeitleiste und Taktmarken auf der Notenseite, Logik aus `guitarpro-test`. Die Testseite speichert nur im Browser, die Anwendung auf dem Server. Der Server prüft Rechte, Zugehörigkeit beider Dateien zum selben Song und aufsteigende Zeiten.
- Upload von Video am Song samt Größengrenze. Abspielen mit Sprüngen (Teilabrufe) an der geschützten Dateiadresse prüfen, vor allem auf dem iPhone. Video läuft auf der Notenseite; der Übungsmodus bleibt bei Audio.
- Übungsmodus: Klick aus der Taktliste statt aus dem geschätzten Tempo, Sperre und Hinweis nach 2.5.
- Getrennte Spuren: `ScoreSync` verweist nur auf die Originaldatei, nie auf `StemSet` oder `Stem`. Einspur und Mehrspur lesen dieselbe Taktliste.
- Vorzähler in der Bühnenanzeige mit 1 oder 2 Takten. Unabhängig vom Rest und daher auch vorab möglich. Wer den Einzähler heute eingeschaltet hat, startet mit 1 Takt.
- Mitziehen: Löschhinweise, Band-Backup und Wiederherstellung (ältere Backups bleiben lesbar), Datenexport, Kontolöschung (Sync-Punkte bleiben, die Person wird entfernt).

**Erkenntnisse aus der Erprobung mit alphaTab**

- **Die Aufnahme gibt die Zeit vor, die Noten folgen.** alphaTab steuert dafür den Audio- oder Videoplayer des Browsers und bekommt laufend dessen Position gemeldet.
- **Aufnahme und künstliche Klänge gemeinsam:** Dafür gibt es eine eigene Betriebsart. Zwischen „Original“, „Beides“ und „MIDI“ sollte innerhalb dieser Betriebsart umgeschaltet werden. Ein Wechsel der Art, etwa von eingebetteter zu eigener Aufnahme, baut den Player neu auf; Position und Einstellungen müssen dann wiederhergestellt werden.
- **Klick nur zur Aufnahme:** alphaTab braucht dafür den künstlichen Klang mit stumm geschalteten Spuren. Das Klangpaket muss also geladen sein.
- **Vorzähler:** alphaTab überspringt ihn, solange eine Aufnahme läuft. Die App baut ihn deshalb selbst: erst der Takt Klick, dann startet die Aufnahme zum geplanten Zeitpunkt. Das gilt für eingebettete und synchronisierte Aufnahmen. Zu prüfen sind Auftakt, Start mitten im Song und die Startverzögerung von Video.
- **Schleife:** Beim Rücksprung der Aufnahme entsteht eine kurze Lücke. Mit Vorzähler fällt sie in den Zähltakt.
- **Songende:** Am letzten Takt der Noten stoppt auch eine längere Aufnahme. Auch das Ende des letzten Takts braucht einen Sync-Punkt, sonst läuft der Cursor weg.
- **Pause:** Die Aufnahme springt dabei an den Anfang der aktuellen Note zurück.
- **Wellenform:** Dafür wird die ganze Datei in den Arbeitsspeicher gelesen, die Testseite verzichtet ab 400 MB darauf. Für Handys eine deutlich niedrigere Grenze ermitteln; ohne Wellenform bleibt das Antippen.
- **iPhone:** Eine Startposition darf erst gesetzt werden, wenn die Aufnahme geladen ist.

**Noch zu testen**

- Offen sind echte Songs, vor allem dicht gespielte Musik, in deren Wellenform Taktanfänge schwerer zu erkennen sind, Taktwechsel sowie echte Handys und Tablets (Start von Video und Teilabrufe auf dem iPhone).

**Umgesetzt und geprüft (30. Dezember 2026, am PC)**

- Künstlich erzeugte Aufnahme mit Auftakt, Wiederholung und Tempowechsel, als WAV, MP4 und WebM; Ton der Anwendung mitgeschnitten und ausgemessen.
- Gespeicherte Taktzeiten nach dem Antippen höchstens 8 ms neben den echten.
- Übungsmodus: Klick und Vorzähler auf 1 ms genau an der Musik, auch bei 70 und 140 % Tempo, geänderter Tonhöhe, in der Schleife sowie als Einspur und Mehrspur.
- Notenseite: Metronom und Vorzähler auf 1 bis 5 ms genau, bei geänderter Tonhöhe auf höchstens 30 ms. Beim ersten Start einer Aufnahme kann der Einsatz etwas stärker abweichen, danach ist die Verzögerung des Geräts gemessen.
- Rechte, ungültige Angaben, Löschhinweise, Datenexport, Band-Backup und Wiederherstellung.
- Taktnummern folgen dem Notenblatt; ein Auftakt ist Takt 0.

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
- Zusätzlich gibt es je Modell einen Schalter für Server und Band, beide standardmäßig aus (nachträglich gewünscht, 31. Dezember 2026).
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

Umgesetzt am 30.12.2026. Der Server lädt im Hintergrund und prüft die Datei anhand einer festen Prüfsumme. Sie liegt als Anhang `Alex-GM.v1.3.sf3` am Tag `klangpaket-1` im eigenen Repository, als Vorabversion markiert, damit sie nicht als Bandplaner-Version gilt. Ersatzquelle bleibt die Demoseite von alphaTab.

### 5.4 Die Lizenzseite

Sie ist für alle angemeldeten Personen sichtbar und hat drei Teile:

1. **Bandplaner:** AGPL-3.0, Version, Link zum Quellcode.
2. **Noten, Klang und Mehrspur:** alle Einträge aus 5.1 mit Zweck, Version, Urheber, Lizenz, Quelle und vollständigem Lizenztext. Die Demucs-Modelle stehen getrennt unter „Wird nicht mitgeliefert“ mit dem Hinweis aus 5.2. Aufgeführt wird nur, was die installierte Version tatsächlich enthält.
3. **Alle weiteren Pakete:** Liste mit Lizenztexten, bei der Installation automatisch erzeugt. Damit sind auch die schon heute verwendeten Pakete nachgewiesen, etwa SoundTouch (MPL-2.0) und chord-recognition (GPL-3.0, fehlt in dessen Paketangaben).

Die CI bricht ab, wenn ein Paket keine oder eine nicht freigegebene Lizenz hat. Eine neue Lizenz fällt damit vor dem Release auf.
