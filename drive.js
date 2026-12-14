// Drive-Spiegel: legt eine schön sortierte Kopie aller Daten in einen Ordner,
// z.B. den Google-Drive-Ordner "G:\Meine Ablage\Arbeit" (Google Drive für Desktop lädt ihn dann hoch).
//
//   Baustellen/<JJJJ-MM Name – Kunde>/Fotos/       2026-11-14_Estrich fertig.jpg
//                                    /Dokumente/   Angebot A-2026-012.pdf (Knopf in der App)
//                                    /Übersicht.txt
//   Geld/Kassenzettel/   2026-12-03_Baumarkt_45,90 €.jpg
//   Geld/Kassenbuch 2026.csv, Geld/Rechnungen 2026.csv
//   Sicherungen/         tägliche Sicherungen von daten.json
//   Kunden/<Kunde>/Angebote|Rechnungen/   zusätzliche Kopie der Dokumente pro Kunde
//                        (passt sich an einen schon vorhandenen Kunden-Ordner an, z.B. "Zimmerhofer Roland" = "Roland Zimmerhofer")
//   Kunden/_Abgeschlossen/<Kunde>/   erledigte Kunden; bei einem neuen Dokument kommt der Ordner wieder nach vorne
//
// Der Spiegel wird nur gelesen, nie zurückgelesen. Er merkt sich in ".baustellen-spiegel.json",
// welche Dateien er selbst angelegt hat, und löscht oder ändert nur diese. Alles andere im Ordner bleibt unberührt.
"use strict";
const fs = require("fs");
const path = require("path");

const MANIFEST = ".baustellen-spiegel.json";
const fremdGemeldet = new Set();
const BOM = "\uFEFF";

// ---------- Hilfen ----------
const RESERVIERT = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
function dateiname(s, max = 80) {
  let n = String(s || "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim();
  if (n.length > max) n = n.slice(0, max).trim();
  n = n.replace(/[. ]+$/, "");
  if (!n || RESERVIERT.test(n)) n = "_" + n;
  return n;
}
const zahl = (v) => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  let s = String(v).replace(/\s|€/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
};
const komma = (n, st = 2) => (n == null ? "" : n.toFixed(st).replace(".", ","));
const euro = (n) => komma(n) + " €";
const dDatum = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d || "") ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : d || "");
const csvFeld = (v) => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (zeilen) => BOM + zeilen.map((z) => z.map(csvFeld).join(";")).join("\r\n") + "\r\n";

// Bei gleichem Namen "(2)", "(3)" … anhängen
function eindeutig(belegt, name, endung = "") {
  let n = name + endung, i = 2;
  while (belegt.has(n.toLowerCase())) n = `${name} (${i++})${endung}`;
  belegt.add(n.toLowerCase());
  return n;
}

// ---------- Was soll im Spiegel liegen? ----------
// Ergebnis: Map relativer Pfad -> { text } oder { quelle } (Datei kopieren)
// Vorhandenen Kunden-Ordner finden: gleiche Wörter, egal in welcher Reihenfolge und Schreibweise
const woerter = (s) => String(s || "").toLowerCase().split(/[^0-9a-zäöüß]+/).filter(Boolean).sort().join(" ");
// Erledigte Kunden liegen in Kunden/_Abgeschlossen. Kommt für so einen Kunden ein neues Dokument
// (jünger als ein halbes Jahr), wird sein Ordner automatisch wieder nach vorne geholt.
const ARCHIV = "_Abgeschlossen";
const HALBES_JAHR = 183 * 24 * 3600 * 1000;
function kundenOrdner(ziel, kunde, neu) {
  const name = dateiname(kunde);
  if (!ziel) return name;
  const w = woerter(kunde);
  const suchen = (...teile) => {
    try { return fs.readdirSync(path.join(ziel, ...teile), { withFileTypes: true }).find((d) => d.isDirectory() && d.name !== ARCHIV && woerter(d.name) === w); } catch { return null; }
  };
  const vorne = suchen("Kunden");
  if (vorne) return vorne.name;
  const hinten = suchen("Kunden", ARCHIV);
  if (!hinten) return name;
  if (neu && !fs.existsSync(path.join(ziel, "Kunden", hinten.name))) {
    try { fs.renameSync(path.join(ziel, "Kunden", ARCHIV, hinten.name), path.join(ziel, "Kunden", hinten.name)); return hinten.name; } catch {}
  }
  return `${ARCHIV}/${hinten.name}`;
}

