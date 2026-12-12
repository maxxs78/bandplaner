# Funktionsspezifikation: Band-Planer-Software

Version 1.20 — Stand 12.12.2026

*Änderungen gegenüber Version 1.0: um bereits in der Anwendung umgesetzte Funktionen ergänzt, die in Version 1.0 noch nicht beschrieben waren — u. a. Songvorschläge mit Abstimmung (3.3), personalisierte Setlist-Kennzeichnung inkl. Bühnen-Hinweis-Icons (3.4), öffentliche Datei-Freigabelinks (3.7), Equipment-Kategorisierung und Zuständigkeiten (3.9) sowie Bandprofil/Stammdaten (3.11, neu).*

*Änderungen gegenüber Version 1.1: geplante Zukunftsfunktionen ergänzt — erleichterte Titelerfassung per automatischer Metadaten-Recherche über Spotify-/YouTube-URL sowie Musikdatenbanken wie MusicBrainz/Discogs (3.3), neues Modul Audio-/Video-Player mit Übungsfunktionen wie Tempo-/Tonart-Anpassung und Abschnitts-Loop (3.12); Abgrenzung in Abschnitt 5 entsprechend angepasst.*

*Änderungen gegenüber Version 1.2: Umsetzungsstand nachgeführt — Finanzverwaltung (3.8) inkl. Abrechnungsmodi umgesetzt, Kommunikation (3.6) teilweise umgesetzt (E-Mail-Benachrichtigungen und WhatsApp-Teilen), Audio-Player mit Übungsfunktionen (3.12) umgesetzt; Rollenmodell an die tatsächliche Umsetzung angepasst (Finanzadmin ist keine Rolle, sondern eine rollenunabhängige Kennzeichnung, Abschnitt 2); Coverbild-Übernahme aus Datei-Metadaten präzisiert (3.3); neuer Abschnitt 2.1 zu abschaltbaren Modulen; Grenzen der Streaming-Einbettung dokumentiert (3.12).*

*Änderungen gegenüber Version 1.3: Übungsmodus (3.12) erweitert — Loop-Bereich per Ziehen mit Maus/Finger direkt in der Wellenform markierbar (zusätzlich zu den bestehenden Buttons), Zeit-/Restzeitanzeige inkl. Millisekunden, automatische Tempoerkennung (BPM) inkl. Live-Anpassung bei Tempoänderung sowie auf Knopfdruck ausgelöste Tonart-Erkennung mit Übernahme-Rückfrage bei Abweichung von der hinterlegten Tonart; Tonart-Erkennung als eigener, granularer Unterschalter in Abschnitt 2.1 ergänzt.*

*Änderungen gegenüber Version 1.4: Schutz vor Brute-Force-Login-Versuchen ergänzt (Abschnitt 4) — Konten werden nach 5 fehlgeschlagenen Loginversuchen für 2 Tage automatisch gesperrt, als Vorbereitung darauf, den Server künftig auch aus dem Internet erreichbar zu machen.*

*Änderungen gegenüber Version 1.5: Mehrsprachigkeit (Abschnitt 4) umgesetzt — Deutsch und Englisch, umschaltbar über einen Sprachwähler im Kopfbereich, dauerhaft im Benutzerprofil hinterlegt; vor dem Login wird die Sprache aus den Browser-Einstellungen erkannt. Architektur ist auf weitere Sprachen erweiterbar.*

*Änderungen gegenüber Version 1.6: Veranstaltungsorte (3.5) als eigenständiges, abschaltbares Modul umgesetzt — bandweiter Ortskatalog mit Kartendarstellung (OpenStreetMap/Leaflet, Straßenkarte und Satellitenbild umschaltbar), Adress-Geokodierung sowie Punktsetzung direkt auf der Karte inklusive automatischer Rückwärts-Geokodierung, Datei-Upload je Ort und ein einziges, im Terminformular kombiniertes Ortsfeld (Freitext, Verknüpfung oder Neuanlage); neuer Unterschalter in Abschnitt 2.1. Gig-spezifische Detailinformationen und Statusverfolgung waren zu diesem Zeitpunkt demgegenüber noch nicht umgesetzt (siehe Änderungen gegenüber Version 1.13).*

*Änderungen gegenüber Version 1.7: Umsetzungsstand des Anlageassistenten (3.3) nachgeführt und korrigiert — die zuvor als „geplant" beschriebene URL-basierte Erfassung (Spotify-/YouTube-Link) wurde nicht so umgesetzt; tatsächlich umgesetzt ist stattdessen eine ID3-/Vorbis-Tag-Vorschau aus einer ausgewählten Audiodatei (Titel, Interpret, Genre, Album, Jahr, BPM, Cover) sowie eine ergänzende Online-Recherche auf Knopfdruck anhand von Titel/Interpret (MusicBrainz primär, Discogs-Fallback, Spotify-Link), beide mit stillem Degradieren bei fehlender Konfiguration.*

*Änderungen gegenüber Version 1.8: ID3-/Vorbis-Tag-Vorschau (3.3) um Spieldauer ergänzt; im Übungsmodus erkanntes Grundtempo (3.12) lässt sich analog zur Tonart-Erkennung nach Bestätigung in die Songdaten übernehmen. Größere Erweiterung: Dateien, Setlisten und Packlisten lassen sich jetzt mit mehreren Objekten bzw. Terminen gleichzeitig verknüpfen statt wie zuvor mit höchstens einem (3.4, 3.7, 3.9) — bei Setlisten/Packlisten bleibt die Song- bzw. Eintragsliste dabei geteilt, während Abhak-Status, Zuständigkeit und persönliche Hinweise je Termin getrennt geführt werden; für bereits vergangene Termine wird die Liste beim nächsten Änderungsversuch automatisch als historischer Stand eingefroren, damit spätere Bearbeitungen die Dokumentation vergangener Auftritte/Proben nicht verfälschen.*

*Änderungen gegenüber Version 1.9: Setlisten-Verwaltung (3.4) um weitere Eintragsarten ergänzt — manuelle Einträge (z. B. Umbaupausen) können optional eine Dauer erhalten und lassen sich einzeln von der fortlaufenden Nummerierung ausnehmen, ohne dass dabei eine Nummer übersprungen wird; neu hinzugekommen sind zudem bandweit sichtbare, kursiv dargestellte Kommentarzeilen sowie unnummerierte Abschnittstrenner mit optionaler Beschriftung zur Gliederung der Setlist.*

*Änderungen gegenüber Version 1.10: Bühnen-Hinweis-Icons (3.3, 3.4) deutlich erweitert — Umstimmen, Instrumentwechsel, Programmwechsel und freier Hinweis um Equipment-Verknüpfung, Kapo, Klick, Loop-Pedal, Backing Vocal, Solo, Einzähler und In-Ear ergänzt; jeder Hinweistyp lässt sich seitdem je Eintrag beliebig oft anwenden statt nur einmal. Equipment-Katalogeinträge (3.9) können seitdem mit einem Icon und einer frei wählbaren Farbe versehen werden; der Instrumentwechsel-Hinweis verknüpft direkt auf einen solchen Katalogeintrag statt auf Freitext, wählbar je Setlist zwischen kleiner Darstellung im Hinweis-Badge, großer Darstellung neben Tonart/BPM oder keiner Darstellung. Neu hinzugekommen sind zudem technische Hinweise (für FOH/Licht/Technik) auf Song-, Setlist- und Setlist-Eintrags-Ebene sowie ein eigener, kompakt gesetzter tabellarischer Druckexport dafür (3.4). Außerdem: Self-Service-Passwort-Reset per E-Mail-Link (Abschnitt 4), der bestehende Admin-Reset bleibt unverändert bestehen und funktioniert weiterhin auch ohne konfigurierten Mailserver; Mehrsprachigkeit (Abschnitt 4) um Französisch, Schwedisch sowie ein augenzwinkerndes Saarländisch als Spaß-Variante erweitert.*

*Änderungen gegenüber Version 1.11: Exportmöglichkeit der eigenen Daten (Abschnitt 4) umgesetzt — über „Mein Profil" lässt sich jederzeit ein vollständiger, strukturierter JSON-Export aller personenbezogenen Daten des eigenen Kontos herunterladen. Neuer Abschnitt 6 „Datenschutz und DSGVO" ergänzt: ordnet Verantwortlichkeit (selbstgehostete Software, Betreiber ist die verantwortliche Stelle, nicht die Software), Serverstandort/internationale Datenübermittlung außerhalb der EU/EWR sowie den Umsetzungsstand der Betroffenenrechte (Auskunft/Portabilität umgesetzt, Berichtigung umgesetzt, Löschung/Widerspruch teilweise) ein.*

