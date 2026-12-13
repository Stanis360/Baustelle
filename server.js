#!/usr/bin/env node
// =====================================================================
//  Baustellen-Sync-Server
//  Läuft auf dem PC zu Hause. Liefert die App aus und gleicht die Daten
//  aller Geräte ab. Benötigt nur Node.js (ab Version 18), keine Pakete.
//
//  Start:   node server.js
//  Optional (Umgebungsvariablen):
//    PORT=8080            Port des Servers
//    PASSWORT=geheim      Sync nur mit diesem Passwort erlauben
//    DATEN=./daten        Ordner für die Daten und Sicherungen
//    DRIVE_ORDNER=...     Sortierte Kopie für Google Drive, z.B. "G:\Meine Ablage\Arbeit"
// =====================================================================
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");

const PORT = Number(process.env.PORT) || 8080;
const PASSWORT = process.env.PASSWORT || "";
const DATEN_ORDNER = path.resolve(__dirname, process.env.DATEN || "daten");
const APP_ORDNER = path.join(__dirname, "app");
const DATEI = path.join(DATEN_ORDNER, "daten.json");
const FOTO_ORDNER = path.join(DATEN_ORDNER, "fotos");
const MAX_SICHERUNGEN = 30;
const ki = require("./ki");
const drive = require("./drive");
const DOK_ORDNER = path.join(DATEN_ORDNER, "dokumente");
const DRIVE_ORDNER = process.env.DRIVE_ORDNER ? path.resolve(process.env.DRIVE_ORDNER) : "";

fs.mkdirSync(FOTO_ORDNER, { recursive: true });
ki.init(DATEN_ORDNER);
const fotoDatei = (id) => path.join(FOTO_ORDNER, id + ".jpg");
const ID_OK = /^[A-Za-z0-9]{8,64}$/;

// ---------- Datenbestand ----------
// { seq: Zähler, records: { id: datensatz } }
// Jeder Datensatz hat: id, typ, updatedAt (ms), dev (Geräte-ID), deleted, _seq
let bestand = { seq: 0, records: {} };
if (fs.existsSync(DATEI)) {
  try {
    bestand = JSON.parse(fs.readFileSync(DATEI, "utf8"));
  } catch (e) {
    console.error("FEHLER: daten.json ist beschädigt. Bitte eine Sicherung aus dem Ordner 'daten' zurückkopieren.");
    process.exit(1);
  }
}

let speichernGeplant = null;
function speichern() {
  clearTimeout(speichernGeplant);
  speichernGeplant = setTimeout(() => {
    const tmp = DATEI + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(bestand));
    fs.renameSync(tmp, DATEI);
    tagesSicherung();
    spiegel.anstossen();
  }, 300);
}

// Einmal pro Tag eine Kopie in daten/sicherungen/ ablegen, die letzten 30 behalten
function tagesSicherung() {
  const ordner = path.join(DATEN_ORDNER, "sicherungen");
  fs.mkdirSync(ordner, { recursive: true });
  const ziel = path.join(ordner, `daten-${new Date().toISOString().slice(0, 10)}.json`);
  if (!fs.existsSync(ziel)) fs.copyFileSync(DATEI, ziel);
  const alle = fs.readdirSync(ordner).filter((f) => f.startsWith("daten-")).sort();
  for (const alt of alle.slice(0, Math.max(0, alle.length - MAX_SICHERUNGEN))) fs.unlinkSync(path.join(ordner, alt));
}

// ---------- Drive-Spiegel ----------
if (DRIVE_ORDNER && path.resolve(DRIVE_ORDNER).startsWith(DATEN_ORDNER)) {
  console.error("FEHLER: DRIVE_ORDNER darf nicht im Daten-Ordner liegen.");
  process.exit(1);
}
const spiegel = drive.starten({
  ziel: DRIVE_ORDNER,
  holen: () => ({ records: bestand.records, fotoDatei, dokOrdner: DOK_ORDNER, sicherungOrdner: path.join(DATEN_ORDNER, "sicherungen") }),
});

