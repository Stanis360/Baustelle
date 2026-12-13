// Geld: Einnahmen & Ausgaben, Barausgaben mit Beleg, Kassenbuch, Rechnungen (an Kunden / von Lieferanten), Abos.
// Alles sind normale Datensätze im Gerätespeicher und werden wie Baustellen synchronisiert:
//   typ "buchung":  jede tatsächliche Geldbewegung (bar, Karte, Überweisung …), optional zu einer Baustelle
//   typ "rechnung": richtung "ausgang" (an Kunden) oder "eingang" (von Lieferanten), offen oder bezahlt
//   typ "abo":      regelmäßige Zahlung; fällige Zahlungen werden automatisch als Buchung eingetragen
//   typ "beleg":    Foto eines Kassenzettels / einer Rechnung (Vorschau im Datensatz, großes Bild wie bei Fotos)
import * as store from "./store.js";
import * as preise from "./preise.js";
import * as fotos from "./fotos.js";
import * as ki from "./ki.js";
import { firma } from "./dokument.js";
import { $, esc, euro, heute, formular, herunterladen, dialog } from "./ui.js";

let zeigen = () => {};
export function init(o) { zeigen = o.zeigen; }

// ---------------------------------------------------------------------
//  Stammdaten
// ---------------------------------------------------------------------
export const ZAHLUNGSARTEN = {
  bar: ["💶", "Bar"],
  karte: ["💳", "Karte (Bancomat/Kredit)"],
  ueberweisung: ["🏦", "Überweisung"],
  lastschrift: ["🔁", "Lastschrift / Dauerauftrag"],
  online: ["📱", "PayPal / online"],
};
const ZA_OPT = Object.entries(ZAHLUNGSARTEN).map(([k, [s, n]]) => [k, `${s} ${n}`]);
const INTERVALLE = { woche: ["wöchentlich", 0], monat: ["monatlich", 1], quartal: ["vierteljährlich", 3], halbjahr: ["halbjährlich", 6], jahr: ["jährlich", 12] };
const MWST_SAETZE = ["22", "10", "5", "4", "0"];
// Auswahl der MwSt.-Sätze; der Standard aus den Firmendaten und der aktuelle Wert sind immer dabei
const eindeutigeSaetze = (l) => [...new Set(l.filter((x) => x !== "" && geld(x) != null).map((x) => String(geld(x))))].sort((a, b) => b - a);
const mwstOpt = (aktuell) => eindeutigeSaetze([standardMwst(), String(aktuell ?? ""), ...MWST_SAETZE])
  .map((k) => [k, k === "0" ? "0 % / ohne" : `${k.replace(".", ",")} %${k === standardMwst() ? " (Standard)" : ""}`]);

const KAT_AUS = [
  "Material", "Werkzeug & Geräte", "Gerätemiete", "Subunternehmer", "Entsorgung & Container", "Fahrzeug & Tanken",
  "Löhne", "Versicherung", "Telefon & Internet", "Software & Abos", "Miete", "Büro", "Werbung", "Steuern & Abgaben",
  "Bank & Gebühren", "Verpflegung", "Privatentnahme", "Sonstiges",
];
const KAT_EIN = ["Rechnung Kunde", "Anzahlung / Akonto", "Barverkauf", "Erstattung", "Privateinlage", "Sonstiges"];
// zählen zur Kasse, aber nicht zum Geschäftsergebnis
const NICHT_ERGEBNIS = ["Privatentnahme", "Privateinlage", "Anfangsbestand"];