*Änderungen gegenüber Version 1.12: Selbstbediente Konto-Löschung umgesetzt (Abschnitt 6.3) — über „Mein Profil" kann jede Person ihr Konto zweifach bestätigt (E-Mail-Adresse + aktuelles Passwort) und mit deutlicher Warnung vor der Unwiderruflichkeit endgültig löschen. Persönliche Daten werden vollständig entfernt; bandweit geteilte Objekte, an denen die Person nur als Ersteller:in/Hochladende beteiligt war (Termine, Songvorschläge, Finanzeinträge, hochgeladene Dateien, Einladungen), bleiben demgegenüber funktionsfähig erhalten, jedoch ohne jeden Hinweis auf die gelöschte Person. Verweigert wird die Löschung, solange die Person in einer Band die einzige Administratorperson ist. Betroffenenrecht "Löschung" damit von "teilweise" auf "umgesetzt" aktualisiert.*

*Änderungen gegenüber Version 1.14: Song- und Setlisten-Bereich ausgebaut. Songbibliothek (3.3): neues Metadatenfeld „Lead-Gesang/Besetzung"; Suchfeld und Sortierung (Titel/Tempo/Tonart/zuletzt hinzugefügt). Anlageassistent (3.3): Online-Recherche fragt MusicBrainz, Discogs und Spotify jetzt parallel ab und zeigt alle Treffer gebündelt als auswählbare Liste mit Quelle und Cover-Vorschau; die Auswahl ersetzt vorhandene Werte (statt nur leere Felder zu füllen), das Cover ist separat wählbar. Neues abschaltbares Modul „Proben-Tracking" (2.1, 3.3): je Probentermin festhalten, welche Songs geübt wurden (explizit und/oder aus verknüpften Setlisten abgeleitet), mit Historie auf der Song-Detailseite. Setlisten (3.4): Segue-/Medley-Marker mit zusammenhängender Blockdarstellung; Klartext-Export in die Zwischenablage; nachträgliches Synchronisieren der persönlichen Eintrags-Hinweise aus der Song-Notiz (einzeln und gesammelt); Song-Dokumente direkt aus dem Setlist-Eintrag erreichbar. Als geplante Erweiterung notiert: Export einer Setlist als Spotify-Playlist (3.4).*

*Änderungen gegenüber Version 1.15: Übungsmodus (3.12) deutlich ausgebaut — benannte Übungsabschnitte (Loops) lassen sich je Song speichern, bandweit teilen und per Klick wieder aufrufen; eine zum Song synchronisierte Klick-Spur (Grundtempo aus erkanntem/hinterlegtem BPM, automatisch erkannte Downbeat-Phase, manuell feinjustier- und am Song speicherbarer Versatz, Betonung auf Zählzeit 1 aus der Taktart); ein Einzähler mit am Song hinterlegter Schlagzahl (Standard: Taktart-Zähler) vor dem Start und vor jeder Loop-Wiederholung; sowie eine automatische „Tempo-Treppe", die das Tempo je Loop-Durchlauf stufenweise bis zu einem Zielwert anhebt. Zwei neue Song-Stammdatenfelder dafür (Einzähler-Schläge, Klick-Versatz), auch direkt aus dem Übungsmodus setzbar. Übersicht (3.1): personalisierte Karte „Aktion erforderlich" (offene Verfügbarkeits-Rückmeldungen, offene Abstimmungen, Songs ohne Tonart/Tempo), Termin-Karten mit Relativdatum, verknüpfter Setlist und Zusagestatus-Kennzeichnung. Songbibliothek (3.3): Sortierrichtung je Kriterium umkehrbar. Setlisten (3.4): segued Einträge werden als umrahmter Block dargestellt, der Kopieren-Button steht bei Teilen/Drucken.*

*Änderungen gegenüber Version 1.16: Band-Backup & -Restore (3.11) ergänzt — Band-Admins können ein vollständiges Backup einer Band (alle Datensätze und hochgeladenen Dateien) als Zip-Archiv herunterladen und später wieder hochladen; das Wiederherstellen legt dabei immer eine neue Band an (nie ein Überschreiben einer bestehenden), wahlweise auf demselben oder einem anderen Server — dient damit sowohl dem Server-Umzug als auch dem Zurückholen eines früheren Stands als Kopie. Noch existierende Mitgliedschaften werden mit ihrer ursprünglichen Rolle übernommen, Datensätze mit Bezug zu nicht mehr vorhandenen Konten ausgelassen (mit Zusammenfassung nach dem Import).*

*Änderungen gegenüber Version 1.13: Gig-spezifische Detailinformationen und Statusverfolgung (3.5) umgesetzt — bislang als Ausbaustufe markiert, jetzt vollständig verfügbar: Ankunfts-/Soundcheck-Zeit, technische Anforderungen sowie ein Gig-Status (Anfrage/Bestätigt/Abgesagt/Erledigt) je Auftritt; dazu eine strukturierte Besetzung auf Basis eines band-weiten, in den Bandeinstellungen gepflegten Rollen-Katalogs (optional mit üblicher Person je Rolle), der beim Anlegen eines Auftritts als Startpunkt übernommen wird und dort unabhängig vom Katalog frei änderbar ist (Rollen hinzufügen/entfernen/umbenennen, Zuweisung an ein Mitglied oder Freitext für Aushilfen). Der Abrechnungsstatus wird bewusst nicht als weiterer manueller Status gepflegt, sondern aus den bereits vorhandenen Gagen-/Kostenanteil-Bestätigungen der Finanzverwaltung (3.8) abgeleitet.*

*Änderungen gegenüber Version 1.17: Bandinterner Chat (3.6) umgesetzt — neues, standardmäßig deaktiviertes Modul mit genau einem Gruppenchat je Band (kein Anlegen weiterer Gruppen, kein bandübergreifender Chat) sowie privaten 1:1-Nachrichten zwischen einzelnen Mitgliedern, jeweils strikt auf die jeweilige Band begrenzt; Gäste können wie reguläre Mitglieder teilnehmen. Live-Aktualisierung per Polling (keine WebSocket-/SSE-Infrastruktur), Ungelesen-Kennzeichnung am Chat-Reiter für Gruppenchat und Direktnachrichten gemeinsam. Die frühere, unspezifischere Beschreibung „bandweit sowie in themen- oder terminbezogenen Gruppen" in 3.6 ist damit überholt und entsprechend präzisiert; Chat-Inhalte sind Teil des Band-Backups (3.11).*

*Änderungen gegenüber Version 1.18: Terminumfragen (Terminfindung, 3.6) umgesetzt — neues, standardmäßig deaktiviertes Modul (Abschnitt 2.1): mehrere Terminoptionen zur Abstimmung stellen, je Option mit Zusage/Vielleicht/Absage antworten, Auswertung als Matrix mit hervorgehobener bester Option und Kennzeichnung von Abwesenheiten, Festlegen einer Option als regulärer Termin (Antworten werden als Verfügbarkeit übernommen). Das Anlegen von Terminen läuft dafür über denselben Baustein wie das Terminformular. Allgemeine Umfragen (z. B. zur Repertoire-Auswahl) sind weiterhin offen.*

*Änderungen gegenüber Version 1.19: Server-Administration ergänzt (Abschnitt 2.2) — serverweite Rolle Server-Admin unabhängig von den Band-Rollen, Steuerung der Band-Erstellung, Kontenverwaltung, Übersicht aller Bands ohne Einblick in deren Inhalte, Server-Backups und Update-Prüfung mit Versionshinweisen. Rechte-Matrix für Mitglieder und Gäste (Abschnitt 2) umgesetzt: Band-Admins legen je Bereich und Rolle fest, was angesehen, mitgestaltet oder bearbeitet werden darf. Gäste sind damit nicht mehr nur zeitlich, sondern auch inhaltlich steuerbar (pro Rolle, nicht pro Termin oder Setlist). Eigene Abwesenheiten (3.2) sind nachträglich bearbeitbar. Die Update-Prüfung ist in 6.2 als ausgehende Verbindung eingeordnet.*

## 1. Zweck und Zielgruppe

Die Anwendung ist ein webbasierter Dienst, der Bands und anderen Musikgruppen (Chöre, Orchester, DJ-Kollektive, Ensembles) hilft, ihren organisatorischen Alltag an einem zentralen Ort zu bündeln: Termine, Verfügbarkeiten, Repertoire, Setlisten, Kommunikation, Dateien, Finanzen und Equipment. Ziel ist es, die heute oft über E-Mail, Messenger-Gruppen, Tabellen und Papier verstreute Organisation in ein einziges, gemeinsam genutztes System zu überführen.

Primäre Nutzergruppen:

- Bandmitglieder (Musiker:innen), die Termine, Songs und Setlisten einsehen und daran mitwirken
- Bandadministration (z. B. Bandleitung, Management), die Termine, Finanzen und Mitgliederrechte verwaltet
- Gäste/Aushilfen (Subs, Crew, Techniker), die zeitlich begrenzten oder eingeschränkten Zugriff benötigen

