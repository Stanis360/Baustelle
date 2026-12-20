// Werkvertrag zum Drucken (bzw. als PDF), aufgebaut wie die bisherige Word-/ODT-Vorlage.
// Firmendaten kommen aus ⚙ Einstellungen, Kundendaten aus „Kundendaten & Baustelle“.
import * as store from "./store.js";
import { $, esc } from "./ui.js";
import { roh } from "./sync.js";
import { ARTEN, firma, kundeBearbeiten } from "./dokument.js";

// Erklärung des Auftraggebers zum MwSt.-Satz (zweite Seite der Vorlage)
const MWST_ZEILEN = [
  ["Neubau bzw. Erweiterung als Erstwohnung des Bauherrn", "Betreffend den Neubau eines Wohngebäudes, für das die Voraussetzungen gemäß Note II-bis des Art. 1 der Gebührentabelle, 1. Teil, des D.P.R. 131 vom 26.04.1986 bestehen.", "4%", "A.II.39 A.II.21"],
  ["Neubau eines landwirtschaftlichen Wohngebäudes", "Betreffend den Neubau eines landwirtschaftlichen Wohngebäudes, für das die Voraussetzungen gemäß Art. 9, Absatz 3, Buchstaben c) und e) des Gesetzes Nr. 133/1994 bestehen.", "4%", "A.II.39 A.II.21bis"],
  ["Neubau - Auftraggeber Baufirma/Baugenossenschaft", "Betreffend den Neubau von Wohnungen und Gebäuden gemäß Art. 13 des Gesetzes Nr. 408 vom 02.07.1949 und nachfolgenden Änderungen (Tupini-Gebäude) die für den nachträglichen Verkauf bestimmt sind. Diesbezüglich erklärt der unterfertigte Bauherr unter der eigenen Verantwortung, dass er das gegenständliche Gebäude im Rahmen seiner Bau- und Immobilientätigkeit erstellt und die einzelnen Baueinheiten zum Verkauf bestimmt sind.", "4%", "A.II.39"],
  ["Neubau als Zweitwohnung des Bauherrn", "Betreffend den Neubau von Wohnungen und Gebäuden gemäß Art. 13 des Gesetzes Nr. 408/1949 (Tupini-Gebäude) die nicht die Merkmale einer Luxuswohnung laut Ministerialdekret vom 02.08.1969 aufweisen und die für den Bauherrn nicht die Erstwohnung darstellen.", "10%", "A.III.127quaterdecies"],
  ["Neubau - Auftraggeber Unternehmen ohne Bautätigkeit", "Betreffend den Neubau von Wohnungen und Gebäuden gemäß Art. 13 des Gesetzes Nr. 408/1949 (Tupini-Gebäude) die nicht die Merkmale einer Luxuswohnung laut Ministerialdekret vom 02.08.1969 aufweisen.", "10%", "A.III.127quaterdecies"],
  ["Wiedergewinnungsarbeiten", "Betreffend Sanierung und Restaurierung - Bauliche Umgestaltung - Städtebauliche Umgestaltung gemäß Art. 13, Buchstabe c, d und e des L.G. 52/1978 bzw. Art. 31 des Gesetzes Nr. 457/1978 (ausgenommen ordentliche und außerordentliche Instandhaltung) an einem wiedergewinnungsbedürftigen Gebäude.", "10%", "A.III.127terdecies"],
  ["Bau von primären oder sekundären Infrastrukturen", "Bau von primären oder sekundären Infrastrukturen und Urbanisierungsmaßnahmen oder diesen gleichgestellten Gebäuden.", "10%", "A.III.127septies"],
  ["Kauf von Fertiggütern", "Kauf von Fertiggütern für den Neubau der Erstwohnung, der landwirtschaftlichen Erstwohnung bzw. von Tupini-Gebäuden.", "4%", "A.II.24"],
  ["Architektonische Barrieren", "Arbeiten zur Überwindung oder Beseitigung von architektonischen Barrieren.", "4%", "A.II.41ter"],
  ["Fernwärme", "Anschluss an das Verteilernetz der Fernwärme.", "10%", "A.III.127quater"],
  ["Ordentliche und außerordentliche Instandhaltung bei Wohngebäuden", "", "10%", "Art. 7 Abs. 1 Buch. b) Ges. 488/1999"],
  ["Reverse Charge", "Dienstleistungen im Bereich der Reinigung, des Abbruches, der Installation von Anlagen und der Fertigstellung in Bezug auf Gebäude. Unter das Reverse-Charge-System fällt unter anderem die Installation von hydraulisch-sanitären Anlagen sowie die Reparatur und Instandhaltung von Elektro-, Wasser-, Gas-, Heizungs- und Klimainstallationen. Diese Bestimmungen betreffen nur Dienstleistungen an Gebäuden und sind auch bei Wiedergewinnungsarbeiten anzuwenden. Wird Ware montiert und ist die Montage nur eine Nebenleistung, gilt dies als Warenverkauf und ist mit dem jeweiligen MwSt.-Satz abzurechnen. Wird hingegen eine Leistung vereinbart (z.B. Sanierung der gesamten hydraulisch-sanitären Anlage), ist diese mit dem Reverse-Charge-System abzurechnen.", "Reverse charge", "Art. 17 Abs. 6 Buch. a ter) DPR 633/72"],
];