// ---------------------------------------------------------------------
//  Rechnen & Datum
// ---------------------------------------------------------------------
const geld = (v) => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  let s = String(v).replace(/\s|€/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
};
const betrag = (x) => geld(x.betrag) || 0;
const summe = (l) => l.reduce((a, x) => a + betrag(x), 0);
const rund = (n) => Math.round(n * 100) / 100;
const steuer = (x) => { const p = geld(x.mwst) || 0; return betrag(x) * p / (100 + p); };
const pad = (n) => String(n).padStart(2, "0");
const ds = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const teile = (s) => s.split("-").map(Number);
const letzterTag = (y, m) => new Date(y, m, 0).getDate();
const plusTage = (s, n) => { const [y, m, d] = teile(s); const x = new Date(y, m - 1, d + n); return ds(x.getFullYear(), x.getMonth() + 1, x.getDate()); };
function plusMonate(s, k) {
  const [y, m, d] = teile(s);
  const z = m - 1 + k, yy = y + Math.floor(z / 12), mm = (z % 12) + 1;
  return ds(yy, mm, Math.min(d, letzterTag(yy, mm)));
}
const tageBis = (s) => Math.round((new Date(s + "T12:00") - new Date(heute() + "T12:00")) / 864e5);
const kurz = (s) => (s ? new Date(s + "T12:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) : "");
const lang = (s) => (s ? new Date(s + "T12:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const eindeutig = (l) => [...new Set(l.filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));
const nachDatum = (a, b) => (b.datum || "").localeCompare(a.datum || "") || b.updatedAt - a.updatedAt;
const standardMwst = () => String(preise.mwst(null));
const baustelleName = (id) => store.get(id)?.name || "";

function meldung(text) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

// ---------------------------------------------------------------------
//  Abos
// ---------------------------------------------------------------------
function naechsteFaelligkeit(a, nach) {
  if (a.intervall === "woche") return plusTage(nach, 7);
  const m = INTERVALLE[a.intervall]?.[1] || 1;
  const anker = a.beginn || a.naechste;
  for (let k = 1; k < 5000; k++) { const c = plusMonate(anker, k * m); if (c > nach) return c; }
  return plusMonate(nach, m);
}
const proMonat = (a) => betrag(a) * (a.intervall === "woche" ? 52 / 12 : 1 / (INTERVALLE[a.intervall]?.[1] || 1));
const aboAktiv = (a) => !(a.gekuendigtZum && a.gekuendigtZum < heute());
function aboNaechste(a) {
  let d = a.naechste;
  for (let i = 0; d && d < heute() && i < 2000; i++) d = naechsteFaelligkeit(a, d);
  return d;
}

// Fällige Abo-Zahlungen als Buchung eintragen. Die ID ergibt sich aus Abo + Datum,
// damit zwei Geräte dieselbe Zahlung nicht doppelt anlegen (beim Sync wird es derselbe Eintrag).
let buchtGerade = false;
export async function aboBuchen() {
  if (buchtGerade) return 0;
  buchtGerade = true;
  let n = 0;
  try {
    for (const a of store.liste("abo")) {
      if (!a.autoBuchen || !a.naechste || a.naechste > heute()) continue;
      let d = a.naechste;
      for (let i = 0; d <= heute() && i < 600; i++) {
        if (a.gekuendigtZum && d > a.gekuendigtZum) break;
        const id = "abo" + a.id.slice(0, 40) + d.replace(/-/g, "");
        if (!store.get(id)) {
          await store.speichern({
            id, typ: "buchung", aboId: a.id, datum: d, richtung: a.richtung || "aus", betrag: betrag(a), mwst: a.mwst,
            kategorie: a.kategorie, text: a.name, partner: a.anbieter, zahlungsart: a.zahlungsart || "lastschrift",
          });
          n++;
        }
        d = naechsteFaelligkeit(a, d);
      }
      if (d !== a.naechste) await store.speichern({ ...a, naechste: d });
    }
  } finally {
    buchtGerade = false;
  }
  return n;
}

// ---------------------------------------------------------------------
//  Rechnungen
// ---------------------------------------------------------------------
function naechsteNummer() {
  const jahr = new Date().getFullYear();
  let max = 0;
  for (const r of store.liste("rechnung", (x) => x.richtung === "ausgang")) {
    const m = String(r.nummer || "").match(/^(\d{4})-(\d+)$/);
    if (m && +m[1] === jahr) max = Math.max(max, +m[2]);
  }
  return `${jahr}-${String(max + 1).padStart(3, "0")}`;
}

// Bezahlte Rechnung = eine Buchung (Geld rein bzw. raus). Wird bei jeder Änderung angeglichen.
async function zahlungAbgleichen(r) {
  const alt = store.liste("buchung", (b) => b.rechnungId === r.id);
  if (r.bezahltAm) {
    const soll = {
      typ: "buchung", rechnungId: r.id, baustelleId: r.baustelleId || "", datum: r.bezahltAm,
      richtung: r.richtung === "ausgang" ? "ein" : "aus", betrag: betrag(r), mwst: r.mwst, kategorie: r.kategorie,
      text: [`${r.richtung === "ausgang" ? "Rechnung" : "Lieferantenrechnung"}${r.nummer ? " " + r.nummer : ""}`, r.text].filter(Boolean).join(" · "),
      partner: r.partner, zahlungsart: r.zahlungsart || "ueberweisung",
    };
    await store.speichern(alt[0] ? { ...alt[0], ...soll } : soll);
    for (const b of alt.slice(1)) await store.loeschen(b.id);
  } else {
    for (const b of alt) await store.loeschen(b.id);
  }
}

// Aus der Rechnungs-Ansicht (Angebot / Rechnung) übernehmen
export async function rechnungAusDokument(b, { nummer, datum, betrag: summeBrutto, mwst, text }) {
  const vorhanden = store.liste("rechnung", (r) => r.richtung === "ausgang" && r.baustelleId === b.id && String(r.nummer) === String(nummer))[0];
  return rechnungBearbeiten(vorhanden || null, {
    richtung: "ausgang", baustelleId: b.id, partner: b.kunde || "", nummer, datum, betrag: summeBrutto > 0 ? String(summeBrutto).replace(".", ",") : "",
    mwst: String(mwst), faellig: plusTage(datum || heute(), 30), kategorie: "Rechnung Kunde", text: text || b.name,
  }, vorhanden ? { ...vorhanden, betrag: summeBrutto > 0 ? String(summeBrutto).replace(".", ",") : vorhanden.betrag, datum, mwst: String(mwst) } : null);
}

// ---------------------------------------------------------------------
//  Belege (Foto vom Kassenzettel / von der Rechnung)
// ---------------------------------------------------------------------
async function belegSpeichern(datei) {
  const bild = await fotos.bildLaden(datei);
  const gross = fotos.skalieren(bild, 2000);
  const blob = await new Promise((ok) => gross.toBlob(ok, "image/jpeg", 0.85));
  const thumb = fotos.skalieren(bild, 480).toDataURL("image/jpeg", 0.6);
  bild.close?.();
  const id = store.neueId();
  await store.fotoSpeichern(id, blob, true);
  await store.speichern({ id, typ: "beleg", thumb, datum: heute() });
  return id;
}

async function belegZeigen(id) {
  const rec = store.get(id);
  const url = (await fotos.grossUrl(id)) || rec?.thumb;
  if (!url) return alert("Der Beleg ist auf diesem Gerät noch nicht vorhanden (wird beim Sync geladen).");
  const el = document.createElement("div");
  el.className = "betrachter beleg-ansicht";
  el.innerHTML = `<img src="${url}" alt="Beleg"><div class="beleg-leiste"><a class="btn" href="${url}" download="beleg-${rec?.datum || ""}.jpg">⬇ Speichern</a><button class="btn" data-zu>✕ Schließen</button></div>`;
  el.querySelector("[data-zu]").onclick = () => el.remove();
  el.querySelector("img").onclick = () => el.remove();
  document.body.append(el);
}

// Beleg-Feld in ein Formular einbauen. Gibt eine Funktion zurück, die die gewählte Datei liefert.
function belegFeld(form, belegId, text = "📎 Beleg / Kassenzettel fotografieren") {
  let datei = null;
  const box = document.createElement("div");
  box.className = "beleg-feld";
  box.innerHTML = `
    <label class="btn"><span data-txt>${belegId ? "📎 Anderes Foto wählen" : text}</span><input type="file" accept="image/*" hidden></label>
    ${belegId ? `<button type="button" class="btn" data-ansehen>Beleg ansehen</button>` : ""}`;
  box.querySelector("input").onchange = (e) => {
    datei = e.target.files[0] || null;
    if (datei) box.querySelector("[data-txt]").textContent = "✓ Foto ausgewählt";
  };
  box.querySelector("[data-ansehen]")?.addEventListener("click", () => belegZeigen(belegId));
  form.querySelector(".felder").after(box);
  return () => datei;
}

function knopfEinbauen(form, text, fn) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn";
  b.textContent = text;
  b.onclick = fn;
  let reihe = form.querySelector(".dlg-extra");
  if (!reihe) {
    reihe = document.createElement("div");
    reihe.className = "knopfreihe dlg-extra";
    form.querySelector(".felder").after(reihe);
  }
  reihe.append(b);
  return b;
}

const baustellenOpt = () => [["", "– keine Baustelle (allgemein) –"], ...store.liste("baustelle").sort((a, b) => a.name.localeCompare(b.name, "de")).map((b) => [b.id, b.name])];
const kategorien = (r) => eindeutig([...(r === "ein" ? KAT_EIN : KAT_AUS), ...store.liste("buchung", (x) => x.richtung === r).map((x) => x.kategorie)]);

// ---------------------------------------------------------------------
//  Überweisungen aus Screenshots (KI liest aus, hier prüfen und übernehmen)
// ---------------------------------------------------------------------
const istDoppelt = (x) => store.liste("buchung", (b) => b.datum === x.datum && b.richtung === x.richtung && Math.abs(betrag(b) - x.betrag) < 0.005).length > 0;

export async function ausScreenshot() {
  const hinweis = `Aktuelles Jahr: ${heute().slice(0, 4)}.\nKategorien für Ausgaben: ${KAT_AUS.join(", ")}.\nKategorien für Einnahmen: ${KAT_EIN.join(", ")}.`;
  const erg = await ki.screenshotsAuslesen(hinweis);
  if (!erg) return;
  if (!erg.buchungen.length) { alert("Auf dem Screenshot wurden keine Überweisungen erkannt." + (erg.hinweise.length ? "\n\n" + erg.hinweise.join("\n") : "")); return; }
  const pos = erg.buchungen.map((b) => ({ ...b, datum: /^\d{4}-\d{2}-\d{2}$/.test(b.datum || "") ? b.datum : "", betrag: Math.abs(Number(b.betrag) || 0) }));
  const komma = (n) => (n ? n.toFixed(2).replace(".", ",") : "");
  dialog.innerHTML = `
    <form method="dialog" class="dlg ki-vorschau">
      <h3>Überweisungen erkannt</h3>
      <p class="warnbox klein">Bitte prüfen: Die KI liest die Beträge vom Screenshot. Fehler sind möglich, du kannst alles ändern. Was schon eingetragen ist (gleicher Tag, Betrag und Richtung), ist nicht angehakt und wird nicht doppelt übernommen.</p>
      ${erg.hinweise.length ? `<p class="hinweisbox klein">${erg.hinweise.map(esc).join("<br>")}</p>` : ""}
      <div class="ki-optionen">
        <label class="feld"><span>Baustelle (für alle)</span><select name="baustelleId">${baustellenOpt().map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join("")}</select></label>
        <label class="feld halb"><span>MwSt. im Betrag</span><select name="mwst">${mwstOpt("0").map(([k, l]) => `<option value="${esc(k)}" ${k === "0" ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
        <label class="feld check halb"><input type="checkbox" name="beleg" checked><span>Screenshot als Beleg speichern</span></label>
      </div>
      <div class="ki-tabelle bank">
        <div class="ki-zeile ki-kopf"><span></span><span>Datum</span><span>Betrag €</span><span>Art</span></div>
        ${pos.map((p, i) => {
          const doppelt = p.datum && istDoppelt(p);
          return `
          <div class="ki-zeile" data-i="${i}">
            <input type="checkbox" name="an" ${doppelt || !p.betrag ? "" : "checked"} aria-label="übernehmen">
            <input name="datum" type="date" value="${esc(p.datum)}">
            <input name="betrag" inputmode="decimal" value="${komma(p.betrag)}">
            <select name="richtung"><option value="aus" ${p.richtung !== "ein" ? "selected" : ""}>− Ausgabe</option><option value="ein" ${p.richtung === "ein" ? "selected" : ""}>＋ Einnahme</option></select>
            <input name="partner" class="breit" value="${esc(p.partner || "")}" placeholder="Bei wem / von wem">
            <input name="text" class="breit" value="${esc(p.verwendungszweck || "")}" placeholder="Wofür?">
            <input name="kategorie" class="breit" list="dl-ki-kat" value="${esc(p.kategorie || "")}" placeholder="Kategorie">
            <small class="ki-quelle ${doppelt ? "unsicher" : p.unsicher ? "mittel" : "gut"}">${[doppelt && "schon eingetragen", ZAHLUNGSARTEN[p.zahlungsart]?.[1], p.unsicher, erg.dateien.length > 1 && `Bild ${p.datei + 1}`].filter(Boolean).map(esc).join(" · ")}</small>
          </div>`;
        }).join("")}
      </div>
      <datalist id="dl-ki-kat">${eindeutig([...KAT_AUS, ...KAT_EIN]).map((k) => `<option value="${esc(k)}">`).join("")}</datalist>
      <p class="dlg-info" data-info></p>
      <div class="dlg-knoepfe"><span class="platz"></span>
        <button type="button" class="btn" data-abbrechen>Abbrechen</button>
        <button type="submit" class="btn primaer">Übernehmen</button>
      </div>
    </form>`;
  const form = $("form", dialog);
  const zeilen = () => [...form.querySelectorAll(".ki-zeile[data-i]")];
  const lesen = (z) => {
    const f = (n) => z.querySelector(`[name=${n}]`);
    return { p: pos[z.dataset.i], an: f("an").checked, datum: f("datum").value, betrag: geld(f("betrag").value) || 0, richtung: f("richtung").value,
      partner: f("partner").value.trim(), text: f("text").value.trim(), kategorie: f("kategorie").value.trim() };
  };
  const info = () => {
    const r = zeilen().map(lesen).filter((x) => x.an);
    const ein = r.filter((x) => x.richtung === "ein").reduce((a, x) => a + x.betrag, 0), aus = r.filter((x) => x.richtung === "aus").reduce((a, x) => a + x.betrag, 0);
    $("[data-info]", form).textContent = `${r.length} von ${pos.length} übernehmen · Einnahmen ${euro(ein)} · Ausgaben ${euro(aus)}`;
  };
  form.addEventListener("input", info);
  form.addEventListener("change", info);
  $("[data-abbrechen]", form).onclick = () => dialog.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const r = zeilen().map(lesen).filter((x) => x.an);
    const fehlt = r.filter((x) => !x.datum || !(x.betrag > 0));
    if (fehlt.length) { alert(`Bei ${fehlt.length} Zeile(n) fehlt das Datum oder der Betrag. Bitte ergänzen oder das Häkchen entfernen.`); return; }
    if (!r.length) return dialog.close();
    const knopf = form.querySelector("[type=submit]");
    knopf.disabled = true;
    knopf.textContent = "Wird gespeichert …";
    // Jeder Screenshot wird höchstens einmal als Beleg gespeichert und von allen seinen Buchungen verwendet
    const belege = new Map();
    for (const x of r) {
      let belegId = "";
      if (form.beleg.checked && erg.dateien[x.p.datei]?.type.startsWith("image/")) {
        if (!belege.has(x.p.datei)) belege.set(x.p.datei, await belegSpeichern(erg.dateien[x.p.datei]).catch(() => ""));
        belegId = belege.get(x.p.datei);
      }
      await store.speichern({
        typ: "buchung", datum: x.datum, richtung: x.richtung, betrag: x.betrag, mwst: form.mwst.value, baustelleId: form.baustelleId.value,
        kategorie: x.kategorie, partner: x.partner, text: x.text, zahlungsart: ZAHLUNGSARTEN[x.p.zahlungsart] ? x.p.zahlungsart : "ueberweisung", belegId,
      });
    }
    dialog.close();
    meldung(`${r.length} Buchung${r.length === 1 ? "" : "en"} übernommen`);
    zeigen();
  };
  dialog.onclose = null;
  info();
  dialog.showModal();
}

// ---------------------------------------------------------------------
//  Formulare
// ---------------------------------------------------------------------
export async function buchungBearbeiten(x, vorgabe = {}) {
  if (x?.rechnungId && store.get(x.rechnungId)) return rechnungBearbeiten(store.get(x.rechnungId));
  const w = x || { datum: heute(), richtung: "aus", zahlungsart: "bar", mwst: standardMwst(), ...vorgabe };
  let dateiHolen = () => null;
  const erg = await formular({
    titel: x ? "Buchung bearbeiten" : w.richtung === "ein" ? "Neue Einnahme" : "Neue Ausgabe",
    werte: { ...w, betrag: w.betrag != null ? String(w.betrag).replace(".", ",") : "" },
    loeschbar: !!x,
    felder: [
      { n: "richtung", l: "Art", typ: "select", opt: [["aus", "Ausgabe – Geld raus"], ["ein", "Einnahme – Geld rein"]] },
      { n: "betrag", l: "Betrag in € (brutto)", typ: "zahl", pflicht: true, halb: true, platzhalter: "0,00" },
      { n: "datum", l: "Datum", typ: "date", pflicht: true, halb: true },
      { n: "text", l: "Wofür?", platzhalter: "z.B. Silikon, Schrauben, Kaffee, Diesel" },
      { n: "baustelleId", l: "Baustelle", typ: "select", opt: baustellenOpt() },
      { n: "kategorie", l: "Kategorie", halb: true, liste: kategorien(w.richtung) },
      { n: "partner", l: "Wo / bei wem?", halb: true, liste: eindeutig([...store.liste("buchung").map((b) => b.partner), ...preise.artikel().map((a) => a.lieferant)]), platzhalter: "z.B. Baumarkt" },
      { n: "zahlungsart", l: "Bezahlt mit", typ: "select", opt: ZA_OPT, halb: true },
      { n: "mwst", l: "MwSt. im Betrag", typ: "select", opt: mwstOpt(w.mwst), halb: true },
    ],
    beiStart(form) {
      dateiHolen = belegFeld(form, x?.belegId);
      if (x?.aboId) knopfEinbauen(form, "🔁 Zum Abo", () => { form.querySelector("[data-abbrechen]").click(); location.hash = "#/geld/abos"; });
    },
    beiEingabe(form, feld) {
      if (feld === "richtung" && form.querySelector("#dl-kategorie")) form.querySelector("#dl-kategorie").innerHTML = kategorien(form.richtung.value).map((k) => `<option value="${esc(k)}">`).join("");
    },
  });
  if (!erg) return;
  if (erg.__loeschen) { await store.loeschen(x.id); return zeigen(); }
  const b = geld(erg.betrag);
  if (!(b > 0)) { alert("Bitte einen Betrag größer als 0 eingeben. Ob Ausgabe oder Einnahme, stellst du unter „Art“ ein."); return; }
  const datei = dateiHolen();
  const belegId = datei ? await belegSpeichern(datei) : x?.belegId || "";
  await store.speichern({ ...(x || { typ: "buchung" }), ...erg, betrag: b, belegId });
  meldung(`${erg.richtung === "ein" ? "Einnahme" : "Ausgabe"} ${euro(b)} gespeichert`);
  zeigen();
}

export async function rechnungBearbeiten(r, vorgabe = {}, ueberschreiben = null) {
  const r0 = r?.richtung || vorgabe.richtung || "ausgang";
  const w = ueberschreiben || r || {
    richtung: r0, datum: heute(), faellig: plusTage(heute(), 30), mwst: standardMwst(),
    nummer: r0 === "ausgang" ? naechsteNummer() : "", kategorie: r0 === "ausgang" ? "Rechnung Kunde" : "Material", ...vorgabe,
  };
  const partner = (ri) => eindeutig([
    ...(ri === "ausgang" ? store.liste("baustelle").map((b) => b.kunde) : preise.artikel().map((a) => a.lieferant)),
    ...store.liste("rechnung", (x) => x.richtung === ri).map((x) => x.partner),
  ]);
  const kat = (ri) => kategorien(ri === "ausgang" ? "ein" : "aus");
  let dateiHolen = () => null;
  const erg = await formular({
    titel: r ? `Rechnung${r.nummer ? " " + r.nummer : ""}` : r0 === "ausgang" ? "Rechnung an Kunden" : "Rechnung von Lieferanten",
    werte: { ...w, betrag: w.betrag != null ? String(w.betrag).replace(".", ",") : "" },
    loeschbar: !!r,
    felder: [
      { n: "richtung", l: "Art", typ: "select", opt: [["ausgang", "An Kunden – ich bekomme Geld"], ["eingang", "Von Lieferanten – ich muss zahlen"]] },
      { n: "partner", l: "Kunde / Lieferant", pflicht: true, liste: partner(w.richtung) },
      { n: "nummer", l: "Rechnungsnummer", halb: true },
      { n: "datum", l: "Rechnungsdatum", typ: "date", pflicht: true, halb: true },
      { n: "baustelleId", l: "Baustelle", typ: "select", opt: baustellenOpt() },
      { n: "text", l: "Wofür?", platzhalter: "z.B. Fliesen Bad, Akonto 1" },
      { n: "betrag", l: "Betrag in € (brutto)", typ: "zahl", pflicht: true, halb: true },
      { n: "mwst", l: "MwSt. im Betrag", typ: "select", opt: mwstOpt(w.mwst), halb: true },
      { n: "faellig", l: "Zahlbar bis", typ: "date", halb: true },
      { n: "kategorie", l: "Kategorie", halb: true, liste: kat(w.richtung) },
      { n: "bezahltAm", l: "Bezahlt am (leer = offen)", typ: "date", halb: true },
      { n: "zahlungsart", l: "Bezahlt mit", typ: "select", opt: [["", "—"], ...ZA_OPT], halb: true },
      { n: "notiz", l: "Notizen", typ: "textarea" },
    ],
    beiStart(form) {
      dateiHolen = belegFeld(form, r?.belegId, "📎 Rechnung fotografieren");
      if (!r?.bezahltAm) knopfEinbauen(form, "✓ Heute bezahlt", () => {
        form.bezahltAm.value = heute();
        if (!form.zahlungsart.value) form.zahlungsart.value = "ueberweisung";
      });
    },
    beiEingabe(form, feld) {
      if (feld !== "richtung") return;
      const ri = form.richtung.value;
      const dl = (n, l) => { const el = form.querySelector("#dl-" + n); if (el) el.innerHTML = l.map((k) => `<option value="${esc(k)}">`).join(""); };
      dl("partner", partner(ri));
      dl("kategorie", kat(ri));
      if (!r && ri === "ausgang" && !form.nummer.value) form.nummer.value = naechsteNummer();
      if (!r && ri === "eingang" && form.nummer.value === naechsteNummer()) form.nummer.value = "";
    },
  });
  if (!erg) return;
  if (erg.__loeschen) {
    for (const b of store.liste("buchung", (b) => b.rechnungId === r.id)) await store.loeschen(b.id);
    await store.loeschen(r.id);
    return zeigen();
  }
  const b = geld(erg.betrag);
  if (!(b > 0)) { alert("Bitte einen Betrag größer als 0 eingeben."); return; }
  if (erg.bezahltAm && !erg.zahlungsart) erg.zahlungsart = "ueberweisung";
  const datei = dateiHolen();
  const belegId = datei ? await belegSpeichern(datei) : r?.belegId || "";
  const neu = await store.speichern({ ...(r || { typ: "rechnung" }), ...erg, betrag: b, belegId });
  await zahlungAbgleichen(neu);
  meldung(erg.bezahltAm ? "Rechnung gespeichert und als bezahlt gebucht" : "Rechnung gespeichert (offen)");
  zeigen();
}

async function aboBearbeiten(a) {
  const erg = await formular({
    titel: a ? a.name : "Neues Abo / Vertrag",
    werte: a ? { ...a, betrag: String(a.betrag).replace(".", ","), autoBuchen: a.autoBuchen ? "1" : "" } : { intervall: "monat", naechste: heute(), zahlungsart: "lastschrift", richtung: "aus", mwst: standardMwst(), autoBuchen: "1", kategorie: "Software & Abos" },
    loeschbar: !!a,
    felder: [
      { n: "name", l: "Was?", pflicht: true, platzhalter: "z.B. Handyvertrag, Versicherung Transporter, Leasing" },
      { n: "anbieter", l: "Anbieter", halb: true, liste: eindeutig(store.liste("abo").map((x) => x.anbieter)) },
      { n: "kategorie", l: "Kategorie", halb: true, liste: kategorien("aus") },
      { n: "betrag", l: "Betrag in €", typ: "zahl", pflicht: true, halb: true },
      { n: "intervall", l: "Wie oft?", typ: "select", opt: Object.entries(INTERVALLE).map(([k, [n]]) => [k, n]), halb: true },
      { n: "naechste", l: "Nächste Abbuchung", typ: "date", pflicht: true, halb: true },
      { n: "zahlungsart", l: "Zahlung per", typ: "select", opt: ZA_OPT, halb: true },
      { n: "richtung", l: "Art", typ: "select", opt: [["aus", "Ausgabe (ich zahle)"], ["ein", "Einnahme (ich bekomme)"]], halb: true },
      { n: "mwst", l: "MwSt. im Betrag", typ: "select", opt: mwstOpt(a?.mwst), halb: true },
      { n: "kuendbarBis", l: "Kündigen spätestens bis", typ: "date", halb: true },
      { n: "gekuendigtZum", l: "Gekündigt zum", typ: "date", halb: true },
      { n: "autoBuchen", l: "Zahlungen automatisch als Ausgabe eintragen", typ: "check" },
      { n: "notiz", l: "Notizen (Vertragsnummer, Kündigungsfrist …)", typ: "textarea" },
    ],
  });
  if (!erg) return;
  if (erg.__loeschen) { await store.loeschen(a.id); return zeigen(); }
  const b = geld(erg.betrag);
  if (!(b > 0)) { alert("Bitte einen Betrag größer als 0 eingeben."); return; }
  const neu = { ...(a || { typ: "abo" }), ...erg, betrag: b, autoBuchen: !!erg.autoBuchen };
  if (!a || erg.naechste !== a.naechste) {
    neu.beginn = erg.naechste;
    if (neu.autoBuchen && erg.naechste < heute()) {
      let n = 0;
      for (let d = erg.naechste; d <= heute() && n < 600; d = naechsteFaelligkeit(neu, d)) n++;
      if (!confirm(`Die nächste Abbuchung liegt in der Vergangenheit.\n${n} Zahlung(en) bis heute werden als Ausgabe nachgetragen. Einverstanden?`)) return;
    }
  }
  await store.speichern(neu);
  const n = await aboBuchen();
  if (n) meldung(`${n} Abo-Zahlung(en) gebucht`);
  zeigen();
}

async function kasseZaehlen(stand, leerKasse) {
  const t = prompt(`Wie viel Bargeld ist gerade in der Kasse? (€)\n\nLaut App: ${euro(stand)}`, "");
  if (t === null || !t.trim()) return;
  const gezaehlt = geld(t);
  if (gezaehlt == null) return alert("Das ist keine gültige Zahl.");
  const diff = rund(gezaehlt - stand);
  if (Math.abs(diff) < 0.005) return meldung("✓ Kasse stimmt genau");
  const kat = leerKasse ? "Anfangsbestand" : "Kassendifferenz";
  if (!leerKasse && !confirm(`Differenz: ${diff > 0 ? "+" : "−"}${euro(Math.abs(diff))}\n\nAls Kassendifferenz buchen, damit der Kassenstand wieder stimmt?`)) return;
  await store.speichern({ typ: "buchung", datum: heute(), richtung: diff > 0 ? "ein" : "aus", betrag: Math.abs(diff), mwst: "0", kategorie: kat, text: kat, zahlungsart: "bar" });
  zeigen();
}

// Kleine Auswahl, z.B. "Wie wurde bezahlt?"
function auswahl(titel, optionen) {
  return formular({ titel, felder: [{ n: "wahl", l: "Auswahl", typ: "select", opt: optionen }], speichernText: "OK" }).then((e) => e?.wahl || null);
}

// ---------------------------------------------------------------------
//  Bausteine
// ---------------------------------------------------------------------
const REITER = [["", "Übersicht"], ["buchungen", "Buchungen"], ["rechnungen", "Rechnungen"], ["abos", "Abos"], ["kasse", "Kasse"]];
const reiter = (akt) => `<nav class="unter-tabs">${REITER.map(([k, l]) => `<a href="#/geld${k ? "/" + k : ""}" class="${k === akt ? "aktiv" : ""}">${l}</a>`).join("")}</nav>`;
const vz = (b) => (b.richtung === "aus" ? "−" : "+");

function buchungZeile(b, saldo, mitBaustelle = true) {
  const titelText = b.text || b.kategorie || (b.richtung === "ein" ? "Einnahme" : "Ausgabe");
  const info = [lang(b.datum), b.kategorie !== titelText && b.kategorie, mitBaustelle && baustelleName(b.baustelleId), b.partner, b.aboId && "Abo"].filter(Boolean).map(esc);
  if (b.belegId) info.push("📎");
  return `<button class="karte eintrag" data-buchung="${b.id}">
    <div class="zeile"><b>${ZAHLUNGSARTEN[b.zahlungsart]?.[0] || "•"} ${esc(titelText)}</b><span class="wert geld-${b.richtung}">${vz(b)}${euro(betrag(b))}</span></div>
    <div class="zeile leise"><span>${info.join(" · ")}</span>${saldo != null ? `<span>Kasse ${euro(saldo)}</span>` : ""}</div>
  </button>`;
}

function faelligText(r) {
  if (r.bezahltAm) return `<span class="status laufend">bezahlt ${kurz(r.bezahltAm)}</span>`;
  if (!r.faellig) return `<span class="status">offen</span>`;
  const t = tageBis(r.faellig);
  if (t < 0) return `<span class="status ueberfaellig">${-t} ${-t === 1 ? "Tag" : "Tage"} überfällig</span>`;
  if (t <= 7) return `<span class="status pausiert">fällig ${t === 0 ? "heute" : t === 1 ? "morgen" : "in " + t + " Tagen"}</span>`;
  return `<span class="status">fällig ${kurz(r.faellig)}</span>`;
}
function rechnungZeile(r, mitBaustelle = true) {
  const info = [r.nummer && "Nr. " + r.nummer, lang(r.datum), mitBaustelle && baustelleName(r.baustelleId), r.text].filter(Boolean).map(esc);
  if (r.belegId) info.push("📎");
  return `<div class="karte eintrag rechnung-zeile" data-rechnung="${r.id}">
    <div class="zeile"><b>🧾 ${esc(r.partner || "—")}</b><span class="wert">${euro(betrag(r))}</span></div>
    <div class="zeile leise"><span>${info.join(" · ")}</span><span class="rechts">${faelligText(r)}${r.bezahltAm ? "" : `<button class="btn klein-btn" data-bezahlt="${r.id}">✓ bezahlt</button>`}</span></div>
  </div>`;
}

function aboZeile(a) {
  const aktiv = aboAktiv(a), n = aboNaechste(a);
  const kb = a.kuendbarBis && !a.gekuendigtZum ? tageBis(a.kuendbarBis) : null;
  let marke = "";
  if (a.gekuendigtZum) marke = `<span class="status ${aktiv ? "pausiert" : ""}">${aktiv ? "gekündigt zum" : "beendet"} ${kurz(a.gekuendigtZum)}</span>`;
  else if (kb != null && kb >= 0 && kb <= 30) marke = `<span class="status ueberfaellig">kündigen bis ${kurz(a.kuendbarBis)}</span>`;
  const info = [INTERVALLE[a.intervall]?.[0], aktiv && n && `nächste ${kurz(n)}`, a.anbieter, !a.autoBuchen && "nicht automatisch"].filter(Boolean).map(esc);
  return `<button class="karte eintrag ${aktiv ? "" : "vorbei"}" data-abo="${a.id}">
    <div class="zeile"><b>🔁 ${esc(a.name)}</b><span class="wert">${euro(betrag(a))}</span></div>
    <div class="zeile leise"><span>${info.join(" · ")}</span><span>${marke || (a.intervall !== "monat" ? `≈ ${euro(proMonat(a))}/Monat` : "")}</span></div>
  </button>`;
}

function verknuepfen(ziel) {
  ziel.querySelectorAll("[data-buchung]").forEach((el) => (el.onclick = () => buchungBearbeiten(store.get(el.dataset.buchung))));
  ziel.querySelectorAll("[data-abo]").forEach((el) => (el.onclick = () => aboBearbeiten(store.get(el.dataset.abo))));
  ziel.querySelectorAll("[data-rechnung]").forEach((el) => (el.onclick = (e) => {
    if (e.target.closest("[data-bezahlt]")) return;
    rechnungBearbeiten(store.get(el.dataset.rechnung));
  }));
  ziel.querySelectorAll("[data-bezahlt]").forEach((k) => (k.onclick = async () => {
    const r = store.get(k.dataset.bezahlt);
    const za = await auswahl(`Wie wurde bezahlt? (${euro(betrag(r))})`, [ZA_OPT[2], ...ZA_OPT.filter((_, i) => i !== 2)]);
    if (!za) return;
    await zahlungAbgleichen(await store.speichern({ ...r, bezahltAm: heute(), zahlungsart: za }));
    meldung(`Als bezahlt gebucht${za === "bar" ? " (in der Kasse)" : ""}`);
    zeigen();
  }));
}

function balken(gruppen, klasse) {
  const max = Math.max(0, ...gruppen.map(([, v]) => v));
  return gruppen.map(([n, v]) => `<div class="balken-zeile"><div class="zeile"><span>${esc(n)}</span><b>${euro(v)}</b></div>
    <div class="balken"><i class="${klasse}" style="width:${max ? Math.max(2, (v / max) * 100) : 0}%"></i></div></div>`).join("");
}
function nachKategorie(l) {
  const g = new Map();
  for (const b of l) g.set(b.kategorie || "Ohne Kategorie", (g.get(b.kategorie || "Ohne Kategorie") || 0) + betrag(b));
  return [...g].sort((a, b) => b[1] - a[1]);
}

const kassenstand = () => store.liste("buchung", (b) => b.zahlungsart === "bar").reduce((s, b) => s + (b.richtung === "ein" ? 1 : -1) * betrag(b), 0);

let zeitraum = { art: "monat", versatz: 0 };
function periode() {
  const j = new Date();
  if (zeitraum.art === "jahr") { const y = j.getFullYear() + zeitraum.versatz; return { von: ds(y, 1, 1), bis: ds(y, 12, 31), label: String(y), name: String(y) }; }
  const d = new Date(j.getFullYear(), j.getMonth() + zeitraum.versatz, 1), y = d.getFullYear(), m = d.getMonth() + 1;
  return { von: ds(y, m, 1), bis: ds(y, m, letzterTag(y, m)), label: d.toLocaleDateString("de-DE", { month: "long", year: "numeric" }), name: ds(y, m, 1).slice(0, 7) };
}
const periodeHtml = () => `
  <div class="periode">
    <button class="btn" data-periode="-1" aria-label="Zurück">‹</button>
    <div><b>${esc(periode().label)}</b><br><button class="link-knopf" data-art="${zeitraum.art === "monat" ? "jahr" : "monat"}">${zeitraum.art === "monat" ? "ganzes Jahr" : "einzelne Monate"}</button></div>
    <button class="btn" data-periode="1" aria-label="Weiter">›</button>
  </div>`;
function periodeVerknuepfen(ziel) {
  ziel.querySelectorAll("[data-periode]").forEach((b) => (b.onclick = () => { zeitraum.versatz += +b.dataset.periode; zeigen(); }));
  ziel.querySelectorAll("[data-art]").forEach((b) => (b.onclick = () => { zeitraum = { art: b.dataset.art, versatz: 0 }; zeigen(); }));
}

// Für die Startseite: Anzahl offener Punkte (überfällig, Kündigungsfrist)
export function hinweisZahl() {
  const ueber = store.liste("rechnung", (r) => !r.bezahltAm && r.faellig && tageBis(r.faellig) < (r.richtung === "eingang" ? 4 : 0)).length;
  const kuend = store.liste("abo", (a) => aboAktiv(a) && a.kuendbarBis && !a.gekuendigtZum && tageBis(a.kuendbarBis) >= 0 && tageBis(a.kuendbarBis) <= 14).length;
  return ueber + kuend;
}

// ---------------------------------------------------------------------
//  Ansichten
// ---------------------------------------------------------------------
export async function ansicht(kopf, inhalt, unter = "") {
  kopf("Geld", "#/");
  await aboBuchen();
  ({ buchungen: ansichtBuchungen, rechnungen: ansichtRechnungen, abos: ansichtAbos, kasse: ansichtKasse }[unter] || ansichtUebersicht)(inhalt);
}

function ansichtUebersicht(inhalt) {
  const p = periode();
  const im = store.liste("buchung", (b) => b.datum >= p.von && b.datum <= p.bis && !NICHT_ERGEBNIS.includes(b.kategorie));
  const ein = im.filter((b) => b.richtung === "ein"), aus = im.filter((b) => b.richtung === "aus");
  const sEin = summe(ein), sAus = summe(aus), erg = sEin - sAus;
  const ust = ein.reduce((a, b) => a + steuer(b), 0), vst = aus.reduce((a, b) => a + steuer(b), 0);
  const nachF = (a, b) => (a.faellig || "9999").localeCompare(b.faellig || "9999");
  const forderungen = store.liste("rechnung", (r) => r.richtung === "ausgang" && !r.bezahltAm).sort(nachF);
  const schulden = store.liste("rechnung", (r) => r.richtung === "eingang" && !r.bezahltAm).sort(nachF);
  const abos = store.liste("abo").filter(aboAktiv);
  const aboKosten = abos.filter((a) => (a.richtung || "aus") === "aus").reduce((s, a) => s + proMonat(a), 0);
  const kuendigen = abos.filter((a) => a.kuendbarBis && !a.gekuendigtZum && tageBis(a.kuendbarBis) >= 0 && tageBis(a.kuendbarBis) <= 30);
  const ohneBeleg = aus.filter((b) => !b.belegId && !b.rechnungId && !b.aboId && betrag(b) >= 10).length;
  // Ergebnis je Baustelle im Zeitraum
  const jeBaustelle = new Map();
  for (const b of im.filter((x) => x.baustelleId && store.get(x.baustelleId))) jeBaustelle.set(b.baustelleId, (jeBaustelle.get(b.baustelleId) || 0) + (b.richtung === "ein" ? 1 : -1) * betrag(b));
  const leer = !store.liste("buchung").length && !store.liste("rechnung").length;

  inhalt.innerHTML = `
    ${reiter("")}
    <div class="geld-schnell">
      <button class="btn primaer" data-neu="aus">− Ausgabe</button>
      <button class="btn primaer" data-neu="ein">＋ Einnahme</button>
      <button class="btn" data-neu="rechnung">🧾 Rechnung</button>
      <button class="btn" data-neu="abo">🔁 Abo</button>
      <button class="btn geld-screenshot" data-neu="screenshot">📷 Überweisungen aus Screenshot</button>
    </div>
    ${periodeHtml()}
    <div class="kacheln geld-kacheln">
      <a class="kachel" href="#/geld/buchungen"><small>Einnahmen</small><b class="geld-ein">${euro(sEin)}</b></a>
      <a class="kachel" href="#/geld/buchungen"><small>Ausgaben</small><b class="geld-aus">${euro(sAus)}</b></a>
      <a class="kachel" href="#/geld/buchungen"><small>${erg >= 0 ? "Gewinn" : "Verlust"}</small><b class="geld-${erg >= 0 ? "ein" : "aus"}">${euro(erg)}</b></a>
    </div>
    ${ust || vst ? `<div class="karte info">
      <div class="zeile"><span class="leise">MwSt. eingenommen</span><span>${euro(ust)}</span></div>
      <div class="zeile"><span class="leise">MwSt. bezahlt (Vorsteuer)</span><span>${euro(vst)}</span></div>
      <div class="zeile"><b>${ust - vst >= 0 ? "Zahllast (ca.)" : "Guthaben (ca.)"}</b><b>${euro(Math.abs(ust - vst))}</b></div>
    </div>` : ""}
    ${ohneBeleg ? `<p class="hinweisbox">📎 ${ohneBeleg} Ausgabe${ohneBeleg === 1 ? "" : "n"} ab 10 € ohne Beleg-Foto in diesem Zeitraum. <a class="link" href="#/geld/buchungen">Ansehen</a></p>` : ""}
    ${kuendigen.map((a) => `<p class="warnbox">🔁 „${esc(a.name)}“: kündigen spätestens bis <b>${lang(a.kuendbarBis)}</b></p>`).join("")}

    <h2>Kasse</h2>
    <a class="karte zeile" href="#/geld/kasse"><span>💶 Bargeld in der Kasse</span><b class="${kassenstand() < 0 ? "geld-aus" : ""}">${euro(kassenstand())}</b></a>

    <h2>Kunden schulden dir · ${euro(summe(forderungen))}</h2>
    <div class="liste">${forderungen.slice(0, 6).map((r) => rechnungZeile(r)).join("") || `<div class="leer klein">Alle Kundenrechnungen sind bezahlt.</div>`}
      ${forderungen.length > 6 ? `<a class="btn" href="#/geld/rechnungen">Alle ${forderungen.length} anzeigen</a>` : ""}</div>

    <h2>Du musst bezahlen · ${euro(summe(schulden))}</h2>
    <div class="liste">${schulden.slice(0, 6).map((r) => rechnungZeile(r)).join("") || `<div class="leer klein">Keine offenen Lieferantenrechnungen.</div>`}
      ${schulden.length > 6 ? `<a class="btn" href="#/geld/rechnungen">Alle ${schulden.length} anzeigen</a>` : ""}</div>

    <h2>Abos & Verträge</h2>
    <a class="karte zeile" href="#/geld/abos"><span>🔁 ${abos.length} laufend · ${euro(aboKosten * 12)} im Jahr</span><b>${euro(aboKosten)}/Monat</b></a>

    ${jeBaustelle.size ? `<h2>Nach Baustelle (Zahlungen im Zeitraum)</h2><div class="karte info">${[...jeBaustelle].sort((a, b) => b[1] - a[1]).map(([id, v]) => `
      <a class="zeile" href="#/b/${id}/geld"><span>${esc(baustelleName(id))}</span><b class="geld-${v >= 0 ? "ein" : "aus"}">${euro(v)}</b></a>`).join("")}</div>` : ""}
    ${aus.length ? `<h2>Ausgaben nach Kategorie</h2><div class="karte">${balken(nachKategorie(aus), "aus")}</div>` : ""}
    ${ein.length ? `<h2>Einnahmen nach Kategorie</h2><div class="karte">${balken(nachKategorie(ein), "ein")}</div>` : ""}
    ${leer ? `<div class="karte"><b>So geht's los:</b><ol class="klein">
      <li><b>Kasse zählen</b> (Reiter „Kasse“), damit der Anfangsbestand stimmt.</li>
      <li>Jede <b>Barausgabe</b> mit „− Ausgabe“ erfassen, Kassenzettel fotografieren und die Baustelle wählen.</li>
      <li><b>Rechnungen</b> eintragen: Kundenrechnungen gehen direkt aus „Angebot / Rechnung“ mit „💶 In Geld übernehmen“.</li>
      <li><b>Abos</b> (Handy, Versicherung, Leasing, Software …) eintragen, die Zahlungen bucht die App dann selbst.</li></ol></div>` : ""}`;
  periodeVerknuepfen(inhalt);
  verknuepfen(inhalt);
  inhalt.querySelectorAll("[data-neu]").forEach((b) => (b.onclick = async () => {
    const art = b.dataset.neu;
    if (art === "abo") return aboBearbeiten();
    if (art === "screenshot") return ausScreenshot();
    if (art === "rechnung") {
      const ri = await auswahl("Welche Rechnung?", [["ausgang", "🧾 An einen Kunden (ich bekomme Geld)"], ["eingang", "📥 Von einem Lieferanten (ich muss zahlen)"]]);
      return ri && rechnungBearbeiten(null, { richtung: ri });
    }
    buchungBearbeiten(null, { richtung: art });
  }));
}

let filter = "alle", suche = "";
function ansichtBuchungen(inhalt) {
  const p = periode();
  const im = store.liste("buchung", (b) => b.datum >= p.von && b.datum <= p.bis).sort(nachDatum);
  const liste = () => {
    const q = suche.toLowerCase();
    const l = im.filter((b) => (filter === "alle" || (filter === "beleg" ? b.richtung === "aus" && !b.belegId && !b.rechnungId && !b.aboId : b.richtung === filter))
      && (!q || [b.text, b.kategorie, b.partner, baustelleName(b.baustelleId), String(b.betrag).replace(".", ",")].join(" ").toLowerCase().includes(q)));
    const tage = new Map();
    for (const b of l) { if (!tage.has(b.datum)) tage.set(b.datum, []); tage.get(b.datum).push(b); }
    const sE = summe(l.filter((b) => b.richtung === "ein")), sA = summe(l.filter((b) => b.richtung === "aus"));
    return `<div class="karte summe">
        <div class="zeile"><span>Einnahmen</span><b class="geld-ein">+${euro(sE)}</b></div>
        <div class="zeile"><span>Ausgaben</span><b class="geld-aus">−${euro(sA)}</b></div>
        <div class="zeile"><b>${l.length} Buchung${l.length === 1 ? "" : "en"}</b><b>${euro(sE - sA)}</b></div></div>
      ${[...tage].map(([d, bs]) => `<h2>${new Date(d + "T12:00").toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</h2>
        <div class="liste">${bs.map((b) => buchungZeile(b)).join("")}</div>`).join("") || `<div class="leer">${im.length ? "Nichts gefunden." : "Keine Buchungen in diesem Zeitraum."}</div>`}`;
  };
  inhalt.innerHTML = `
    ${reiter("buchungen")}
    ${periodeHtml()}
    <div class="filter">${[["alle", "Alle"], ["ein", "Einnahmen"], ["aus", "Ausgaben"], ["beleg", "Ohne Beleg"]].map(([k, l]) => `<button class="chip ${k === filter ? "aktiv" : ""}" data-filter="${k}">${l}</button>`).join("")}</div>
    <div class="suchzeile"><input id="geld-suche" type="search" placeholder="Suchen: Text, Kategorie, Baustelle, Betrag …" value="${esc(suche)}"></div>
    <div id="bliste">${liste()}</div>
    <div class="knopfreihe"><button class="btn" id="geld-csv">⬇ ${esc(p.label)} als CSV (Excel) – z.B. für den Steuerberater</button></div>
    <button class="fab" id="neu" aria-label="Neue Buchung">＋</button>`;
  periodeVerknuepfen(inhalt);
  inhalt.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { filter = b.dataset.filter; zeigen(); }));
  $("#geld-suche").oninput = (e) => { suche = e.target.value; $("#bliste").innerHTML = liste(); verknuepfen($("#bliste")); };
  verknuepfen(inhalt);
  $("#neu").onclick = () => buchungBearbeiten();
  $("#geld-csv").onclick = () => csvExport([...im].reverse(), p.name);
}

function csvExport(liste, name) {
  if (!liste.length) return alert("Keine Buchungen in diesem Zeitraum.");
  const zelle = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const z = (n) => String(rund(n)).replace(".", ",");
  const zeilen = [["Datum", "Art", "Betrag brutto", "MwSt %", "MwSt", "Netto", "Kategorie", "Beschreibung", "Baustelle", "Wo / Wer", "Zahlungsart", "Herkunft", "Beleg"]];
  for (const b of liste) {
    const s = b.richtung === "aus" ? -1 : 1, st = steuer(b);
    zeilen.push([lang(b.datum), b.richtung === "ein" ? "Einnahme" : "Ausgabe", z(s * betrag(b)), b.mwst || "0", z(s * st), z(s * (betrag(b) - st)), b.kategorie, b.text,
      baustelleName(b.baustelleId), b.partner, ZAHLUNGSARTEN[b.zahlungsart]?.[1] || "", b.rechnungId ? "Rechnung" : b.aboId ? "Abo" : "", b.belegId ? "ja" : ""]);
  }
  herunterladen(`geld-${name}.csv`, "﻿" + zeilen.map((r) => r.map(zelle).join(";")).join("\r\n"), "text/csv");
}

let rRichtung = "ausgang", rFilter = "offen";
function ansichtRechnungen(inhalt) {
  const diese = store.liste("rechnung", (r) => r.richtung === rRichtung).sort(nachDatum);
  const offen = diese.filter((r) => !r.bezahltAm).sort((a, b) => (a.faellig || "9999").localeCompare(b.faellig || "9999"));
  const zeig = rFilter === "offen" ? offen : rFilter === "bezahlt" ? diese.filter((r) => r.bezahltAm) : diese;
  const ueber = offen.filter((r) => r.faellig && tageBis(r.faellig) < 0);
  inhalt.innerHTML = `
    ${reiter("rechnungen")}
    <div class="filter">${[["ausgang", "An Kunden"], ["eingang", "Von Lieferanten"]].map(([k, l]) => `<button class="chip ${k === rRichtung ? "aktiv" : ""}" data-richtung="${k}">${l}</button>`).join("")}</div>
    <div class="kacheln geld-kacheln zwei">
      <div class="kachel"><small>${rRichtung === "ausgang" ? "Noch nicht bezahlt" : "Noch zu zahlen"}</small><b class="geld-${rRichtung === "ausgang" ? "ein" : "aus"}">${euro(summe(offen))}</b></div>
      <div class="kachel"><small>davon überfällig</small><b class="${ueber.length ? "geld-aus" : ""}">${euro(summe(ueber))}</b></div>
    </div>
    <div class="filter">${[["offen", `Offen (${offen.length})`], ["bezahlt", "Bezahlt"], ["alle", "Alle"]].map(([k, l]) => `<button class="chip ${k === rFilter ? "aktiv" : ""}" data-rfilter="${k}">${l}</button>`).join("")}</div>
    <div class="liste">${zeig.map((r) => rechnungZeile(r)).join("") || `<div class="leer">${rFilter === "offen" ? "Nichts offen." : "Keine Rechnungen."}</div>`}</div>
    ${rRichtung === "ausgang" ? `<p class="leise klein">Tipp: Bei einer Baustelle unter „📄 Angebot / Rechnung“ → „Rechnung“ gibt es „💶 In Geld übernehmen“. Dann sind Kunde, Nummer und Betrag schon eingetragen.</p>` : ""}
    <button class="fab" id="neu" aria-label="Neue Rechnung">＋</button>`;
  inhalt.querySelectorAll("[data-richtung]").forEach((b) => (b.onclick = () => { rRichtung = b.dataset.richtung; zeigen(); }));
  inhalt.querySelectorAll("[data-rfilter]").forEach((b) => (b.onclick = () => { rFilter = b.dataset.rfilter; zeigen(); }));
  verknuepfen(inhalt);
  $("#neu").onclick = () => rechnungBearbeiten(null, { richtung: rRichtung });
}

function ansichtAbos(inhalt) {
  const alle = store.liste("abo").sort((a, b) => a.name.localeCompare(b.name, "de"));
  const aktiv = alle.filter(aboAktiv).sort((a, b) => (aboNaechste(a) || "").localeCompare(aboNaechste(b) || ""));
  const beendet = alle.filter((a) => !aboAktiv(a));
  const kosten = aktiv.filter((a) => (a.richtung || "aus") === "aus").reduce((s, a) => s + proMonat(a), 0);
  inhalt.innerHTML = `
    ${reiter("abos")}
    <div class="kacheln geld-kacheln zwei">
      <div class="kachel"><small>pro Monat</small><b class="geld-aus">${euro(kosten)}</b></div>
      <div class="kachel"><small>pro Jahr</small><b class="geld-aus">${euro(kosten * 12)}</b></div>
    </div>
    <h2>Laufend (${aktiv.length})</h2>
    <div class="liste">${aktiv.map(aboZeile).join("") || `<div class="leer klein">Noch keine Abos – z.B. Handy, Versicherung, Leasing, Software, Container-Miete.</div>`}</div>
    ${beendet.length ? `<h2>Beendet (${beendet.length})</h2><div class="liste">${beendet.map(aboZeile).join("")}</div>` : ""}
    <p class="leise klein">Fällige Zahlungen trägt die App automatisch als Ausgabe ein, sobald sie am Tag der Abbuchung (oder danach) geöffnet wird.
    Mit „Kündigen spätestens bis“ erinnert die Übersicht 30 Tage vorher.</p>
    <button class="fab" id="neu" aria-label="Neues Abo">＋</button>`;
  verknuepfen(inhalt);
  $("#neu").onclick = () => aboBearbeiten();
}

function ansichtKasse(inhalt) {
  const bar = store.liste("buchung", (b) => b.zahlungsart === "bar").sort((a, b) => (a.datum || "").localeCompare(b.datum || "") || a.updatedAt - b.updatedAt);
  let saldo = 0;
  const mit = bar.map((b) => ({ b, s: (saldo += (b.richtung === "ein" ? 1 : -1) * betrag(b)) })).reverse();
  const monat = heute().slice(0, 7);
  const dm = bar.filter((b) => b.datum?.startsWith(monat) && b.kategorie !== "Anfangsbestand");
  inhalt.innerHTML = `
    ${reiter("kasse")}
    <div class="karte kassenstand"><small class="leise">Bargeld in der Kasse</small><b class="${saldo < 0 ? "geld-aus" : ""}">${euro(saldo)}</b>
      <small class="leise">Diesen Monat: <span class="geld-ein">+${euro(summe(dm.filter((b) => b.richtung === "ein")))}</span> · <span class="geld-aus">−${euro(summe(dm.filter((b) => b.richtung === "aus")))}</span></small></div>
    ${saldo < 0 ? `<p class="warnbox">Der Kassenstand ist negativ – vermutlich fehlt der Anfangsbestand oder eine Bareinnahme. Mit „Kasse zählen“ korrigieren.</p>` : ""}
    <div class="knopfreihe oben">
      <button class="btn primaer" data-neu="aus">− Barausgabe</button>
      <button class="btn primaer" data-neu="ein">＋ Bareinnahme</button>
    </div>
    <div class="knopfreihe"><button class="btn" id="zaehlen" style="flex:1">🧮 ${bar.length ? "Kasse zählen & abgleichen" : "Anfangsbestand eintragen (Kasse zählen)"}</button></div>
    <h2>Kassenbuch</h2>
    <div class="liste">${mit.slice(0, 200).map(({ b, s }) => buchungZeile(b, s)).join("") || `<div class="leer klein">Noch keine Bar-Buchungen.</div>`}</div>
    <p class="leise klein">Hier steht alles, was <b>bar</b> bezahlt wurde, auch bar bezahlte Rechnungen.</p>`;
  inhalt.querySelectorAll("[data-neu]").forEach((b) => (b.onclick = () => buchungBearbeiten(null, { richtung: b.dataset.neu, zahlungsart: "bar" })));
  $("#zaehlen").onclick = () => kasseZaehlen(saldo, !bar.length);
  verknuepfen(inhalt);
}

// ---------- Reiter „Geld“ einer Baustelle ----------
export function tabBaustelle(b, ziel) {
  const s = preise.summen(b.id);
  const satz = preise.mwst(b);
  const auftrag = (s.stdVk + s.matVk) * (1 + satz / 100);
  const buchungen = store.von("buchung", b.id).sort(nachDatum);
  const rechnungen = store.von("rechnung", b.id).sort(nachDatum);
  const erhalten = summe(buchungen.filter((x) => x.richtung === "ein"));
  const ausgegeben = summe(buchungen.filter((x) => x.richtung === "aus"));
  const offenKunde = summe(rechnungen.filter((r) => r.richtung === "ausgang" && !r.bezahltAm));
  const offenLief = summe(rechnungen.filter((r) => r.richtung === "eingang" && !r.bezahltAm));
  const berechnet = summe(rechnungen.filter((r) => r.richtung === "ausgang"));
  const nochNicht = auftrag - berechnet;
  ziel.innerHTML = `
    <div class="kacheln geld-kacheln">
      <div class="kachel"><small>Erhalten</small><b class="geld-ein">${euro(erhalten)}</b></div>
      <div class="kachel"><small>Ausgegeben</small><b class="geld-aus">${euro(ausgegeben)}</b></div>
      <div class="kachel"><small>Ergebnis bisher</small><b class="geld-${erhalten - ausgegeben >= 0 ? "ein" : "aus"}">${euro(erhalten - ausgegeben)}</b></div>
    </div>
    <div class="karte info">
      <div class="zeile"><span class="leise">Auftragswert laut Stunden & Material</span><span>${euro(auftrag)} <small class="leise">brutto</small></span></div>
      <div class="zeile"><span class="leise">davon schon in Rechnung gestellt</span><span>${euro(berechnet)}</span></div>
      ${nochNicht > 0.5 ? `<div class="zeile"><span class="leise">noch nicht abgerechnet</span><b>${euro(nochNicht)}</b></div>` : ""}
      <div class="zeile"><span class="leise">Kunde muss noch zahlen</span><b class="${offenKunde ? "geld-ein" : ""}">${euro(offenKunde)}</b></div>
      <div class="zeile"><span class="leise">Offene Lieferantenrechnungen</span><b class="${offenLief ? "geld-aus" : ""}">${euro(offenLief)}</b></div>
      ${s.matEk ? `<div class="zeile"><span class="leise">Material-Einkauf laut Materialliste</span><span>${euro(s.matEk)} <small class="leise">netto</small></span></div>` : ""}
    </div>
    <div class="knopfreihe">
      <button class="btn primaer" data-neu="aus">− Ausgabe</button>
      <button class="btn" data-neu="ein">＋ Zahlung erhalten</button>
      <button class="btn" data-neu="eingang">📥 Lieferantenrechnung</button>
      <a class="btn" href="#/dok/${b.id}/rechnung">🧾 Rechnung schreiben</a>
    </div>
    <h2>Rechnungen (${rechnungen.length})</h2>
    <div class="liste">${rechnungen.map((r) => rechnungZeile(r, false)).join("") || `<div class="leer klein">Noch keine Rechnungen zu dieser Baustelle.</div>`}</div>
    <h2>Zahlungen & Ausgaben (${buchungen.length})</h2>
    <div class="liste">${buchungen.map((x) => buchungZeile(x, null, false)).join("") || `<div class="leer klein">Noch nichts gebucht. Barausgaben für diese Baustelle mit „− Ausgabe“ erfassen.</div>`}</div>`;
  verknuepfen(ziel);
  ziel.querySelectorAll("[data-neu]").forEach((k) => (k.onclick = () => {
    const art = k.dataset.neu;
    if (art === "eingang") return rechnungBearbeiten(null, { richtung: "eingang", baustelleId: b.id });
    buchungBearbeiten(null, { richtung: art, baustelleId: b.id, ...(art === "ein" ? { partner: b.kunde || "", kategorie: "Anzahlung / Akonto", zahlungsart: "ueberweisung" } : { kategorie: "Material" }) });
  }));
}