function soll({ records, fotoDatei, dokOrdner, sicherungOrdner, ziel }) {
  const alle = Object.values(records).filter((r) => r && !r.deleted);
  const nach = (typ) => alle.filter((r) => r.typ === typ);
  const datei = new Map();
  const baustellen = nach("baustelle");
  const bName = new Map(baustellen.map((b) => [b.id, b.name || ""]));

  // --- Baustellen ---
  const ordnerBelegt = new Set();
  for (const b of baustellen.sort((a, c) => String(a.beginn || "").localeCompare(String(c.beginn || "")))) {
    const monat = /^\d{4}-\d{2}/.test(b.beginn || "") ? b.beginn.slice(0, 7) + " " : "";
    const kunde = b.kunde && !String(b.name || "").toLowerCase().includes(String(b.kunde).toLowerCase()) ? ` – ${b.kunde}` : "";
    const ordner = "Baustellen/" + eindeutig(ordnerBelegt, dateiname(`${monat}${b.name || "Baustelle"}${kunde}`));
    const von = (typ) => alle.filter((r) => r.typ === typ && r.baustelleId === b.id).sort((x, y) => String(x.datum || "").localeCompare(String(y.datum || "")));

    // Fotos
    const fotoBelegt = new Set();
    for (const f of von("foto")) {
      const q = fotoDatei(f.id);
      if (!fs.existsSync(q)) continue;
      const zeit = /^\d{2}:\d{2}/.test(f.zeit || "") ? "_" + f.zeit.slice(0, 5).replace(":", "-") : "";
      const name = dateiname(`${f.datum || "ohne Datum"}${zeit}${f.notiz ? "_" + f.notiz : ""}`, 90);
      datei.set(`${ordner}/Fotos/${eindeutig(fotoBelegt, name, ".jpg")}`, { quelle: q });
    }

    // Dokumente (in der App über "In Drive speichern" abgelegt)
    const dOrdner = path.join(dokOrdner, b.id);
    if (fs.existsSync(dOrdner)) {
      for (const n of fs.readdirSync(dOrdner)) {
        if (!/\.(pdf|html)$/i.test(n)) continue;
        datei.set(`${ordner}/Dokumente/${n}`, { quelle: path.join(dOrdner, n) });
        // zusätzlich beim Kunden ablegen
        const art = /^angebot/i.test(n) ? "Angebote" : /^rechnung/i.test(n) ? "Rechnungen" : "Aufstellungen";
        if (b.kunde) {
          const neu = Date.now() - fs.statSync(path.join(dOrdner, n)).mtimeMs < HALBES_JAHR;
          datei.set(`Kunden/${kundenOrdner(ziel, b.kunde, neu)}/${art}/${n}`, { quelle: path.join(dOrdner, n) });
        }
      }
    }

    // Übersicht
    const z = [];
    z.push(b.name || "Baustelle", "=".repeat(Math.max(10, (b.name || "Baustelle").length)), "");
    for (const [k, l] of [["kunde", "Kunde"], ["adresse", "Adresse"], ["telefon", "Telefon"], ["status", "Status"],
      ["beginn", "Beginn"], ["ende", "Fertig bis"], ["baugenehmigung", "Baugenehmigung"], ["bauparzelle", "Bauparzelle"]]) {
      if (b[k]) z.push(`${(l + ":").padEnd(16)}${k === "beginn" || k === "ende" ? dDatum(b[k]) : b[k]}`);
    }
    if (b.notiz) z.push("", "Notizen:", b.notiz);

    const stunden = von("stunden");
    if (stunden.length) {
      const summe = stunden.reduce((a, s) => a + (zahl(s.stunden) || 0), 0);
      z.push("", `Stunden (gesamt ${komma(summe, 2)} h)`, "-".repeat(30));
      for (const s of stunden) z.push(`${dDatum(s.datum)}  ${komma(zahl(s.stunden) || 0).padStart(6)} h  ${[s.person, s.taetigkeit].filter(Boolean).join(" – ")}`);
    }
    const material = von("material");
    if (material.length) {
      z.push("", "Material", "-".repeat(30));
      for (const m of material) z.push(`${dDatum(m.datum)}  ${[komma(zahl(m.menge)), m.einheit].filter(Boolean).join(" ").padStart(12)}  ${m.bezeichnung || ""}${m.notiz ? " (" + m.notiz + ")" : ""}`);
    }
    const masse = alle.filter((r) => r.typ === "mass" && r.baustelleId === b.id);
    if (masse.length) {
      z.push("", "Maße", "-".repeat(30));
      for (const m of masse) {
        const fl = zahl(m.flaeche) ?? (zahl(m.laenge) != null && zahl(m.breite) != null ? zahl(m.laenge) * zahl(m.breite) * (zahl(m.anzahl) || 1) : null);
        const werte = [m.laenge, m.breite, m.hoehe].filter((x) => x !== undefined && x !== "").join(" × ");
        z.push(`${[m.bereich, m.bezeichnung].filter(Boolean).join(" – ")}: ${werte ? werte + " m" : ""}${fl != null ? `  (${komma(fl)} m²)` : ""}${m.notiz ? "  " + m.notiz : ""}`);
      }
    }
    const buchungen = von("buchung");
    if (buchungen.length) {
      const ein = buchungen.filter((x) => x.richtung === "ein").reduce((a, x) => a + (zahl(x.betrag) || 0), 0);
      const aus = buchungen.filter((x) => x.richtung !== "ein").reduce((a, x) => a + (zahl(x.betrag) || 0), 0);
      z.push("", "Geld", "-".repeat(30), `Einnahmen: ${euro(ein)}`, `Ausgaben:  ${euro(aus)}`, `Ergebnis:  ${euro(ein - aus)}`);
    }
    z.push("", `Stand: ${new Date().toLocaleString("de-DE")}`);
    datei.set(`${ordner}/Übersicht.txt`, { text: BOM + z.join("\r\n") + "\r\n" });
  }

  // --- Geld ---
  const buchungen = nach("buchung").sort((a, c) => String(a.datum || "").localeCompare(String(c.datum || "")));
  const rechnungen = nach("rechnung").sort((a, c) => String(a.datum || "").localeCompare(String(c.datum || "")));
  const jahr = (x) => (/^\d{4}/.test(x.datum || "") ? x.datum.slice(0, 4) : "ohne Datum");

  // Kassenzettel: Name aus der Buchung/Rechnung, die den Beleg verwendet
  const belegBelegt = new Set();
  for (const beleg of nach("beleg").sort((a, c) => String(a.datum || "").localeCompare(String(c.datum || "")))) {
    const q = fotoDatei(beleg.id);
    if (!fs.existsSync(q)) continue;
    const x = buchungen.find((y) => y.belegId === beleg.id) || rechnungen.find((y) => y.belegId === beleg.id) || {};
    const b = zahl(x.betrag);
    const name = dateiname([x.datum || beleg.datum || "ohne Datum", x.partner || x.kategorie, b != null ? euro(b) : ""].filter(Boolean).join("_"), 90);
    datei.set(`Geld/Kassenzettel/${eindeutig(belegBelegt, name, ".jpg")}`, { quelle: q });
  }

  const ZA = { bar: "Bar", karte: "Karte", ueberweisung: "Überweisung", lastschrift: "Lastschrift", online: "Online" };
  for (const j of [...new Set(buchungen.map(jahr))]) {
    const zeilen = [["Datum", "Einnahme", "Ausgabe", "MwSt. %", "Zahlungsart", "Kategorie", "Bei wem", "Text", "Baustelle", "Beleg"]];
    for (const x of buchungen.filter((y) => jahr(y) === j)) {
      const b = zahl(x.betrag);
      zeilen.push([dDatum(x.datum), x.richtung === "ein" ? komma(b) : "", x.richtung === "ein" ? "" : komma(b), x.mwst ?? "",
        ZA[x.zahlungsart] || x.zahlungsart || "", x.kategorie || "", x.partner || "", x.text || "", bName.get(x.baustelleId) || "", x.belegId ? "ja" : ""]);
    }
    datei.set(`Geld/Kassenbuch ${j}.csv`, { text: csv(zeilen) });
  }
  for (const j of [...new Set(rechnungen.map(jahr))]) {
    const zeilen = [["Datum", "Art", "Nummer", "Kunde / Lieferant", "Betrag", "MwSt. %", "Fällig", "Bezahlt am", "Kategorie", "Text", "Baustelle"]];
    for (const x of rechnungen.filter((y) => jahr(y) === j)) {
      zeilen.push([dDatum(x.datum), x.richtung === "ausgang" ? "an Kunden" : "von Lieferant", x.nummer || "", x.partner || "", komma(zahl(x.betrag)),
        x.mwst ?? "", dDatum(x.faellig), dDatum(x.bezahltAm), x.kategorie || "", x.text || "", bName.get(x.baustelleId) || ""]);
    }
    datei.set(`Geld/Rechnungen ${j}.csv`, { text: csv(zeilen) });
  }

  // --- Sicherungen ---
  if (fs.existsSync(sicherungOrdner)) {
    for (const n of fs.readdirSync(sicherungOrdner)) if (/^daten-\d{4}-\d{2}-\d{2}\.json$/.test(n)) datei.set(`Sicherungen/${n}`, { quelle: path.join(sicherungOrdner, n) });
  }
  return datei;
}