// Italienische Steuernummer einer Person (16 Zeichen), z.B. LCHTMS93R15B220D
const istPersonenSteuernr = (s) => /^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$/i.test((s || "").replace(/\s/g, ""));
// Firmen mit eigener Rechtsform haben eine eigene (11-stellige) Steuernummer
const istGesellschaft = (name) => /\b(KG|OHG|GmbH|AG|S\.?r\.?l|S\.?n\.?c|S\.?a\.?s|S\.?p\.?A|Genossenschaft)\b/i.test(name || "");

export const standardKollektiv = (f) =>
  `Der Auftragnehmer, das Unternehmen ${f.name || "…"}, wendet keinen Kollektivvertrag an, da das Unternehmen keine Mitarbeiter beschäftigt.`;

function verrechnungStandard(b) {
  if (!b.angebotNr) return "auf Abmaß";
  const d = b.angebotDatum ? new Date(b.angebotDatum + "T12:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
  return `auf Abmaß zu den Preisen des Angebotes${d ? ` vom ${d}` : ""} Nr. ${b.angebotNr}`;
}

export function ansicht(kopf, inhalt, id) {
  const b = store.get(id);
  if (!b) { location.hash = "#/"; return; }
  kopf("Werkvertrag", `#/b/${id}`);
  const f = firma();
  const werk = b.wvWerk ?? b.angebotText ?? "Liefern und verlegen der Wand- und Bodenfliesen";
  const verrechnung = b.wvVerrechnung ?? verrechnungStandard(b);
  const sonstiges = b.wvSonstiges || "";
  const mwstZeile = b.wvMwstZeile ?? "";
  const kundeAdresse = b.kundeWohnadresse || "";
  const sitz = (f.adresse || "").split("\n").map((z) => z.trim()).filter(Boolean).join(", ");
  const kollektiv = f.kollektivText || standardKollektiv(f);

  // Steuernummer und MwSt.-Nr. der Firma: sind sie gleich, nur einmal nennen
  const stnr = (f.steuernr || "").trim(), mwstnr = (f.ustid || "").trim();
  const firmaNummern = stnr && mwstnr && stnr.replace(/\s/g, "") === mwstnr.replace(/\s/g, "")
    ? `Steuer- und MwSt.-Nr. ${esc(stnr)}`
    : [stnr && `Steuernummer ${esc(stnr)}`, mwstnr && `MwSt.-Nr. ${esc(mwstnr)}`].filter(Boolean).join(" ");

  const warnungen = [];
  if (!f.name || !stnr) warnungen.push(`Bei den Firmendaten fehlen Name oder Steuernummer. <a class="link" href="#/einstellungen">Unter ⚙ Einstellungen eintragen</a>`);
  if (istPersonenSteuernr(stnr) && istGesellschaft(f.name))
    warnungen.push(`Als Steuernummer der Firma steht eine <b>persönliche</b> Steuernummer (${esc(stnr)}). Die ${esc(f.name)} hat eine eigene Steuernummer – bei einer KG meist gleich wie die MwSt.-Nr.${mwstnr ? ` (${esc(mwstnr)})` : ""}. <a class="link" href="#/einstellungen">In den Firmendaten korrigieren</a>`);
  if (!b.kunde) warnungen.push(`Der Name des Auftraggebers fehlt.`);
  if (!b.kundeSteuernr) warnungen.push(`Die Steuernummer des Auftraggebers fehlt.`);
  if (!kundeAdresse) warnungen.push(`Die Wohnadresse des Auftraggebers fehlt (nicht die Adresse der Baustelle).`);
  const kundeFehlt = !b.kunde || !b.kundeSteuernr || !kundeAdresse;

  inhalt.innerHTML = `
    <div class="nicht-drucken dok-steuerung">
      <div class="filter">${Object.entries(ARTEN).map(([k, l]) => `<a class="chip ${k === "werkvertrag" ? "aktiv" : ""}" href="#/dok/${id}/${k}">${l}</a>`).join("")}</div>
      ${warnungen.map((w) => `<p class="warnbox">${w}${kundeFehlt && !w.includes("Firma") && !w.includes("Firmendaten") ? ` <a class="link" href="#" data-kunde>Jetzt eintragen</a>` : ""}</p>`).join("")}
      <form class="karte form" id="wv-form">
        <div class="felder">
          <label class="feld"><span>Werk (was übergeben wird)</span><input name="werk" value="${esc(werk)}"></label>
          <label class="feld"><span>Verrechnung</span><input name="verrechnung" value="${esc(verrechnung)}"></label>
          <label class="feld"><span>Sonstige Vereinbarungen (optional)</span><textarea name="sonstiges" rows="2">${esc(sonstiges)}</textarea></label>
          <label class="feld"><span>MwSt.-Erklärung: Zeile ankreuzen (optional, sonst kreuzt der Kunde an)</span><select name="mwstZeile">
            <option value="">– nichts ankreuzen –</option>
            ${MWST_ZEILEN.map(([t, , s], i) => `<option value="${i}" ${String(i) === String(mwstZeile) ? "selected" : ""}>${esc(t)} (${esc(s)})</option>`).join("")}
          </select></label>
        </div>
      </form>
      <div class="knopfreihe"><button class="btn primaer" id="wv-drucken">🖨 Drucken / als PDF speichern</button>
        <button class="btn" id="wv-drive">☁ PDF in Drive speichern</button>
        <button class="btn" data-kunde>✎ Kundendaten &amp; Baustelle</button></div>
    </div>

    <article class="dok wv">
      <h1 class="wv-titel">W E R K V E R T R A G</h1>
      <p>Abgeschlossen zwischen:</p>
      <p><b>${esc(b.kunde || "…")}</b>, wohnhaft in ${esc(kundeAdresse || "…")}, Steuernummer ${esc(b.kundeSteuernr || "…")} als Auftraggeber</p>
      <p class="wv-mitte">und</p>
      <p>der Firma <b>${esc(f.name || "…")}</b>, mit Sitz in ${esc(sitz || "…")}, ${firmaNummern || "Steuernummer …"}, als ausführendes Unternehmen.</p>
      <p>Der unterfertigte Auftraggeber übergibt dem Unternehmen, welches übernimmt, die Ausführung der nachstehend angeführten Arbeiten oder die Herstellung des folgenden Werkes:</p>
      <p><b>${esc(werk)}</b>${b.adresse ? `<br>Baustelle: ${esc(b.adresse)}` : ""}</p>
      <p>Die Verrechnung der gegenständlichen Arbeiten erfolgt:<br>${esc(verrechnung)}</p>
      <p>Die Durchführung der übergebenen Arbeiten erfolgt ab Auftragserteilung bzw. Übernahme durch das beauftragte Unternehmen.</p>
      <p>Soweit in diesem Vertrag oder Zusatzverträgen nicht ausdrücklich festgehalten, gelten die ortsüblichen und gesetzlichen Bestimmungen.</p>
      <p>${esc(kollektiv)}</p>
      <p>Sonstige Vereinbarungen:${sonstiges ? `<br>${esc(sonstiges).replace(/\n/g, "<br>")}` : ""}</p>
      <p class="wv-unterschrift">Unterschrift Auftraggeber: <span></span></p>
      <p class="wv-unterschrift">Unterschrift Auftragnehmer: <span></span></p>

      <section class="wv-seite2">
        <h2>Erklärung des Auftraggebers über den anzuwendenden MwSt.-Prozentsatz „Neubau bzw. Erweiterung bzw. Wiedergewinnung“</h2>
        <p>Der unterfertigte Auftraggeber erklärt unter eigener Verantwortung und in Kenntnis der Bestimmungen zur Abgabe von unwahren Erklärungen laut Art. 76 des D.P.R. Nr. 445 vom 28.12.2000 und des Art. 495 StGB, dass die Voraussetzungen zur Anwendung des begünstigten MwSt.-Satzes gegeben sind, da es sich beim gegenständlichen Werkvertrag um folgende Arbeiten handelt:</p>
        <table class="wv-mwst">
          <thead><tr><th></th><th></th><th>MwSt</th><th>Tabelle</th></tr></thead>
          <tbody>${MWST_ZEILEN.map(([t, txt, s, tab], i) => `<tr><td class="wv-kreuz">${String(i) === String(mwstZeile) ? "☒" : "☐"}</td><td><b>${esc(t)}</b>${txt ? `<br>${esc(txt)}` : ""}</td><td>${esc(s)}</td><td>${esc(tab)}</td></tr>`).join("")}</tbody>
        </table>
        <p>Sollten sich die oben angeführten Angaben und Erklärungen des Bauherrn bezüglich der Anwendung des begünstigten MwSt.-Satzes ändern, verpflichtet sich der Bauherr, dies unverzüglich dem beauftragten Unternehmen mitzuteilen. Für falsche und unwahre Erklärungen und für die unterlassene Mitteilung von Änderungen verpflichtet sich der Bauherr, sämtliche damit verbundenen Folgen zu tragen.</p>
        <p>Für den Fall der Aberkennung der steuerlichen Vorteile durch die Finanzbehörde verpflichtet sich der Bauherr, den beauftragten Unternehmer in jeder Hinsicht schadlos zu halten, die festgestellte Mehrwertsteuer nachzuzahlen und sämtliche Strafen, Zinsen, Spesen und sonstige damit zusammenhängende Kosten zu übernehmen.</p>
        <p>Laut Art. 5 Abs. 2 DPR 131/86 besteht keine Verpflichtung zur Registrierung dieses Vertrages, da der vorliegende Werkvertrag der MwSt. unterliegt.</p>
        <p>Das unterfertigte Unternehmen weist darauf hin, dass es aufgrund der Begründung und Ausführung der gegenseitigen Vertragsverhältnisse im Besitz von personenbezogenen Daten über Sie bzw. Ihre Firma ist. Diese werden ausschließlich zum Zwecke der Abwicklung unserer Geschäftstätigkeit verarbeitet; Ihnen stehen alle Rechte laut Datenschutz-Grundverordnung (EU) 2016/679 zu.</p>
        <p class="wv-unterschrift">Datum <span class="kurz"></span> Unterschrift Auftraggeber <span></span></p>
      </section>
    </article>`;

  const form = $("#wv-form");
  const feld = async (daten) => { await store.speichern({ ...store.get(id), ...daten }); ansicht(kopf, inhalt, id); };
  form.werk.onchange = () => feld({ wvWerk: form.werk.value.trim() });
  form.verrechnung.onchange = () => feld({ wvVerrechnung: form.verrechnung.value.trim() });
  form.sonstiges.onchange = () => feld({ wvSonstiges: form.sonstiges.value.trim() });
  form.mwstZeile.onchange = () => feld({ wvMwstZeile: form.mwstZeile.value });
  form.onsubmit = (e) => e.preventDefault();
  inhalt.querySelectorAll("[data-kunde]").forEach((k) => (k.onclick = (e) => {
    e.preventDefault();
    kundeBearbeiten(store.get(id)).then(() => ansicht(kopf, inhalt, id));
  }));

  const dateiname = `Werkvertrag ${b.kunde || b.name}`.replace(/[\\/:*?"<>|]/g, "-");
  $("#wv-drucken").onclick = () => {
    const alterTitel = document.title;
    document.title = dateiname;
    print();
    document.title = alterTitel;
  };
  // Fertiges Dokument an den Server schicken; der macht ein PDF daraus und legt es in den Drive-Ordner der Baustelle
  $("#wv-drive").onclick = async (e) => {
    const k = e.currentTarget;
    const alt = k.textContent;
    k.disabled = true;
    k.textContent = "Wird gespeichert …";
    try {
      const css = await (await fetch("style.css")).text();
      const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(dateiname)}</title><style>${css}</style></head>`
        + `<body><main>${$("article.dok").outerHTML}</main></body></html>`;
      const res = await roh("/api/dokument", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ baustelleId: id, name: dateiname, html }) }, 90000);
      const erg = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(erg.fehler || `Fehler ${res.status}`);
      k.textContent = erg.drive ? "✓ In Drive gespeichert" : "✓ Auf dem Server gespeichert";
    } catch (err) {
      k.textContent = alt;
      alert("Speichern hat nicht geklappt: " + (err.message || err) + "\nIst der Server erreichbar (⚙ Einstellungen → Server)?");
    } finally {
      k.disabled = false;
      setTimeout(() => { if (k.isConnected) k.textContent = alt; }, 4000);
    }
  };
}

