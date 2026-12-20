# Baustellen-App

Damit erfasst du deine Baustellen auf **Handy und PC**. Alle Daten liegen **direkt auf dem Gerät**, deshalb funktioniert die App auch auf der Baustelle ohne Empfang.
Sobald ein Gerät den **kleinen Server auf deinem PC zu Hause** erreicht, gleicht es die Daten automatisch mit den anderen Geräten ab. Eine Cloud oder ein Konto brauchst du dafür nicht.

**Funktionen**
- **Baustellen** mit Kunde, Telefon (antippen ruft an), Adresse (öffnet die Karte), Status, Zeitraum und Notizen
- **Maße** nach Raum/Bereich (L × B × H × Anzahl). Fläche (m²) und Volumen (m³) rechnet die App selbst aus.
- **Grundriss zeichnen**: Wände, Fenster, Türen, Hilfslinien und Raumnamen. Die Längen erscheinen automatisch, und eine Wand lässt sich auch exakt per Zahl auf Länge bringen. Alles rastet im 10-cm-Raster und an vorhandenen Ecken ein. Zoomen geht mit zwei Fingern oder dem Mausrad, außerdem gibt es Rückgängig und den Export als Bild (PNG).
- **Preisliste** (einmal anlegen, dann nur noch auswählen):
  - **Materialien** mit Einheit, Einkaufspreis, Kundenpreis, Kategorie, Lieferant und Artikelnummer. Fehlt der Kundenpreis, rechnet die App ihn automatisch aus Einkauf + Aufschlag aus (Standard 20 %, einstellbar).
  - **Vorbereitete Preisliste**: Die Datei `app/vorlagen/preisliste.txt` kommt mit der App mit. In der Preisliste übernimmt der Knopf „📦 Vorbereitete Preisliste übernehmen“ alles, was neu ist oder sich geändert hat, mit einem Tipp.
  - **Ganze Liste einfügen**: Zeilen in Excel markieren, kopieren und einfügen, fertig. Vorhandene Materialien werden dabei aktualisiert. Ein **„-“ als Kundenpreis** bedeutet „wird nicht verrechnet“, z.B. für Silikon-Tuben, wenn der Kunde pro lm Silikon zahlt.
  - Material **ohne Kundenpreis** erscheint nicht auf Angebot und Rechnung. Es bleibt aber auf der Baustelle, in der Bestellliste und bei den Einkaufskosten. Die Preisliste lässt sich auch als Excel-Datei (CSV) speichern, bearbeiten und wieder einfügen.
  - **Stundensätze** (z.B. Facharbeiter 55 €/h, Helfer 38,50 €/h), einer davon als Standard
- **Stunden**: Datum, wer, von–bis, Pause, Tätigkeit und **Stundensatz zum Auswählen**. Aus von–bis und Pause werden die Stunden berechnet, der Betrag erscheint sofort.
- **Material** auf der Baustelle:
  - **„Aus Preisliste wählen“**: mehrere Materialien auf einmal mit ＋/− oder Menge antippen und übernehmen
  - **„Freie Eingabe“**: Kennt die App das Material schon, füllt sie Einheit und Preise selbst aus. Neues Material landet auf Wunsch gleich in der Preisliste.
  - **Bestellstatus**: 🔴 Zu bestellen → 🟠 Bestellt → 🟢 Vorhanden. Den Status antippen schaltet weiter.
  - Summe für den Kunden, Einkauf und Aufschlag