Die Spezifikation beschreibt den fachlichen Funktionsumfang der Anwendung, gegliedert in Module. Sie beruht auf einer Analyse marktüblicher Funktionen vergleichbarer Werkzeuge, ist jedoch bewusst anbieterneutral formuliert und als eigenständige Grundlage für die Konzeption der App zu verstehen.

## 2. Nutzerrollen und Rechte

- **Mehrere Bands pro Konto**: Ein Benutzerkonto kann Mitglied in mehreren Bands/Gruppen sein und zwischen diesen wechseln.
- **Rollenmodell** pro Band, mindestens:
  - Administrator (volle Rechte inkl. Mitglieder- und Rollenverwaltung)
  - Mitglied (Standardrechte: einsehen, mitwirken, eigene Verfügbarkeit pflegen; im Detail über die Rechte-Matrix einstellbar)
  - Gast/Aushilfe (zeitlich befristeter Zugriff über ein „Zugriff bis"-Datum; standardmäßig nur ansehen, im Detail über die Rechte-Matrix einstellbar)
- **Rechte-Matrix für Mitglieder und Gäste**: Band-Admins legen in den Band-Einstellungen je Bereich fest, was die Rolle Mitglied und die Rolle Gast dürfen — Termine & Terminumfragen, Besetzung, Songs, Setlisten, Equipment & Packlisten, Orte und Dateien jeweils *Ansehen*, *Mitwirken* (Neues anlegen und Eigenes bearbeiten, wo der Urheber festgehalten wird) oder *Bearbeiten*. Dazu kommen der Schalter „Eigenes Equipment anlegen" und für Mitglieder die Sicht auf die Finanzen (nur eigene Gagen oder Gesamtübersicht lesend); Gäste sehen keine Finanzen. Vorlagen: „Standard (wie bisher)", „Eingeschränkt" und „Gäste: nur ansehen". Der Standard entspricht dem Verhalten vor Einführung der Matrix. Unabhängig von der Matrix bleiben Mitgliedern immer erlaubt: Zu- und Absagen, eigene Abwesenheiten, Songvorschläge und Abstimmungen, persönliche Notizen und Übungsschleifen, private Song-Dateien und das Abhaken von Packlisten. Administrator:innen und Finanzadmin:innen sind nicht betroffen; Songs freigeben oder löschen, Mitgliederverwaltung und Band-Einstellungen bleiben der Administration vorbehalten. Die Rechte gelten pro Rolle, nicht pro Person.
- **Finanzberechtigung** als eigenständige, von der Rolle unabhängige Kennzeichnung: Beliebig viele Personen einer Band können als Finanzadmin:in markiert werden, zusätzlich zu ihrer Rolle. Dadurch kann dieselbe Person gleichzeitig Administrator:in und Finanzadmin:in sein (Personalunion) und die Finanzverantwortung auf mehrere Personen verteilt werden. Finanzadmin:innen sehen als Einzige die vollständige Finanzübersicht und erhalten zusätzlich admin-gleiche Rechte bei Songs, Equipment, Dateien und Terminen — ausdrücklich jedoch keinen Zugriff auf Mitgliederverwaltung oder die Verwaltung der Band-Funktionen.
- **Einladungssystem** per E-Mail/Link mit Bestätigung, um neue Mitglieder oder Gäste hinzuzufügen.
- Granulare Sichtbarkeitseinstellungen für einzelne Bereiche (z. B. Finanzen nur für Administration sichtbar).
- **Persönliches Benutzerprofil**: eigener Anzeigename, E-Mail-Adresse und Profilbild (Avatar-Upload), kontobezogen und unabhängig von der jeweiligen Bandzugehörigkeit.
- **Server-Admin** als serverweite Rolle oberhalb der Bands, siehe 2.2.

### 2.1 Abschaltbare Module

Nicht jede Gruppe benötigt jeden Funktionsbereich. Umfangreichere Module lassen sich deshalb je Band von der Administration ein- und ausschalten, damit die Oberfläche auf das tatsächlich Genutzte beschränkt bleibt:

| Modul | Standard | Hinweis |
|---|---|---|
| Equipment | ein | — |
| Packlisten | ein | benötigt Equipment; ohne dieses nicht aktivierbar |
| Finanzen | aus | beim Aktivieren wird die aktivierende Person automatisch Finanzadmin:in, sofern die Band noch keine hat |
| Kommunikation | aus | E-Mail-Versand erfordert zusätzlich einen konfigurierten Mailserver |
| Medienplayer | aus | steuert nur die Wiedergabe-Oberfläche; Dateien und Links bleiben unabhängig davon nutzbar |
| davon: Tonart-Erkennung | ein | granularer Unterschalter, nur wirksam bei aktiviertem Medienplayer |
| Orte | aus | ohne aktiviertes Modul bleibt im Terminformular nur das bisherige Freitext-Ortsfeld erhalten |
| Proben-Tracking | aus | zeichnet je Probentermin die geübten Songs auf (siehe 3.3) |
| Terminumfragen | aus | Terminvorschläge zur Abstimmung stellen; Einstieg über den Kalender (siehe 3.6) |

Leitprinzip: Ein ausgeschaltetes Modul verschwindet aus der Navigation, **löscht aber keine Daten**. Bereits erfasste Inhalte und persönliche Einstellungen bleiben erhalten und stehen unverändert wieder zur Verfügung, sobald das Modul erneut eingeschaltet wird. Einzige bewusste Ausnahme ist die Freigabe öffentlicher Datei-Links (3.7): Da sie als Sicherheitsschranke wirkt, sperrt ihre Deaktivierung auch bereits bestehende Links.

### 2.2 Server-Administration

Über den Bands steht die serverweite Rolle **Server-Admin**, unabhängig von den Band-Rollen. Bei bestehenden Installationen wird beim Update das älteste Konto automatisch Server-Admin, bei einer Neuinstallation das erste registrierte Konto. Der letzte Server-Admin kann weder entzogen werden noch sein Konto löschen. Server-Admins erreichen über ein Schild-Symbol im Kopfbereich den Bereich `/admin` mit vier Reitern:

- **Einstellungen & Konten**: Festlegen, wer neue Bands anlegen oder aus einem Backup wiederherstellen darf — nur Server-Admins, ausgewählte Personen (Berechtigung je Konto) oder alle (bisheriges Verhalten, Standard bei bestehenden Installationen). Liste aller Konten mit Bandanzahl; weitere Server-Admins ernennen.
- **Bands**: alle Bands des Servers mit Mitgliederzahl, Erstellungsdatum, Speicherverbrauch und Band-Admins. Band-Inhalte bleiben verborgen, außer der Server-Admin ist selbst Mitglied. Aktionen: Band-Backup herunterladen, Nachricht per E-Mail an die Band-Admins, Band löschen (mit Eingabe des Bandnamens, Passwortbestätigung und automatischem Backup vorab).
- **Backups**: vollständiges Server-Backup (Datenbank und alle Dateien, ohne `.env`) erstellen, hochladen, herunterladen und löschen; einzelne Bands aus einem Band-Backup als neue Band wiederherstellen; ein vollständiges Server-Restore wird mit Passwort bestätigt und beim nächsten Container-Neustart nach einem Sicherheits-Backup eingespielt.
- **Updates**: Vergleich der installierten Version mit den Releases auf GitHub samt Versionshinweisen. Vor der Update-Anleitung (`docker compose pull` / `up -d`) wird ein Server-Backup angeboten; überspringen nur mit ausdrücklicher Bestätigung. Automatische Prüfung höchstens alle 12 Stunden beim Öffnen der Server-Administration, abschaltbar; ein Punkt am Schild-Symbol weist auf ein verfügbares Update hin. Das Update selbst führt die Anwendung bewusst nicht aus, weil der Container dafür Zugriff auf Docker bräuchte.

## 3. Kernmodule

### 3.1 Terminplanung und Kalender

- Gemeinsamer Bandkalender mit allen Terminarten (Proben, Auftritte, Meetings, private Abwesenheiten).
- Anlegen einzelner Termine sowie Terminserien (z. B. wöchentliche Probe).
- Termindetails: Datum/Zeit, Ort (Freitext oder Verknüpfung zu einem katalogisierten Veranstaltungsort samt Kartenvorschau, siehe 3.5), Beschreibung, beteiligte Mitglieder, angehängte Dateien, verknüpfte Setlist.
- Vorbelegter Teilnehmerkreis je Terminart: Proben und Auftritte schlagen standardmäßig alle Bandmitglieder als Teilnehmende vor, Meetings und sonstige Termine standardmäßig nur die erstellende Person; der Teilnehmerkreis lässt sich im Termin-Formular individuell anpassen.
- Monats-, Jahres- und Listenansicht der Termine.
- Synchronisation mit externen Kalendern (Google, Apple, Outlook) sowie Abonnement per iCal/ICS-Feed.
- Export von Terminen (z. B. als Tabelle) für Berichte oder Druck.

### 3.2 Verfügbarkeitsmanagement

- Verfügbarkeitsabfragen zu einzelnen Terminen mit Statusoptionen (z. B. Zusage / Absage / Vielleicht).
- Eintragen längerfristiger persönlicher Abwesenheiten (Urlaub, Sperrzeiten) unabhängig von konkreten Terminen; eigene Abwesenheiten lassen sich nachträglich bearbeiten (Zeitraum und Grund).
- Übersicht/„Matrix", die Verfügbarkeiten aller Mitglieder gemeinsam darstellt, um Terminfindung zu erleichtern.
- Automatische Erkennung von Terminüberschneidungen mit bereits eingetragenen Abwesenheiten.
- Erinnerungen und Fristen für ausstehende Rückmeldungen.
- Automatische Benachrichtigung bei Änderungen von Verfügbarkeiten oder Terminen.

### 3.3 Song- und Repertoireverwaltung

- Zentrale, bandweit geteilte Songbibliothek mit Metadaten: Titel, Tonart, Tempo (BPM), Taktart, Dauer, Genre, Lead-Gesang/Besetzung (Freitext), Album und Erscheinungsjahr sowie optionalem Coverbild. Für den Übungsmodus (3.12) zusätzlich: Einzähler-Schläge und Klick-Versatz (beide optional, auch direkt aus dem Übungsmodus setzbar). Die Bibliotheksübersicht bietet ein Suchfeld (Titel/Interpret/Genre/Album) und eine Sortierung (Titel, Tempo, Tonart, zuletzt hinzugefügt) mit umkehrbarer Richtung; Sortierwahl und -richtung werden je Browser gemerkt.
- **Anlageassistent (beim Neuanlegen und beim Bearbeiten eines Songs):**
  - ID3-/Vorbis-Tag-Vorschau: Wird beim Anlegen eine Audiodatei ausgewählt (auch vor dem eigentlichen Hochladen), werden Titel, Interpret, Genre, Album, Erscheinungsjahr, BPM und Spieldauer aus den Datei-Metadaten ausgelesen und tragen sich automatisch in noch leere Formularfelder ein; bereits ausgefüllte Felder werden nicht überschrieben. Ein eingebettetes Coverbild (ID3v2 bei MP3, entsprechende Felder bei M4A/OGG/FLAC) wird ebenso übernommen, sofern noch keines hinterlegt ist. Das Coverbild gehört zu den Song-Stammdaten und wird unabhängig davon angezeigt, ob der Medienplayer (3.12) aktiviert ist.
  - Online-Recherche auf Knopfdruck: Titel und optional Interpret (aus den bereits erfassten oder per ID3 vorbefüllten Feldern) werden gegen MusicBrainz, Discogs und Spotify **parallel** abgefragt. Alle Treffer werden gebündelt als eine Auswahlliste angezeigt, je Eintrag mit Quelle, Metadaten (Interpret, Album, Jahr, Genre) und einer serverseitig nachgeladenen Cover-Vorschau. Die Auswahl eines Treffers **ersetzt** Titel/Interpret/Album/Jahr/Genre (Felder, die der Treffer nicht mitbringt, bleiben unangetastet) und übernimmt dessen Cover; ein Spotify-Treffer hinterlegt zusätzlich den Track-Link als externen Link. Das Cover ist über eine separate Cover-Leiste unabhängig von der Metadaten-Zeile wählbar. Weil die Übernahme vorhandene Werte ersetzt, dient der Assistent auch zum nachträglichen Bearbeiten. Sämtliche Angaben bleiben vollständig manuell erfassbar bzw. änderbar; ein Cover lässt sich auf der Bearbeiten-Seite jederzeit manuell setzen oder ersetzen.
  - Alle drei Online-Quellen sind einzeln optional konfigurierbar (Zugangsdaten je Instanz in den Umgebungsvariablen) und degradieren bei fehlender Konfiguration oder einem Fehler still, ohne die manuelle Song-Erfassung oder die ID3-Vorschau zu blockieren.
- Persönliche Notizen einzelner Mitglieder je Song (z. B. eigene Spielhinweise), getrennt von bandweiten Informationen. Diese persönliche Notiz kann zusätzlich eine kurze Bühnennotiz, eine Farbe sowie beliebig oft anwendbare Bühnen-Hinweis-Icons enthalten (vollständige Liste und Equipment-Verknüpfung siehe 3.4), die als Vorgabewert übernommen werden, sobald der Song einer Setlist hinzugefügt wird.
- Optionaler, bandweit sichtbarer technischer Hinweis (für FOH/Licht/Technik) je Song, unabhängig von der persönlichen Notiz — erscheint im technischen Ablaufplan-Ausdruck der Setlist (siehe 3.4).
- **Song-Dokumente je Song:**
  - Audiodateien mit integriertem Player zur direkten Wiedergabe in der App (z. B. Referenzaufnahmen, Proberaum-Mitschnitte); geplante Erweiterungen des Players (Streaming-Wiedergabe, Übungsfunktionen) siehe Abschnitt 3.12.
  - Songtexte inklusive Online-Suche zum Auffinden von Texten sowie Speicherung/Export als PDF.
  - Tabulaturen/Noten inklusive Verwaltung gängiger Dateiformate (z. B. Guitar-Pro-Dateien) sowie klassischer Notenblätter/Leadsheets als PDF.
  - Je Datei einstellbare Sichtbarkeit: nur für die hochladende Person oder für die gesamte Band.
- Verknüpfung von Songs mit externen Musikdiensten (z. B. Verlinkung zu Streaming-Plattformen) als Referenz.
- Songvorschläge und Abstimmung: Mitglieder können neue Songs im Status „vorgeschlagen" einstellen; alle Mitglieder können per Daumen-hoch/-runter-Stimme mit optionalem, namentlich sichtbarem Kommentar (kein anonymes Voting, vgl. Abschnitt 5) darüber abstimmen. Stimmt die gesamte Band einstimmig gegen einen Vorschlag, wird dieser automatisch archiviert/abgelehnt.
- Statusverfolgung pro Song entlang des Lebenszyklus „vorgeschlagen" → „neu" → „in Erarbeitung" → „bühnenreif" → „im aktiven Repertoire" → „archiviert".
- **Proben-Tracking** (je Band abschaltbares Modul, Abschnitt 2.1, Standard aus): Auf jedem Termin vom Typ „Probe" lässt sich festhalten, welche Songs geübt wurden – einzeln aus der Bibliothek zugeordnet (optional mit kurzer Fortschrittsnotiz) und/oder automatisch aus Setlisten übernommen, die mit dem Probentermin verknüpft sind (aus Setlist abgeleitete Einträge sind als solche gekennzeichnet). Die Song-Detailseite zeigt daraus eine chronologische Historie „Geübt bei …". Wird das Modul abgeschaltet, verschwinden die Bereiche, ohne dass Daten gelöscht werden.

### 3.4 Setlisten-Verwaltung

- Erstellung von Setlisten per Drag-and-Drop aus der Songbibliothek oder aus zuvor gespeicherten Setlisten heraus.
- Mehrere Setlisten pro Termin/Auftritt möglich (z. B. Alternativversionen, mehrere Sets an einem Abend) — ebenso lässt sich dieselbe Setlist mit mehreren Terminen verknüpfen, etwa für ein wiederkehrendes Set.
- Automatisierte bzw. regelbasierte Vorschläge zur Zusammenstellung (z. B. nach Kriterien wie Instrumentenwechsel, Tempo- oder Stimmungsverlauf) als Unterstützung, nicht als Ersatz für manuelle Bearbeitung.
- Anzeige der geschätzten Gesamtspieldauer einer Setlist als Summe der hinterlegten Songdauern.
- Persönliche Kennzeichnung einzelner Setlist-Einträge je Mitglied: individuelle Farbe, kurze Notiz sowie Bühnen-Hinweis-Icons — Umstimmen, Instrumentwechsel (wahlweise direkt mit einem Equipment-Katalogeintrag der Kategorie „Instrumente" verknüpft statt Freitext, siehe 3.9), Equipment (dieselbe Verknüpfung für sonstiges Equipment wie PA, Amps/Pedalboard, Zubehör), Programmwechsel mit Programmnummer, Kapo, Klick, Loop-Pedal, Backing Vocal, Solo, Einzähler, In-Ear sowie freier Hinweis. Jeder Hinweistyp lässt sich je Eintrag beliebig oft anwenden (z. B. zwei Instrumentwechsel innerhalb eines Songs). Nur für das jeweilige Mitglied sichtbar und unabhängig von den bandweiten Songdaten. Trägt der verknüpfte Equipment-Katalogeintrag ein Icon und eine Farbe, lässt sich je Setlist wählen, ob dieses Icon klein im Hinweis-Badge, groß neben Tonart/BPM oder gar nicht dargestellt wird. Diese Farb-, Notiz- und Icon-Vorgaben werden beim Hinzufügen eines Songs aus dessen persönlicher Song-Notiz übernommen; sie lassen sich je Eintrag oder gesammelt für die ganze Setlist nachträglich erneut mit der (ggf. inzwischen geänderten) Song-Notiz synchronisieren (überschreibt die bisherigen Werte des Eintrags).
- **Segue-/Medley-Marker:** Ein Eintrag lässt sich als „Übergang ohne Pause zum nächsten Eintrag" markieren. Aufeinanderfolgende so markierte Einträge werden in Bearbeitungsansicht, Druck und Text-Export als zusammenhängender Block dargestellt; die fortlaufende Nummerierung bleibt davon unberührt.
- Persönliche, freitextliche Anmerkung je Mitglied zur gesamten Setlist, unabhängig von den einzelnen Einträgen.
- Bandweit sichtbarer technischer Hinweis (für FOH/Licht/Technik) auf Ebene der gesamten Setlist sowie je einzelnem Setlist-Eintrag, ergänzend zum technischen Hinweis auf Songebene (siehe 3.3) — auf Eintrags-Ebene editier- und ergänzbar wie die persönlichen Hinweise.
- PDF-/Druckexport der Setlist in konfigurierbaren Layouts: für die Bühne (personalisiert, berücksichtigt die individuellen Farb-, Notiz- und Hinweis-Icon-Einstellungen des jeweiligen Mitglieds, inkl. großer Equipment-Icon-Darstellung falls so gewählt) sowie als eigene, kompakt gesetzte tabellarische Ansicht für Technik/FOH/Licht mit den zusammengeführten technischen Hinweisen aus Song-, Setlist- und Eintrags-Ebene. Zusätzlich ein Klartext-Export der Songliste in die Zwischenablage (zum schnellen Einfügen in Messenger o. ä.), neben dem bestehenden WhatsApp-Teilen-Button.
- Kopieren und Wiederverwenden bestehender Setlisten als Vorlage für neue Termine.
- *Geplante Erweiterung:* Export einer Setlist als Spotify-Playlist bzw. Anlegen einer solchen. Setzt eine Verbindung des jeweiligen Spotify-Kontos je Nutzer voraus (Authorization-Code-Flow) sowie ein Abgleichsschritt zwischen Setlist-Songs und Spotify-Tracks mit Bestätigung bei Mehrdeutigkeit — daher noch nicht umgesetzt.
- Neben Songs aus der Songbibliothek lassen sich weitere Eintragsarten einfügen: **manuelle Einträge** (Freitext-Titel, optional mit Dauer, z. B. „Pause – 15 Minuten“), **Kommentarzeilen** (bandweit sichtbarer Freitext, kursiv dargestellt, unabhängig von den personalisierten Einträgshinweisen) sowie **Abschnittstrenner** zur Gliederung (Trennlinie mit optionaler Beschriftung, z. B. „Teil 2“). Songs und manuelle Einträge werden fortlaufend durchnummeriert, Kommentare und Abschnittstrenner nie. Bei manuellen Einträgen lässt sich die Zählung je Eintrag gezielt abwählen (der Eintrag wird dann übersprungen, ohne dass die folgende Nummer eine Lücke aufweist).
- **Mehrfachverknüpfung mit Terminen:** Eine Setlist kann gleichzeitig mit mehreren Terminen verknüpft sein; die Songliste ist dabei geteilt (Änderungen wirken sich auf alle verknüpften Termine aus), während persönliche Hinweise/Notizen je nach im Termin-Auswähler gewähltem Termin getrennt geführt werden — voreingestellt auf den nächsten anstehenden verknüpften Termin. Wird ein verknüpfter Termin nachträglich zu einem vergangenen (bzw. war er es bereits bei der Verknüpfung), friert die App die Songliste beim nächsten Änderungsversuch automatisch als „wie gespielt"-Stand für diesen Termin ein; die eingefrorene Fassung bleibt danach unverändert sichtbar und druckbar, unabhängig von weiteren Änderungen an der (für zukünftige Termine weiterhin geteilten) Liste.
- Verknüpfung der Setlist mit den zugehörigen Song-Dokumenten: Im aufgeklappten Setlist-Eintrag sind die Dateien des Songs (Aufnahmen, Songtexte, Tabs/Noten – im Rahmen der jeweiligen Sichtbarkeit) direkt als Download verlinkt.

### 3.5 Veranstaltungsorte und Gigs

- Bandweiter Katalog wiederverwendbarer Veranstaltungsorte mit Name, Adresse, Ansprechpartner:in, Kontakt (Telefon/E-Mail), Website, Fassungsvermögen sowie Freitextfeldern für Bühne/Technik und Anfahrt/Parken.
- Kartendarstellung auf Basis von OpenStreetMap (Leaflet), umschaltbar zwischen Straßenkarte und Satellitenbild (Esri World Imagery, ohne zusätzlichen API-Schlüssel). Die Adresse kann eingegeben werden (automatische Geokodierung über Nominatim mit Trefferliste bei Mehrdeutigkeit) oder direkt auf der Karte gesetzt werden (Klick oder Ziehen des Markers, automatische Rückwärts-Geokodierung ins Adressfeld); die ermittelten Geokoordinaten werden zusätzlich als Text angezeigt.
- Datei-Upload je Veranstaltungsort (z. B. Buchungsunterlagen, Technical Rider, Bühnenpläne), analog zu Songs und Equipment.
- Verknüpfung mit Terminen: Im Terminformular steht ein einziges Ortsfeld zur Verfügung, das wahlweise Freitext, die Verknüpfung zu einem bestehenden Ort oder die Neuanlage eines Orts direkt beim Anlegen des Termins erlaubt. Ein verknüpfter Termin zeigt Ortsname, Adresse und eine kompakte Kartenvorschau.
- Als eigenständiges, je Band abschaltbares Modul nutzbar (Abschnitt 2.1); ohne aktiviertes Modul bleibt bei Terminen das bisherige Freitext-Ortsfeld erhalten.
- **Gig-Details:** Termine vom Typ „Auftritt" bieten zusätzliche Felder für Ankunfts- und Soundcheck-Zeit sowie technische Anforderungen (Freitext, unabhängig von den festen Bühnen/Technik-Angaben des Veranstaltungsorts). Ein Gig-Status (Anfrage, Bestätigt, Abgesagt, Erledigt) verfolgt den Ablauf von der Anfrage bis zum Auftritt selbst; der Abrechnungsstand wird nicht separat gepflegt, sondern automatisch aus den zum Termin verknüpften Gagen-/Kostenanteil-Bestätigungen der Finanzverwaltung abgeleitet (siehe Abschnitt 3.8).
- **Besetzung:** Band-weiter, in den Bandeinstellungen gepflegter Katalog typischer Rollen (z. B. Bass, Lead Guitar, Backing Vocals), optional je Rolle mit einer üblichen Person hinterlegt. Beim Anlegen eines Auftritts wird der Katalog als Startbesetzung in den Termin kopiert und ist dort unabhängig vom globalen Katalog frei änderbar — Rollen hinzufügen, umbenennen oder entfernen, Zuweisung an ein Bandmitglied oder als Freitext für Aushilfen/Deps; dieselbe Person kann dabei mehreren Rollen zugeordnet sein. Änderungen am globalen Katalog wirken sich nicht rückwirkend auf bereits angelegte Auftritte aus.

### 3.6 Kommunikation und Zusammenarbeit

- Kommentarfunktion an zentralen Objekten (Termine, Songs, Setlisten, Dateien), um Absprachen im Kontext zu führen.
- **Bandinterner Chat** (abschaltbares Modul, Standard aus): genau ein Gruppenchat je Band — es lassen sich bewusst keine weiteren Gruppen anlegen und es gibt keinen bandübergreifenden Chat — sowie private 1:1-Nachrichten zwischen einzelnen Mitgliedern, strikt auf die jeweilige Band begrenzt (zwei Personen mit mehreren gemeinsamen Bands haben je Band einen eigenen, getrennten Verlauf). Gäste können wie reguläre Mitglieder teilnehmen. Neue Nachrichten werden per Kurzintervall-Abfrage (Polling) nachgeladen statt per WebSocket/Server-Sent Events, mit einer Ungelesen-Kennzeichnung am Chat-Reiter für Gruppenchat und Direktnachrichten gemeinsam. Chat-Inhalte sind Teil des Band-Backups (3.11).
- **Terminumfragen** (Terminfindung; abschaltbares Modul, Standard aus, siehe Abschnitt 2.1): Mitglieder (außer Gästen) stellen 2 bis 20 Terminoptionen mit Beginn und Ende zur Abstimmung und legen dabei Titel, Terminart, Ort (Freitext oder Verknüpfung zu einem Ort des Orte-Moduls) und Beschreibung fest. Alle Mitglieder der Band — Gäste mit gültigem Zugang eingeschlossen — antworten je Option mit Zusage/Vielleicht/Absage; Antworten bleiben bis zum Abschluss änderbar. Die Auswertung zeigt eine Matrix aus Optionen und Mitgliedern mit Summen je Option und hebt die beste Option hervor (Zusage zählt doppelt, „Vielleicht" einfach, Absage nicht); Mitglieder, deren erfasste Abwesenheit eine Option überschneidet, sind dort gekennzeichnet. Die erstellende Person sowie Admins und Finanzadmins können eine Option als Termin festlegen: Daraus entsteht ein regulärer Termin (bei Auftritten mit der Besetzungsvorlage der Band) mit allen Mitgliedern als Teilnehmenden, die Antworten werden als Verfügbarkeit übernommen, und die Band wird wie bei jedem neuen Termin benachrichtigt. Alternativ lässt sich die Umfrage ohne Termin abschließen (und wieder öffnen) oder löschen; Terminoptionen sind nach dem Anlegen nicht mehr änderbar. Fehlende eigene Antworten bei offenen Umfragen zeigt ein Hinweispunkt am Kalender-Reiter sowie ein Zähler an der Umfragen-Schaltfläche; optional erfolgt eine E-Mail-Benachrichtigung „Neue Terminumfrage" (je Person konfigurierbar). Umfragen sind Teil des Band-Backups (3.11) und des Datenexports (Abschnitt 6). Allgemeine Umfragen zu anderen Entscheidungen (z. B. Repertoire-Auswahl) sind weiterhin nicht umgesetzt.
- Aufgaben-/To-Do-Listen mit Zuweisung an einzelne Mitglieder und Fälligkeitsdatum.
- Benachrichtigungen per E-Mail, konfigurierbar je Ereignistyp und Person (neuer Termin, Terminänderung/-absage, neuer Songvorschlag, neue Datei, eigene Gagen und Kostenanteile). Über eigene Aktionen wird bewusst nicht benachrichtigt; bei Rundmails stehen die Empfänger im BCC, damit keine Adressen offengelegt werden. Der Versand setzt einen konfigurierten Mailserver voraus — fehlt dieser, bleibt die Anwendung uneingeschränkt nutzbar und überspringt lediglich den Versand. Push-Benachrichtigungen sind bislang nicht umgesetzt.
- Möglichkeit, Inhalte (Termine, Songs, Dateien) gezielt per Link mit einzelnen Mitgliedern oder extern zu teilen, ergänzt um Teilen-Schaltflächen für WhatsApp bei Terminen und Setlisten (vorbefüllte Nachricht zum manuellen Versenden).
- Automatisch verschickte WhatsApp-Nachrichten sind bewusst nicht vorgesehen: Sie setzen zwingend ein WhatsApp-Business-Konto samt vorab genehmigter Nachrichtenvorlagen und laufender Kosten voraus. WhatsApp-Kanäle („Channels") bieten keine Programmierschnittstelle und lassen sich nicht automatisiert bespielen.

### 3.7 Dateiverwaltung

- Zentraler, bandbezogener Dateispeicher mit Kategorisierung (z. B. Noten, Verträge, Fotos, Aufnahmen, Sonstiges).
- Unterscheidung zwischen bandintern sichtbaren und öffentlich freigegebenen Dateien. Öffentlich freigegebene Dateien erhalten einen eindeutigen, nicht erratbaren Freigabelink, über den sie ohne Login abrufbar sind; bandintern sichtbare Dateien bleiben ausschließlich angemeldeten Mitgliedern vorbehalten.
- Verknüpfung von Dateien mit anderen Objekten (Songs, Termine, Veranstaltungsorte, Equipment) — auch mehrfach gleichzeitig, z. B. ein am Veranstaltungsort hinterlegter Technical Rider zusätzlich an einen konkreten Termin. Verknüpfungen lassen sich nachträglich über eine „Bestehende Datei verknüpfen"-Auswahl je Objekt ergänzen sowie einzeln wieder lösen, ohne die Datei selbst zu löschen.
- Kontingentbasierter Speicherplatz pro Band mit Übersicht der aktuellen Auslastung.

### 3.8 Finanzverwaltung

- Erfassung von Einnahmen (z. B. Gagen) und Ausgaben je Band bzw. je Termin/Gig.
- Individuelle Gagen-/Auszahlungsbeträge je Mitglied und Termin, mit hinterlegbaren Standardwerten je Person.
- Zwei wählbare Abrechnungsmodi je Band: **ohne Bandkonto** (Einnahmen werden vollständig auf Mitglieder verteilt, Ausgaben vollständig anteilig getragen — der Saldo der Band ist immer ausgeglichen) oder **mit Bandkonto**, das nicht verteilte Restbeträge als Bandkapital hält. Im Bandkonto-Modus sind zusätzlich direkte Auszahlungen an Mitglieder und Einzahlungen von Mitgliedern möglich; ein Wechsel zurück auf „ohne Bandkonto" ist erst möglich, wenn der Saldo ausgeglichen ist.
- Bestätigungspflicht je zugeordnetem Betrag durch die jeweils empfangende Seite: Auszahlungen bestätigt das Mitglied selbst, eingehende Zahlungen die Finanzadministration. Bis dahin gilt der Posten als offen und ist für beide Seiten als solcher sichtbar.
- Eingeschränkte Sichtbarkeit von Finanzdaten (z. B. nur für Finanz-Administration und direkt betroffene Mitglieder).
- Auswertungen/Berichte über Einnahmen- und Ausgabenverlauf (z. B. je Zeitraum, je Auftrittsart).
- Export von Finanzdaten für die Steuererklärung bzw. externe Buchhaltung (z. B. als Tabellendatei).

### 3.9 Equipment- und Packlistenverwaltung

- Katalog des Bandequipments mit Angabe von Besitzer:in bzw. Eigentum (Band oder Einzelperson) und Lagerort.
- Kategorisierung des Equipments (z. B. Instrumente, Instrumentenzubehör, Verstärker/Pedalboard, Bühnentechnik, PA, Monitoring, persönliches Equipment, Sonstiges).
- Optionales Icon aus einem kuratierten Katalog (Instrumente, PA-Technik, Verstärker/Pedale) sowie eine frei wählbare Farbe je Equipment-Eintrag — wird für die Verknüpfung mit den personalisierten Bühnen-Hinweisen in Setlisten genutzt (siehe 3.4).
- Von der Eigentumsfrage unabhängige, optionale Zuweisung einer verantwortlichen Person je Equipment-Eintrag; ist eine solche Person hinterlegt, wird sie beim Hinzufügen zu einer Packliste automatisch als Standard-Zuständige:r vorgeschlagen (sonst der/die Eigentümer:in).
- Verknüpfung von Dateien (z. B. Fotos, Anleitungen) mit einzelnen Equipment-Einträgen.
- Erstellung von Packlisten für einzelne Gigs oder Proben, inklusive Zuweisung an Mitglieder.
- Abhak-/Fortschrittsfunktion beim Packen, um Vollständigkeit vor der Abfahrt zu prüfen.
- **Mehrfachverknüpfung mit Terminen:** Eine Packliste kann gleichzeitig mit mehreren Terminen verknüpft sein; die Eintragsliste ist dabei geteilt, während Abhak-Status und Zuständigkeit je nach im Termin-Auswähler gewähltem Termin getrennt geführt werden — voreingestellt auf den nächsten anstehenden verknüpften Termin. Wie bei Setlisten (3.4) wird die Eintragsliste für bereits vergangene Termine beim nächsten Änderungsversuch automatisch als „wie gepackt"-Stand eingefroren.
- Export der Packliste (z. B. als PDF) zum Ausdrucken — bei vergangenen Terminen mit eingefrorenem Stand basierend auf der historischen statt der aktuellen Liste.

### 3.10 KI-gestützte Unterstützungsfunktionen

- **Setlist-Vorschläge:** automatisch generierte Vorschläge für eine Setlist auf Basis von Kriterien wie Auftrittsart, gewünschter Stimmung/Energiekurve und bisheriger Song-Historie, die manuell übernommen oder weiter angepasst werden können.
- **Hinweise zum Veranstaltungsort:** unterstützende Einschätzungen zu Veranstaltungsort und Publikum (z. B. auf Basis hinterlegter Informationen zu Ort/Zielgruppe) inklusive darauf abgestimmter Song- bzw. Setlist-Empfehlungen.

Beide Funktionen sind als unterstützende Zusatzfunktionen zu verstehen, die bestehende manuelle Bearbeitungsmöglichkeiten ergänzen, nicht ersetzen.

### 3.11 Bandprofil und Stammdaten

- Verwaltbares Bandprofil je Band mit Bandname, Genre, Kurzbeschreibung, Standort, Kontakt-E-Mail sowie Links zu Website und Social-Media-/Streaming-Profilen (z. B. Spotify, Instagram, Facebook).
- Bandbild (Upload) zusätzlich zum individuellen Profilbild je Benutzerkonto (siehe Abschnitt 2).
- Diese Stammdaten dienen aktuell der internen Organisation und Wiederverwendung (z. B. in Exporten und künftigen Kommunikationsfunktionen); eine öffentlich zugängliche Profilseite ist damit nicht verbunden (vgl. die entsprechende Abgrenzung in Abschnitt 5).
- **Backup & Restore:** Wer die Band verwalten darf (Abschnitt 2), kann jederzeit ein vollständiges Backup der Band als Zip-Archiv herunterladen — sämtliche Datensätze sowie alle hochgeladenen Dateien (Songdateien, Band-Dateien, Cover-/Bandbilder), nicht nur Metadaten. Das Archiv lässt sich später wieder hochladen und **legt dabei immer eine neue Band an** — die hochladende Person wird deren Administrator:in; eine bestehende Band wird dabei nie überschrieben oder ersetzt. Damit dient das Feature zwei Zwecken: Umzug einer Band auf eine andere Bandplaner-Instanz (z. B. Wechsel des Hosting-Anbieters) sowie das Zurückholen eines früheren Stands als neue Kopie (die bisherige Band bleibt unangetastet und kann bei Bedarf manuell entfernt werden). Mitgliedschaften werden beim Wiederherstellen für jede Person übernommen, deren Konto auf dem Zielserver noch existiert (mit ursprünglicher Rolle); Datensätze mit Bezug zu nicht mehr vorhandenen Konten (z. B. persönliche Notizen, Abstimmungen, Verfügbarkeiten, Finanz-Zuweisungen) werden ausgelassen — nach dem Import mit einer zusammenfassenden Übersicht angezeigt. Freigabe-Links öffentlicher Dateien erhalten beim Wiederherstellen neue Tokens, damit alte Links nicht versehentlich auf die neue Band mitwirken.

### 3.12 Medienplayer und Übungsfunktionen

- Integrierter Player für am Song hinterlegte Audiodateien, direkt innerhalb der App abspielbar. Ergänzend werden per URL verlinkte Streaming-Quellen (Spotify, YouTube) über den jeweils offiziellen Player des Anbieters eingebettet; YouTube gibt dabei das Video wieder, Spotify seinen Audio-Player samt eigenem Coverbild.
- Übungsfunktionen für hochgeladene Audiodateien: Wiedergabegeschwindigkeit prozentual regelbar bei gleichbleibender Tonhöhe sowie Tonart in Halbtonschritten transponierbar, unabhängig von der Wiedergabegeschwindigkeit — vergleichbar mit Grundfunktionen bekannter Übungswerkzeuge wie Anytune. Ist am Song eine Tonart hinterlegt, zeigt die App bei aktiver Transposition die sich daraus ergebende Zieltonart mit an.
- Markieren eines Abschnitts innerhalb eines Songs sowie dessen Endlos-Wiedergabe (Loop) zum gezielten Üben einzelner Passagen, ergänzt um eine Wellenformdarstellung zur Orientierung und zum Anspringen einzelner Stellen. Der Loop-Bereich lässt sich sowohl über Buttons ("ab hier"/"bis hier") als auch direkt per Ziehen mit Maus oder Finger in der Wellenform festlegen.
- Anzeige von verstrichener Zeit und Restzeit inklusive Millisekunden während der Wiedergabe.
- Automatische Tempoerkennung: Das Grundtempo (BPM) der Datei wird beim Laden ermittelt und angezeigt, die Anzeige aktualisiert sich live entsprechend der eingestellten Wiedergabegeschwindigkeit. Weicht das erkannte Grundtempo vom am Song hinterlegten BPM-Wert ab, fragt die App nach, ob es in die Songdaten übernommen werden soll — wie bei der Tonart-Erkennung ausschließlich nach aktiver Bestätigung, nie automatisch.
- Gespeicherte Übungsabschnitte: Ein aktuell markierter Loop-Bereich lässt sich benannt speichern (z. B. „Solo", „Bridge"); gespeicherte Abschnitte sind bandweit sichtbar und per Klick sofort wieder aufrufbar (löschbar durch die anlegende Person oder Content-Verwalter:innen).
- Klick-Spur (Metronom): Auf Wunsch zuschaltbar, synchron zum Song. Das Raster ergibt sich aus dem erkannten bzw. hinterlegten Grundtempo; die Phase (Lage der Zählzeit 1) wird beim Analysieren automatisch aus der Beat-Erkennung vorbelegt und lässt sich im Übungsmodus in Millisekundenschritten feinjustieren und — nach Bestätigung — am Song speichern. Die erste Zählzeit jedes Takts wird anhand der am Song hinterlegten Taktart betont.
- Einzähler: Optional werden vor dem Start der Wiedergabe und vor jeder Loop-Wiederholung eine feste Anzahl Klicks vorgezählt (z. B. drei Schläge). Die Schlagzahl ist ein Song-Stammdatenfeld; ohne eigenen Wert wird der Zähler der Taktart verwendet.
- Tempo-Treppe: Automatisches, stufenweises Anheben der Wiedergabegeschwindigkeit bei jedem Loop-Durchlauf (Zielwert, Schrittweite in Prozent und Anzahl Durchläufe je Stufe einstellbar) — zum schrittweisen Herantasten an das Zieltempo einer Passage. Nur bei aktivem Loop-Bereich wirksam.
- Tonart-Erkennung auf Knopfdruck (eigener, granularer Unterschalter unter dem Medienplayer-Modul, siehe Abschnitt 2.1): Schätzt die Tonart der Audiodatei per Chromagramm-Analyse. Weicht das Ergebnis von der am Song hinterlegten Tonart ab, fragt die App nach, ob es in die Songdaten übernommen werden soll — die Übernahme erfolgt ausschließlich nach aktiver Bestätigung, nie automatisch. Da sich Dur-Tonarten von ihrer parallelen Molltonart (z. B. C-Dur/a-Moll) anhand der reinen Tonhöhen kaum unterscheiden lassen, weist die App in solchen Fällen im Ergebnis auf die naheliegende Alternative hin, statt eine falsche Eindeutigkeit vorzutäuschen.
- Zweistufige Wiedergabe: Standardmäßig läuft ein schlanker, streamender Player. Der Übungsmodus wird bewusst erst auf Anforderung geladen, da er die Datei vollständig verarbeitet im Speicher hält.

**Abgrenzung:** Die Übungsfunktionen stehen ausschließlich für hochgeladene Audiodateien zur Verfügung, nicht für eingebettete Streaming-Quellen. Das ist keine Frage des Umsetzungsaufwands, sondern eine Grenze der Anbieter: Spotify bietet über seinen Player keinerlei Tempo- oder Tonhöhensteuerung, YouTube nur feste Geschwindigkeitsstufen und kein Transponieren. Ein Zugriff auf die Audiodaten selbst wäre bei beiden Anbietern nicht zulässig.

## 4. Nicht-funktionale Anforderungen

- **Plattformen**: Responsive Webanwendung, nutzbar auf Desktop-Browsern sowie mobilen Endgeräten; native Apps optional als spätere Ausbaustufe.
- **Darstellung**: Hell- und Dunkelmodus.
- **Mehrsprachigkeit** (umgesetzt): Deutsch, Englisch, Französisch und Schwedisch als vollwertige Sprachen, ergänzt um ein augenzwinkerndes Saarländisch als eigens gekennzeichnete Spaß-Variante; umschaltbar über einen Sprachwähler im Kopfbereich der Anwendung. Die Wahl wird dauerhaft im Benutzerprofil gespeichert und gilt bandübergreifend. Vor dem Login (z. B. auf der Anmeldeseite) wird die Sprache automatisch aus den Browser-Einstellungen erkannt. Die Architektur ist so ausgelegt, dass weitere Sprachen ergänzt werden können.
- **Datenschutz**: DSGVO-konforme Datenhaltung (Serverstandort/Datenverarbeitung innerhalb der EU als Standardannahme), transparente Datenschutzerklärung, Exportmöglichkeit der eigenen Daten — Details und Einordnung siehe Abschnitt 6.
- **Schutz vor Brute-Force-Login-Versuchen**: Nach 5 fehlgeschlagenen Loginversuchen in Folge wird das betroffene Konto für 2 Tage gesperrt, unabhängig davon, von welcher IP-Adresse die Versuche stammen. Die Sperre läuft danach automatisch ab; ein Passwort-Reset (admin- oder selbstbedient, siehe unten) hebt sie zusätzlich sofort auf.
- **Passwort-Reset**: Zwei sich ergänzende Wege. Administrator:innen können das Passwort eines Mitglieds jederzeit über die Mitgliederverwaltung zurücksetzen (temporäres Passwort, Zwang zur Änderung beim nächsten Login) — funktioniert unabhängig davon, ob ein Mailserver konfiguriert ist. Zusätzlich steht ein selbstbedienter „Passwort vergessen"-Ablauf per E-Mail-Link zur Verfügung (zeitlich begrenzter, einmal verwendbarer Token), sobald ein Mailserver konfiguriert ist; ist das nicht der Fall, blendet sich der Link zum Selbstbedienungs-Reset aus und die App verweist auf den Admin-Reset, statt eine nicht funktionierende Funktion anzubieten.
- **Zuverlässigkeit**: nachvollziehbare Benachrichtigungslogik, keine automatische kostenpflichtige Verlängerung ohne ausdrückliche Zustimmung, falls ein Testzeitraum angeboten wird.
- **Skalierbarkeit der Bandgröße**: Unterstützung unterschiedlich großer Gruppen, von kleinen Bands bis zu größeren Ensembles/Orchestern.

## 5. Bewusst nicht in diese Version aufgenommene Funktionen

Im Rahmen der Recherche wurden weitere, bei einzelnen Anbietern vorkommende Funktionen identifiziert, die auf Wunsch aktuell **nicht** Teil dieser Spezifikation sind:

- Beleg-Scanner (automatische Betragserkennung aus fotografierten Quittungen, OCR)
- KI-gestützte Reise-/Fahrgemeinschaftsplanung
- Bühnentechnik-Integrationen wie MIDI-/DMX-Steuerung, Ansteuerung externer Playback-/Click-Track-Hardware sowie Bluetooth-Fußschalter-Steuerung — der Übungsmodus (Abschnitt 3.12) mit Tempo-/Tonart-Anpassung, Abschnitts-Loop, gespeicherten Übungsabschnitten, songsynchroner Klick-Spur, Einzähler und Tempo-Treppe ist davon unberührt und umgesetzt
- Öffentliches Band-Profil („Link-in-Bio"-Seite) — zu unterscheiden von den intern gepflegten Bandprofil-Stammdaten ohne öffentliche Seite gemäß Abschnitt 3.11
- Vertragsbaukasten mit digitaler Signatur
- Bandübergreifende Musiker-/Vertretungssuche
- Einbettbares Anfrage-Erfassungsformular für die Band-Webseite
- GEMA-spezifisches Exportformat für Setlisten
- Anonyme Song-Bewertung/Voting — die App nutzt stattdessen ein nicht-anonymes Voting mit sichtbarem Namen und optionalem Kommentar, siehe Abschnitt 3.3
- Separates Kundenportal für Booking-Agenturen
- Speziell auf Farbenblindheit ausgelegter Barrierefreiheits-Modus

Diese Liste kann in einer späteren Phase erneut bewertet werden, sollte sich der Bedarf ändern.

## 6. Datenschutz und DSGVO

### 6.1 Verantwortlichkeit

Bandplaner ist selbstgehostete Software ohne zentralen Anbieter, der die Anwendung für alle Nutzer:innen betreibt. Verantwortliche Stelle im Sinne der DSGVO (Art. 4 Nr. 7) ist daher jeweils die Person oder Organisation, die eine konkrete Installation betreibt — z. B. die Bandleitung, die den Server bei sich zuhause oder bei einem Hoster aufsetzt —, **nicht** die Software selbst oder ihre Entwickler:innen. Ihr obliegen die üblichen Betreiberpflichten: eigene Datenschutzerklärung, ggf. Verzeichnis von Verarbeitungstätigkeiten, ein Auftragsverarbeitungsvertrag mit einem genutzten Hoster, die Bearbeitung von Betroffenenanfragen sowie die Meldung von Datenschutzverletzungen.

### 6.2 Serverstandort und internationale Datenübermittlung

Die Anwendung schreibt technisch keinen Serverstandort vor und läuft auf jedem Server, der Node.js/Docker unterstützt. Ein Standort innerhalb der EU/EWR (die in Abschnitt 4 genannte Standardannahme, z. B. eine eigene Diskstation in Deutschland) ist der unkomplizierteste Fall, weil dann keine gesonderte Rechtsgrundlage für eine Datenübermittlung ins Drittland nötig ist.

Wird stattdessen außerhalb der EU/EWR gehostet, ist die Verarbeitung der personenbezogenen Daten der Bandmitglieder nur zulässig, wenn eine der folgenden Grundlagen greift:

- **Angemessenheitsbeschluss** der EU-Kommission für das Zielland (u. a. Schweiz, Vereinigtes Königreich, Japan, Südkorea, Kanada im kommerziellen Bereich).
- **EU-US Data Privacy Framework**, sofern der genutzte Hoster in den USA entsprechend zertifiziert ist.
- **Standardvertragsklauseln (SCCs)** mit dem Hoster, falls keine der beiden vorherigen Grundlagen greift.

Ohne eine dieser Grundlagen wäre ein Hosting außerhalb der EU/EWR nicht DSGVO-konform.

Unabhängig vom Serverstandort baut die Anwendung nur wenige, jeweils optionale ausgehende Verbindungen auf: die Metadaten-Recherche des Anlageassistenten (MusicBrainz, Discogs, Spotify), die Adresssuche für Orte (OpenStreetMap) und die Update-Prüfung der Server-Administration. Letztere liest nur die öffentliche Release-Liste bei GitHub (USA) und überträgt keine Daten über Bands oder Konten. Technisch bedingt erfährt GitHub dabei die IP-Adresse des Servers. Die automatische Prüfung lässt sich abschalten. Diese Einordnung ersetzt keine rechtliche Beratung im Einzelfall.

### 6.3 Betroffenenrechte

- **Auskunft und Datenübertragbarkeit (Art. 15, 20 DSGVO) — umgesetzt:** Über „Mein Profil" → „Meine Daten" kann jede Person jederzeit selbstständig alle zu ihrem Konto gespeicherten personenbezogenen Daten als strukturierte JSON-Datei herunterladen: Profildaten, Mitgliedschaften, persönliche Song- und Setlist-Notizen samt Bühnen-Hinweisen, Metadaten hochgeladener Dateien, eigene Song-Abstimmungen, Verfügbarkeiten/Abwesenheiten, zugeordnete Gagen/Kostenanteile und mehr. Bandweite Inhalte anderer Mitglieder sind darin bewusst nicht enthalten.
- **Berichtigung (Art. 16) — umgesetzt:** Name, Profilbild und Passwort sind direkt im eigenen Profil änderbar; inhaltliche Korrekturen an bandweiten Daten (z. B. Songangaben) obliegen den content-berechtigten Mitgliedern bzw. der Administration.
- **Löschung (Art. 17) — umgesetzt:** Über „Mein Profil" → „Konto löschen" kann jede Person ihr Konto jederzeit selbst und endgültig löschen — zweifach bestätigt durch Eingabe der eigenen E-Mail-Adresse und des aktuellen Passworts, mit deutlicher Warnung vor der Unwiderruflichkeit. Persönliche Daten (Notizen, Bühnen-Hinweise, Verfügbarkeiten/Abwesenheiten, Song-Abstimmungen, persönliches Equipment, Mitgliedschaften in allen Bands) werden dabei vollständig entfernt. Bandweit geteilte Objekte, an denen die Person nur als Ersteller:in oder Hochladende beteiligt war (Termine, Songvorschläge, Finanzeinträge, hochgeladene Dateien, versendete Einladungen), bleiben für die Band funktionsfähig erhalten, jedoch ohne jeden Hinweis auf die gelöschte Person. Die Löschung wird verweigert, solange die Person in einer Band die einzige Administratorperson ist, um die Band nicht unverwaltbar zu machen — die Betroffenen werden dann auf die entsprechenden Bands hingewiesen. Zusätzlich können Administrator:innen weiterhin einzelne Personen aus einer Band entfernen, ohne deren Konto vollständig zu löschen.
- **Widerspruch/Einschränkung (Art. 18, 21) — teilweise umgesetzt:** Bandweite E-Mail-Benachrichtigungen lassen sich je Ereignistyp im eigenen Profil abschalten (Abschnitt 3.6). Darüber hinausgehende Einschränkungen der Verarbeitung sind derzeit nur manuell durch die Administration möglich.

### 6.4 Speicherdauer

Es gibt aktuell keine automatische Löschung nach Ablauf einer festen Frist — Daten bleiben gespeichert, solange die jeweilige Band bzw. Mitgliedschaft besteht. Diese Entscheidung liegt bewusst bei der Administration jeder Installation, da die sinnvolle Aufbewahrungsdauer (z. B. für vergangene Auftritte oder Abrechnungen) je nach Band stark variiert.