// ---------- Dokumente als PDF ----------
// Edge (auf jedem Windows-PC dabei) oder Chrome druckt die Seite ohne Fenster als PDF.
function browserFinden() {
  const kandidaten = [
    process.env.BROWSER_PFAD,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"),
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ];
  return kandidaten.find((k) => k && fs.existsSync(k)) || "";
}
function alsPdf(htmlDatei, pdfDatei) {
  const browser = browserFinden();
  if (!browser) return Promise.resolve(false);
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), "baustelle-pdf-"));
  const args = ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run", "--no-pdf-header-footer", "--print-to-pdf-no-header",
    `--user-data-dir=${profil}`, `--print-to-pdf=${pdfDatei}`, require("url").pathToFileURL(htmlDatei).href];
  return new Promise((ok) => execFile(browser, args, { timeout: 60000, windowsHide: true }, () => {
    fs.rm(profil, { recursive: true, force: true }, () => {});
    ok(fs.existsSync(pdfDatei) && fs.statSync(pdfDatei).size > 0);
  }));
}
async function dokumentSpeichern({ baustelleId, name, html }) {
  if (!ID_OK.test(baustelleId || "")) throw new Error("Ungültige Baustelle");
  if (typeof html !== "string" || !html) throw new Error("Kein Inhalt");
  const ordner = path.join(DOK_ORDNER, baustelleId);
  fs.mkdirSync(ordner, { recursive: true });
  const basis = drive.dateiname(name || "Dokument");
  const tmp = path.join(os.tmpdir(), `baustelle-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmp, html);
  try {
    const pdf = path.join(ordner, basis + ".pdf");
    const neu = pdf + ".neu.pdf";
    if (await alsPdf(tmp, neu)) {
      fs.renameSync(neu, pdf);
      fs.rmSync(path.join(ordner, basis + ".html"), { force: true });
      return { datei: basis + ".pdf", pdf: true };
    }
    fs.rmSync(neu, { force: true });
    fs.copyFileSync(tmp, path.join(ordner, basis + ".html"));
    return { datei: basis + ".html", pdf: false };
  } finally {
    fs.rmSync(tmp, { force: true });
    spiegel.anstossen(500);
  }
}

// Neuer gewinnt (Zeitstempel), bei Gleichstand entscheidet die Geräte-ID
function istNeuer(a, b) {
  if (!b) return true;
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
  return String(a.dev || "") > String(b.dev || "");
}

function sync({ since = 0, changes = [] }) {
  let geaendert = false;
  for (const rec of changes) {
    if (!rec || typeof rec.id !== "string" || typeof rec.updatedAt !== "number") continue;
    if (istNeuer(rec, bestand.records[rec.id])) {
      const { dirty, ...sauber } = rec;
      bestand.records[rec.id] = { ...sauber, _seq: ++bestand.seq };
      geaendert = true;
      // Gelöschtes Foto: Bilddatei in den Unterordner "geloescht" verschieben (nicht sofort weg)
      if (rec.typ === "foto" && rec.deleted && ID_OK.test(rec.id) && fs.existsSync(fotoDatei(rec.id))) {
        fs.mkdirSync(path.join(FOTO_ORDNER, "geloescht"), { recursive: true });
        fs.renameSync(fotoDatei(rec.id), path.join(FOTO_ORDNER, "geloescht", rec.id + ".jpg"));
      }
    }
  }
  if (geaendert) speichern();
  // In Portionen ausliefern, damit langsame Verbindungen (Handy unterwegs) nicht abbrechen
  const neu = Object.values(bestand.records).filter((r) => r._seq > since).sort((a, b) => a._seq - b._seq);
  const PORTION = 200;
  if (neu.length > PORTION) {
    const teil = neu.slice(0, PORTION);
    return { seq: teil[teil.length - 1]._seq, records: teil, mehr: true, rest: neu.length - PORTION };
  }
  return { seq: bestand.seq, records: neu };
}

// ---------- HTTP ----------
const TYPEN = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon",
};

function antwort(res, status, daten) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(daten));
}

function body(req) {
  return new Promise((ok, fehler) => {
    const teile = [];
    let groesse = 0;
    req.on("data", (c) => {
      groesse += c.length;
      if (groesse > 50 * 1024 * 1024) { fehler(new Error("zu groß")); req.destroy(); }
      teile.push(c);
    });
    req.on("end", () => ok(Buffer.concat(teile)));
    req.on("error", fehler);
  });
}

const server = http.createServer(async (req, res) => {
  // Erlaubt den Sync auch, wenn die App von einer anderen Adresse geladen wurde
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Passwort");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  const url = new URL(req.url, "http://x");

  if (url.pathname.startsWith("/api/")) {
    if (PASSWORT && req.headers["x-passwort"] !== PASSWORT) return antwort(res, 401, { fehler: "Falsches Passwort" });
    if (url.pathname === "/api/ping") return antwort(res, 200, { ok: true, seq: bestand.seq });
    if (url.pathname === "/api/sync" && req.method === "POST") {
      try {
        const daten = JSON.parse((await body(req)).toString("utf8"));
        const erg = sync(daten);
        const anz = (daten.changes || []).length;
        if (anz) console.log(`${new Date().toLocaleTimeString("de-DE")}  ${anz} Änderung(en) empfangen`);
        return antwort(res, 200, erg);
      } catch (e) {
        return antwort(res, 400, { fehler: String(e.message || e) });
      }
    }
    // ---------- KI-Assistent ----------
    if (url.pathname === "/api/ki/status") return antwort(res, 200, ki.status());
    if (url.pathname === "/api/ki/schluessel" && req.method === "POST") {
      try {
        ki.schluesselSpeichern(JSON.parse((await body(req)).toString("utf8")).apiKey);
        return antwort(res, 200, ki.status());
      } catch (e) {
        return antwort(res, 400, { fehler: e.message });
      }
    }
    const kiAuftrag = { "/api/ki/plan": ki.planAuslesen, "/api/ki/angebot": ki.angebotAuslesen, "/api/ki/ueberweisungen": ki.ueberweisungenAuslesen }[url.pathname];
    if (kiAuftrag && req.method === "POST") {
      try {
        const daten = JSON.parse((await body(req)).toString("utf8"));
        console.log(`${new Date().toLocaleTimeString("de-DE")}  KI-Auswertung gestartet (${url.pathname.split("/").pop()}, ${Math.round((daten.datei || "").length / 1365)} KB)`);
        return antwort(res, 200, await kiAuftrag(daten));
      } catch (e) {
        if (e instanceof ki.KiFehler) return antwort(res, e.status, { fehler: e.message });
        console.error("KI-Fehler:", e);
        return antwort(res, 500, { fehler: "Unerwarteter Fehler bei der KI-Auswertung." });
      }
    }

    if (url.pathname === "/api/dokument" && req.method === "POST") {
      try {
        const erg = await dokumentSpeichern(JSON.parse((await body(req)).toString("utf8")));
        console.log(`${new Date().toLocaleTimeString("de-DE")}  Dokument gespeichert: ${erg.datei}`);
        return antwort(res, 200, { ok: true, ...erg, drive: spiegel.aktiv });
      } catch (e) {
        return antwort(res, 400, { fehler: String(e.message || e) });
      }
    }

    const foto = /^\/api\/foto\/([^/]+)$/.exec(url.pathname);
    if (foto) {
      const id = foto[1];
      if (!ID_OK.test(id)) return antwort(res, 400, { fehler: "Ungültige ID" });
      if (req.method === "PUT") {
        try {
          const daten = await body(req);
          if (daten[0] !== 0xff || daten[1] !== 0xd8) return antwort(res, 400, { fehler: "Kein JPEG" });
          fs.writeFileSync(fotoDatei(id) + ".tmp", daten);
          fs.renameSync(fotoDatei(id) + ".tmp", fotoDatei(id));
          console.log(`${new Date().toLocaleTimeString("de-DE")}  Foto empfangen (${Math.round(daten.length / 1024)} KB)`);
          spiegel.anstossen();
          return antwort(res, 200, { ok: true });
        } catch (e) {
          return antwort(res, 400, { fehler: String(e.message || e) });
        }
      }
      return fs.readFile(fotoDatei(id), (err, inhalt) => {
        if (err) return antwort(res, 404, { fehler: "Foto nicht vorhanden" });
        res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
        res.end(inhalt);
      });
    }
    return antwort(res, 404, { fehler: "Unbekannt" });
  }

  // Statische App-Dateien
  let datei = path.normalize(path.join(APP_ORDNER, decodeURIComponent(url.pathname)));
  if (!datei.startsWith(APP_ORDNER)) { res.writeHead(403); return res.end(); }
  if (url.pathname.endsWith("/")) datei = path.join(datei, "index.html");
  fs.readFile(datei, (err, inhalt) => {
    if (err) { res.writeHead(404); return res.end("Nicht gefunden"); }
    res.writeHead(200, { "Content-Type": TYPEN[path.extname(datei)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(inhalt);
  });
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.error(`\n  Der Server läuft schon (Port ${PORT} ist belegt).`);
    console.error("  Wahrscheinlich ist noch ein anderes Fenster \"Baustellen-Server\" offen.");
    console.error("  Dieses Fenster einfach schließen - oder das alte schließen und neu starten.\n");
    process.exit(1);
  }
  throw e;
});

server.listen(PORT, "0.0.0.0", () => {
  const adressen = Object.values(os.networkInterfaces()).flat()
    .filter((a) => a && a.family === "IPv4" && !a.internal).map((a) => a.address);
  console.log("\n  Baustellen-Server läuft.\n");
  console.log(`  Auf diesem PC:        http://localhost:${PORT}`);
  for (const a of adressen) console.log(`  Im Heimnetz (Handy):  http://${a}:${PORT}`);
  console.log(`\n  Daten liegen in:      ${DATEN_ORDNER}`);
  console.log(PASSWORT ? "  Passwortschutz:       an" : "  Passwortschutz:       aus (optional: PASSWORT=... setzen)");
  console.log(DRIVE_ORDNER ? `  Drive-Spiegel:        ${DRIVE_ORDNER}` : "  Drive-Spiegel:        aus (optional: DRIVE_ORDNER=... setzen)");
  const k = ki.status();
  console.log(`  KI-Assistent:         ${!k.paket ? "Paket fehlt (npm install)" : k.schluessel ? "bereit" : "kein API-Schlüssel (in der App unter ⚙ eintragen)"}`);
  console.log("\n  Fenster offen lassen. Beenden mit Strg+C.\n");
});