- **Bestellungen** (Startseite): alles, was auf allen Baustellen noch zu bestellen oder schon bestellt ist. Mit **„Liste senden“** geht die Bestellliste, nach Lieferant sortiert, per WhatsApp oder E-Mail raus.
- **Preise bleiben fest**: Änderst du später einen Preis in der Preisliste, bleiben bereits eingetragene Stunden und Materialien beim alten Preis.
- **Fotos** pro Baustelle: direkt mit der Kamera aufnehmen oder mehrere aus der Galerie wählen. Die Fotos sind nach Tag sortiert und bekommen eine Notiz. In der Vollbild-Ansicht blätterst du per Wischen oder mit den Pfeiltasten und kannst ein Foto herunterladen. Die App verkleinert jedes Foto automatisch auf max. 1920 px (ca. 200–400 KB).
- **Angebot und Rechnung** pro Baustelle zum Drucken oder als PDF, im klassischen Layout:
  - Firmenkopf, Datum, Nummer, Zielort, Empfänger, Kundennummer
  - Positionen mit Code, Beschreibung, ME, Menge, Einzelpreis, Betrag und USt.
  - **Rechnung:** unten Zahlungsart, Bank/IBAN, MwSt.-Aufstellung, Betrag Details und „Zu zahlen gesamt“
  - **Angebot:** ohne MwSt.-Angaben, ohne Kundendaten-Zeile und ohne Bankbereich. Unten steht nur die Angebotssumme, bei Nachlass mit Summe vor Nachlass.
  - **Aufgeteilt in „Material“ und „Arbeit“**, jeweils mit Zwischensumme, darunter die Gesamtsumme. Das lässt sich abschalten. Ob ein Eintrag zu Material oder Arbeit gehört, stellst du in der Preisliste ein („Im Angebot unter“). Beim Einfügen einer Liste zählt alles mit der Kategorie „Arbeit“ (oder z.B. „Verlegen“, „Montage“) zur Arbeit. Stunden sind immer Arbeit.
  - Die Positionen kommen automatisch aus Material/Leistungen und Stunden der Baustelle. Die Stunden lassen sich pro Eintrag (mit Tätigkeit) oder pro Stundensatz zusammengefasst ausweisen.
  - **Nachlass in %** pro Baustelle, getrennt für Material und Arbeit. Er erscheint unter der jeweiligen Zwischensumme und unten im Feld „Rabatte“, die MwSt. wird vom Betrag nach Nachlass berechnet.
  - **Aufstellung** als Anlage zur Rechnung, z.B. wenn die Rechnung (in Südtirol elektronisch, etwa über SuperBill) nur einen Satz und die Gesamtsumme enthält. Sie zeigt alle Positionen mit Summen und MwSt.-Aufstellung, aber keine Bankdaten, keine USt.-Spalte und keine Kundennr./Steuerdaten.
  - **„Für SuperBill“**: der fertige Satz für die Rechnung und die Beträge (netto, MwSt., gesamt) zum Kopieren. Den Satz legst du in den Firmendaten als Vorlage fest, mit Platzhaltern wie {baugenehmigung}, {bauparzelle}, {adresse}, {kunde}, {nummer} oder {datum}. Baugenehmigung und Bauparzelle trägst du pro Baustelle ein. Fehlt etwas davon, weist die App darauf hin. Pro Baustelle lässt sich der Satz auch ganz frei ändern.
  - Nummern laufen automatisch weiter, getrennt für Angebote und Rechnungen. Die Nummer wird beim ersten Drucken vergeben und lässt sich ändern.
  - Die Einleitungszeile (z.B. „Liefern und verlegen der Wand- und Bodenfliesen für das Bad“) stellst du pro Baustelle ein.
  - **MwSt. pro Baustelle**: Standard, 0 % (z.B. Firmen), 4 %, 5 %, 10 % oder 22 %. Bei 0 % erscheint automatisch dein **Hinweistext** aus den Firmendaten, z.B. der Vermerk zur Umkehr der Steuerschuldnerschaft. Den Wortlaut nimm vom Steuerberater.
  - Deine **Firmendaten** trägst du einmal unter ⚙ Einstellungen ein. Sie werden auf alle Geräte synchronisiert.