// ---------- Abgleich mit dem Ordner ----------
function abgleichen(ziel, gewuenscht) {
  const mPfad = path.join(ziel, MANIFEST);
  let alt = {};
  try { alt = JSON.parse(fs.readFileSync(mPfad, "utf8")).dateien || {}; } catch {}
  const neu = {};
  let geschrieben = 0, geloescht = 0;
  const absolut = (rel) => {
    const p = path.resolve(ziel, ...rel.split("/"));
    if (!p.startsWith(path.resolve(ziel) + path.sep)) throw new Error("Pfad außerhalb des Spiegels: " + rel);
    return p;
  };

  // Ein Kunden-Ordner, der ins Archiv (oder zurück) verschoben wurde, enthält weiter unsere Dateien
  const umgezogen = (rel) => {
    const m = rel.match(/^Kunden\/(?:_Abgeschlossen\/)?(.+)$/);
    if (!m) return null;
    return ["Kunden/" + m[1], "Kunden/_Abgeschlossen/" + m[1]].find((k) => k !== rel && k in alt) || null;
  };

  for (const [rel, q] of gewuenscht) {
    const p = absolut(rel);
    const frueher = rel in alt ? rel : umgezogen(rel);
    // Eine fremde Datei mit gleichem Namen (nicht von uns angelegt) wird nie überschrieben
    if (!frueher && fs.existsSync(p)) { if (!fremdGemeldet.has(rel)) { fremdGemeldet.add(rel); console.log(`[Drive] übersprungen, Datei gibt es schon: ${rel}`); } continue; }
    let kennung;
    if (q.text != null) kennung = "t:" + require("crypto").createHash("sha1").update(q.text.replace(/Stand: .*/, "")).digest("hex");
    else { const st = fs.statSync(q.quelle); kennung = `f:${st.size}:${Math.round(st.mtimeMs)}`; }
    const vorher = alt[frueher];
    if (vorher !== kennung || !fs.existsSync(p)) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      if (q.text != null) fs.writeFileSync(p, q.text);
      else fs.copyFileSync(q.quelle, p);
      geschrieben++;
    }
    neu[rel] = kennung;
  }
  // Nur selbst angelegte Dateien entfernen, die nicht mehr gebraucht werden
  const ordner = new Set();
  for (const rel of Object.keys(alt)) {
    if (rel in neu) continue;
    try { fs.unlinkSync(absolut(rel)); geloescht++; } catch {}
    for (let d = path.posix.dirname(rel); d !== "."; d = path.posix.dirname(d)) ordner.add(d);
  }
  // leere Ordner aufräumen (tiefste zuerst); nicht leere bleiben stehen
  for (const d of [...ordner].sort((a, b) => b.length - a.length)) { try { fs.rmdirSync(absolut(d)); } catch {} }

  fs.writeFileSync(mPfad, JSON.stringify({ hinweis: "Von der Baustellen-App verwaltet. Nicht löschen.", dateien: neu }, null, 1));
  return { geschrieben, geloescht, gesamt: gewuenscht.size };
}

// ---------- Öffentliche Schnittstelle ----------
function starten({ ziel, holen }) {
  if (!ziel) return { anstossen() {}, aktiv: false };
  let timer = null, laeuft = false, nochmal = false;
  const lauf = () => {
    if (laeuft) { nochmal = true; return; }
    laeuft = true;
    try {
      if (!fs.existsSync(ziel)) fs.mkdirSync(ziel, { recursive: true });
      const erg = abgleichen(ziel, soll({ ...holen(), ziel }));
      if (erg.geschrieben || erg.geloescht) console.log(`[Drive] ${erg.geschrieben} Datei(en) aktualisiert, ${erg.geloescht} entfernt (${erg.gesamt} gesamt)`);
    } catch (e) {
      console.error("[Drive] Spiegel fehlgeschlagen:", e.message);
    } finally {
      laeuft = false;
      if (nochmal) { nochmal = false; anstossen(); }
    }
  };
  const anstossen = (ms = 5000) => { clearTimeout(timer); timer = setTimeout(lauf, ms); };
  anstossen(1000);
  return { anstossen, aktiv: true };
}

module.exports = { starten, dateiname, soll, abgleichen };