- **Werkvertrag** pro Baustelle (📄 Angebot / Rechnung → Reiter „Werkvertrag“), 3 Seiten im neuen Layout: Seite 1 Parteien, Gegenstand (mit Baustelle, Baugenehmigung, Angebot) und Verrechnung (auf Abmaß oder Pauschal ankreuzen), Seite 2 Allgemeine Bestimmungen, Sonstige Vereinbarungen und Unterschriften, Seite 3 die MwSt.-Erklärung zum Ankreuzen. Ausgefüllt wird alles, was bei Kunde, Baustelle und Firmendaten eingetragen ist, der Rest bleibt als Linie zum Ausfüllen. Drucken/PDF oder direkt in den Drive-Ordner der Baustelle. Steht bei der Firma eine persönliche Steuernummer statt der Steuernummer der KG, warnt die App.
- **KI-Assistent** (optional, braucht einen eigenen Anthropic-API-Schlüssel):
  - **📐 Plan auslesen** (Reiter Maße): Foto oder PDF eines Grundrisses hochladen. Die KI liest je Raum **Bodenfläche, Umfang** und, wenn vorhanden, die **Raumhöhe** aus. Daraus werden die Maße **Boden**, **Wände** (Umfang × Höhe) und **Umfang** (für Sockel/Silikon).
  - **📄 Lieferanten-Angebot einlesen** (Reiter Material): das PDF oder Foto eines Angebots, z.B. von Innerhofer, hochladen. Die Positionen kommen mit Menge, Einheit und deinem Nettopreis. Gefundene Artikel aus deiner Preisliste bekommen deinen Kundenpreis, alle anderen Einkauf + Aufschlag. Übernehmen lassen sie sich **einzeln** oder als **eine Position „Material laut …“**.
  - Vor der Übernahme siehst du immer eine **Vorschau zum Prüfen und Ändern**.
- **Bericht** pro Baustelle zum Drucken oder als PDF: Arbeitszeit und Material mit Kundenpreisen, Summe netto, MwSt. und brutto. Dazu kommen Maße, Grundrisse und auf Wunsch Fotos. Die Preise lassen sich ausblenden, z.B. für einen reinen Leistungsnachweis. Den MwSt.-Satz stellst du unter ⚙ ein (Standard 20 %).
- **💶 Geld** (Knopf auf der Startseite und Reiter „Geld“ bei jeder Baustelle), siehe [Geld](#geld):
  - **Barausgaben** in Sekunden erfassen, mit **Foto vom Kassenzettel** und der Baustelle, für die es war
  - **Kassenbuch** mit laufendem Kassenstand und „Kasse zählen“
  - **Rechnungen an Kunden** (direkt aus „Angebot / Rechnung“ übernehmen) und **von Lieferanten**: offen, bald fällig, überfällig, bezahlt
  - **Abos & Verträge** (Handy, Versicherung, Leasing, Software …): Zahlungen werden automatisch gebucht, Erinnerung an Kündigungsfristen
  - **Übersicht** pro Monat oder Jahr: Einnahmen, Ausgaben, Gewinn, MwSt.-Überschlag, Ausgaben nach Kategorie und nach Baustelle
  - **Pro Baustelle**: erhalten, ausgegeben, Ergebnis, Auftragswert, noch nicht abgerechnet, offene Rechnungen
  - Export als CSV für den Steuerberater
- **Export** aller Stunden und des Materials als CSV für Excel. Außerdem gibt es eine **Sicherung** als Datei, und der Server legt jeden Tag automatisch eine Sicherung an.

Oben rechts siehst du immer den Sync-Stand:
🟢 **Aktuell** · 🟠 **3 offen** (diese Änderungen warten auf den Sync, z.B. weil du unterwegs bist) · ⚪ **Offline**

---

## Einrichtung

### 1. Server auf dem PC zu Hause

1. **Node.js** installieren: https://nodejs.org → „LTS“ herunterladen und installieren.
2. Die App herunterladen: auf GitHub in diesem Repository **„<> Code“ → „Download ZIP“** klicken, die ZIP-Datei mit Rechtsklick
   → **„Alle extrahieren…“** entpacken und den Ordner dorthin kopieren, wo er bleiben soll, z.B. nach `C:\Baustellen`.
   Bei einem Update die neuen Dateien einfach darüberkopieren. Der Ordner `daten` mit deinen Daten bleibt dabei erhalten.
3. **Windows:** Doppelklick auf `start-windows.bat`.
   **Mac/Linux:** `./start.sh` ausführen.
4. Im Fenster stehen dann die Adressen, z.B.:
   ```
   Auf diesem PC:        http://localhost:8080
   Im Heimnetz (Handy):  http://192.168.178.25:8080
   ```
   Das Fenster muss offen bleiben, solange synchronisiert werden soll.

> **Automatisch mit Windows starten:** Mit `Win + R` den Befehl `shell:startup` öffnen und dort eine
> Verknüpfung zu `start-windows.bat` anlegen.

Wenn beim ersten Start die Windows-Firewall fragt, wähle **„Private Netzwerke“ zulassen**.

### 2. Auf dem PC öffnen

Im Browser **http://localhost:8080** öffnen. In Chrome oder Edge kannst du sie über das Symbol rechts in der Adressleiste
als App installieren.

### 3. Aufs Handy holen

Hier gibt es zwei Wege:

#### Variante A – ganz einfach, nur im Heimnetz
Im WLAN zu Hause die Adresse aus dem Server-Fenster öffnen (z.B. `http://192.168.178.25:8080`) und
sie zum Startbildschirm hinzufügen.

⚠️ **Einschränkung:** Bei einer `http://`-Adresse erlauben Handy-Browser keinen Offline-Speicher für die App selbst.
Die **Daten** bleiben zwar auf dem Handy, aber unterwegs **startet die App nicht**, wenn der Server nicht erreichbar ist.
Ist die App schon offen, kannst du weiterarbeiten. Für den echten Einsatz auf der Baustelle nimm deshalb Variante B.

#### Variante B – empfohlen: mit Tailscale (kostenlos, ca. 10 Min.)
Tailscale verbindet deine Geräte sicher miteinander und liefert eine echte `https://`-Adresse. Damit läuft die App
**komplett offline** auf dem Handy und synchronisiert, sobald der PC erreichbar ist, zu Hause und auf Wunsch auch unterwegs.

1. Auf **https://tailscale.com** ein kostenloses Konto anlegen.
2. Tailscale auf dem **PC** und dem **Handy** installieren und mit demselben Konto anmelden.
3. In der Tailscale-Verwaltung (https://login.tailscale.com/admin/dns) **HTTPS Certificates** aktivieren.
4. Auf dem PC eine Eingabeaufforderung öffnen und Folgendes eingeben:
   ```
   tailscale serve --bg 8080
   ```
   Angezeigt wird eine Adresse wie `https://mein-pc.tail1234.ts.net`.
5. Diese Adresse auf dem Handy öffnen und die App installieren:
   - **Android (Chrome):** Menü ⋮ → **„App installieren“**
   - **iPhone (Safari):** Teilen-Symbol → **„Zum Home-Bildschirm“**

Willst du **nur im Heimnetz** synchronisieren, schaltest du Tailscale auf dem Handy einfach aus, wenn du unterwegs bist.
Die App funktioniert trotzdem offline weiter.

### 4. Optional: Passwort für den Sync

Statt per Doppelklick so starten (Windows, Eingabeaufforderung im Ordner):
```
set PASSWORT=meinGeheimnis && node server.js
```
Das gleiche Passwort trägst du dann in der App unter **⚙ Einstellungen → Sync-Passwort** ein.

---

## KI-Assistent einrichten (optional)

1. Auf **https://console.anthropic.com** ein Konto anlegen und unter **Billing** etwas Guthaben aufladen, z.B. 5 €. Das ist getrennt von einem Claude-Abo.
2. Unter **API Keys → Create Key** einen Schlüssel erstellen und kopieren. Er beginnt mit `sk-ant-…`.
3. In der App **⚙ Einstellungen → KI-Assistent**: den Schlüssel einfügen und auf **Speichern** tippen. Er wird **nur auf dem PC** gespeichert (`daten/ki.json`), nicht auf dem Handy und nicht beim Sync.
4. Beim ersten Start nach dem Update installiert `start-windows.bat` automatisch das nötige Paket. Dafür braucht der PC einmal Internet.

**Gut zu wissen:**
- Die Auswertung läuft über den Server zu Hause, der PC muss also an und erreichbar sein.
- Pläne und Angebote werden dafür an Anthropic geschickt.
- Eine Auswertung dauert meist 20 Sekunden bis 2 Minuten und kostet je nach Umfang meist **wenige Cent**. Was du verbraucht hast, siehst du in der Anthropic Console.
- Die KI kann sich verlesen. Prüf die Vorschau, vor allem bei Plänen ohne beschriftete Raumflächen. Die Vorschau zeigt, ob ein Wert **im Plan stand**, **berechnet** oder nur **geschätzt** wurde.

## Geld

Auf der Startseite **💶 Geld** antippen. Oben wechselst du zwischen **Übersicht, Buchungen, Rechnungen, Abos und Kasse**.
Bei jeder Baustelle gibt es zusätzlich den Reiter **Geld** mit allem, was zu dieser Baustelle gehört.

| Was | Wie |
|---|---|
| **Kleine Barausgabe** (Silikon, Schrauben, Kaffee …) | **„− Ausgabe“** → Betrag, „Wofür?“, Baustelle wählen, **📎 Kassenzettel fotografieren** → Speichern |
| **Zahlung vom Kunden** (z.B. Akonto) | Bei der Baustelle → Reiter **Geld** → **„＋ Zahlung erhalten“** |
| **Rechnung an den Kunden** | Wie gewohnt unter **📄 Angebot / Rechnung → Rechnung**, dann **„💶 In Geld übernehmen“**. Nummer, Kunde, Betrag und MwSt. sind schon eingetragen. Die Rechnung steht danach als **offen** in der Liste. |
| **Rechnung vom Lieferanten** | Reiter **Geld** der Baustelle → **„📥 Lieferantenrechnung“**, Rechnung abfotografieren, „Zahlbar bis“ eintragen |
| **Rechnung ist bezahlt** | Bei der Rechnung auf **„✓ bezahlt“** tippen und wählen, wie bezahlt wurde. Die Zahlung wird automatisch gebucht. Bar bezahlte Rechnungen landen in der Kasse. |
| **Abos & Verträge** | **Geld → Abos → ＋**: Betrag, wie oft, nächste Abbuchung. Jede Zahlung wird am Fälligkeitstag automatisch als Ausgabe eingetragen. |
| **Kasse** | Zu Beginn einmal **„Kasse zählen“** (= Anfangsbestand). Weicht der Betrag später ab, bucht die App auf Wunsch eine Kassendifferenz. |

Auf der Startseite zeigt der Knopf **💶 Geld** eine Zahl, wenn Kundenrechnungen überfällig sind, Lieferantenrechnungen bald fällig werden
oder eine Kündigungsfrist naht.

**Gut zu wissen:**
- Geld-Einträge und Belege werden wie alles andere über den Server zu Hause abgeglichen. Die Belege liegen wie Fotos in `daten/fotos/`.
- „Privatentnahme“, „Privateinlage“ und „Anfangsbestand“ zählen zur Kasse, aber nicht zum Gewinn.
- Die MwSt.-Anzeige ist nur ein grober Überschlag aus den eingetragenen Beträgen. Die App ersetzt keine Buchhaltung und kein Registro.
- **Buchungen → „… als CSV (Excel)“** lädt den Monat oder das Jahr mit Brutto, Netto, MwSt., Kategorie, Baustelle und Zahlungsart herunter.

## Wie der Sync funktioniert

- Jede Änderung wird **sofort auf dem Gerät** gespeichert.
- Ist der Server erreichbar, gleicht die App alles innerhalb weniger Sekunden ab. Das passiert auch beim Öffnen der App und danach alle 30 Sekunden.
- Wurde derselbe Eintrag auf zwei Geräten geändert, gewinnt die **neuere Änderung**.
- **Fotos:** Mit den normalen Daten wird nur ein kleines Vorschaubild abgeglichen. Das Foto in voller Größe wird beim Sync
  getrennt hoch- bzw. heruntergeladen. Bis dahin zeigt ein anderes Gerät die Vorschau an.
- Gelöschte Einträge verschwinden auch auf den anderen Geräten. Wird eine Baustelle gelöscht, gehen ihre Maße, Stunden, Materialien und Pläne mit.

## Datensicherung

- Der Server speichert alles in `daten/daten.json`, die Fotos als normale JPG-Dateien in `daten/fotos/`.
  Gelöschte Fotos verschiebt er nach `daten/fotos/geloescht/`, sie sind also nicht sofort weg.
- Von `daten.json` legt er **jeden Tag** eine Kopie in `daten/sicherungen/` ab. Die letzten 30 Tage bleiben erhalten.
- 👉 Den **ganzen** Ordner `daten` (inklusive Fotos) ab und zu auf einen USB-Stick oder in eine Cloud kopieren.
- Wiederherstellen: Server beenden, die gewünschte Sicherung als `daten/daten.json` zurückkopieren und den Server neu starten.
- Zusätzlich lässt sich in der App unter **⚙ → Sicherung speichern** jederzeit alles als Datei sichern und wieder einspielen
  (diese Datei enthält von den Fotos nur die Vorschaubilder).

## Überweisungen aus Screenshots

Unter **Geld → 📷 Überweisungen aus Screenshot** einen oder mehrere Screenshots aus der Banking-App (oder einen Kontoauszug als PDF) wählen.
Der KI-Assistent liest Datum, Betrag, Ein/Aus, Empfänger, Zweck und einen Kategorie-Vorschlag aus. Danach alles in der Vorschau prüfen
und mit „Übernehmen“ als Buchungen speichern. Was schon eingetragen ist (gleicher Tag, Betrag, Richtung), wird erkannt und nicht doppelt angelegt.
Der Screenshot kann gleich als Beleg dazugespeichert werden. Braucht einen API-Schlüssel (⚙ Einstellungen → KI-Assistent).

## Alles automatisch in Google Drive (Drive-Spiegel)

Der Server kann eine **schön sortierte Kopie** aller Baustellen-Daten in einen Ordner legen.
Liegt dieser Ordner in Google Drive, ist alles automatisch in der Cloud und auch am Handy unter „Drive“ zu sehen.

```
Arbeit/
  Baustellen/
    2026-11 Bad Bruneck – Zimmerhofer/
      Fotos/        2026-11-14_10-12_Estrich fertig.jpg …
      Dokumente/    Angebot A-2026-012.pdf, Rechnung 2026-034.pdf
      Übersicht.txt (Kunde, Adresse, Stunden, Material, Maße, Geld)
  Geld/
    Kassenzettel/   2026-12-03_Baumarkt_45,90 €.jpg …
    Kassenbuch 2026.csv   (öffnet sich in Excel)
    Rechnungen 2026.csv
  Sicherungen/      tägliche Sicherungen der Daten
  Kunden/
    Zimmerhofer Roland/
      Angebote/, Rechnungen/   Kopie der Dokumente zusätzlich pro Kunde
    _Abgeschlossen/   erledigte Kunden (bezahlt, länger als ein halbes Jahr her)
```

**Einrichten (einmalig, Windows):**

1. **Google Drive für Desktop** installieren (google.com/drive/download) und mit dem Google-Konto anmelden.
   Danach gibt es im Explorer ein Laufwerk „Google Drive“ (meist `G:`) mit dem Ordner **Meine Ablage**.
2. `start-windows.bat` neu starten. Der Server findet den Ordner selbst und schreibt nach `G:\Meine Ablage\Arbeit`.
   Im Server-Fenster steht dann `Drive-Spiegel: G:\Meine Ablage\Arbeit`.
   Anderen Ordner gewünscht? In `start-windows.bat` die Zeile `rem set "DRIVE_ORDNER=..."` anpassen und das `rem` entfernen.

**Gut zu wissen:**

- Der Spiegel wird nach jeder Änderung nach ein paar Sekunden aktualisiert. Umbenannte Baustellen bekommen einen neuen Ordner,
  gelöschte Fotos verschwinden auch aus dem Spiegel (am Server liegen sie weiter unter `daten/fotos/geloescht/`).
- Der Spiegel ist **nur eine Kopie**. Änderungen dort kommen nicht in die App zurück. Die echten Daten bleiben in `daten/`.
- Er ändert oder löscht nur Dateien, die er selbst angelegt hat (Liste in `.baustellen-spiegel.json`).
  Eigene Dateien im Ordner `Arbeit` bleiben unberührt, auch wenn eine gleich heißt.
- Gibt es unter `Kunden` schon einen Ordner für den Kunden (auch mit Vor- und Nachname vertauscht), wird dieser verwendet.
- Erledigte Kunden kann man nach `Kunden/_Abgeschlossen` verschieben, damit die Liste kurz bleibt. Der Spiegel findet
  sie dort und legt keinen neuen Ordner an. Kommt für so einen Kunden ein neues Angebot oder eine neue Rechnung dazu,
  holt er den Ordner automatisch wieder nach vorne zu `Kunden`.
- **PDF in Drive speichern:** Bei Angebot und Rechnung gibt es den Knopf „☁ PDF in Drive speichern“. Der Server erstellt das PDF
  mit Microsoft Edge (ist auf jedem Windows-PC dabei) und legt es unter `Dokumente` der Baustelle ab.
  Ohne Drive-Spiegel landet es in `daten/dokumente/`.

## Aufbau (für Entwickler)

```
server.js            Sync-Server + Auslieferung der App (Node.js, keine Abhängigkeiten)
start-windows.bat    Startskript Windows
start.sh             Startskript Mac/Linux
app/index.html       Grundgerüst
app/style.css        Design (inkl. Dark Mode, Druckansicht)
app/js/app.js        Ansichten, Formulare, Bericht, Export
app/js/store.js      Lokale Datenhaltung (IndexedDB), Löschmarken
app/js/sync.js       Abgleich mit dem Server (Änderungen seit letzter Sequenznummer)
app/js/grundriss.js  Grundriss-Editor (SVG)
app/js/fotos.js      Fotos verkleinern, Vollbild-Ansicht
app/js/preise.js     Preisliste, Stundensätze, Material + Bestellstatus, Bestellliste
app/js/dokument.js   Angebot / Rechnung, Firmendaten
app/js/geld.js       Geld: Buchungen, Kasse, Rechnungen, Abos, Belege, Reiter „Geld“ pro Baustelle
app/js/ki.js         KI-Assistent: Plan auslesen, Lieferanten-Angebot einlesen (Vorschau + Übernahme)
drive.js             Drive-Spiegel: sortierte Kopie in DRIVE_ORDNER (Fotos, Dokumente, Übersicht, Kassenbuch-CSV)
ki.js                KI-Auswertung auf dem Server (Claude, Anthropic-SDK), Schlüssel in daten/ki.json
app/js/ui.js         Gemeinsame Hilfen (Formular-Dialog, Formatierung)
app/sw.js            Service Worker (App offline verfügbar, nur über https/localhost)
daten/               Datenbestand + tägliche Sicherungen (wird angelegt, nicht im Git)
```

Sync-Protokoll: `POST /api/sync { since, changes[] }` liefert `{ seq, records[] }`. Jeder Datensatz trägt
`id`, `typ`, `updatedAt`, `dev` und optional `deleted`. Konflikte entscheidet die neuere Änderung (`updatedAt`).
Fotos: `PUT /api/foto/<id>` (JPEG) und `GET /api/foto/<id>`. Dokumente: `POST /api/dokument { baustelleId, name, html }` → PDF in `daten/dokumente/<baustelleId>/`. Ein Foto-Datensatz enthält ein Vorschaubild (`thumb`).
