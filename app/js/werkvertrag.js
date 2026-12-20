// Werkvertrag zum Drucken (bzw. als PDF), aufgebaut wie die bisherige Word-/ODT-Vorlage.
// Firmendaten kommen aus ⚙ Einstellungen, Kundendaten aus „Kundendaten & Baustelle“.
import * as store from "./store.js";
import { $, esc } from "./ui.js";
import { roh } from "./sync.js";
import { ARTEN, firma, kundeBearbeiten } from "./dokument.js";

// Erklärung des Auftraggebers zum MwSt.-Satz (Seite 3): Art, Kurzbeschreibung, Satz, Rechtsgrundlage
const MWST_ZEILEN = [
  ["Ordentliche und außerordentliche Instandhaltung bei Wohngebäuden", "", "10 %", "Art. 7 Abs. 1 b) Ges. 488/1999"],
  ["Wiedergewinnungsarbeiten", "Sanierung, Restaurierung, bauliche Umgestaltung (ohne Instandhaltung)", "10 %", "Tab. A III 127-terdecies"],
  ["Neubau bzw. Erweiterung als Erstwohnung", "Voraussetzungen „prima casa“ (Note II-bis, DPR 131/1986)", "4 %", "Tab. A II 39, 21"],
  ["Neubau eines landwirtschaftlichen Wohngebäudes", "Art. 9 Abs. 3 c) und e) Ges. 133/1994", "4 %", "Tab. A II 39, 21-bis"],
  ["Neubau – Auftraggeber Baufirma/Baugenossenschaft", "Tupini-Gebäude, zum Verkauf bestimmt", "4 %", "Tab. A II 39"],
  ["Neubau als Zweitwohnung des Bauherrn", "Tupini-Gebäude, keine Luxuswohnung", "10 %", "Tab. A III 127-quaterdecies"],
  ["Neubau – Auftraggeber Unternehmen ohne Bautätigkeit", "Tupini-Gebäude, keine Luxuswohnung", "10 %", "Tab. A III 127-quaterdecies"],
  ["Primäre oder sekundäre Infrastrukturen", "Urbanisierung und gleichgestellte Gebäude", "10 %", "Tab. A III 127-septies"],
  ["Kauf von Fertiggütern", "für Erstwohnung, landw. Erstwohnung, Tupini-Gebäude", "4 %", "Tab. A II 24"],
  ["Beseitigung architektonischer Barrieren", "", "4 %", "Tab. A II 41-ter"],
  ["Anschluss an das Fernwärmenetz", "", "10 %", "Tab. A III 127-quater"],
  ["Leistungen an Gebäuden mit Umkehr der Steuerschuld", "Fertigstellung, Installation u.a., nur wenn die Arbeitsleistung überwiegt", "Reverse charge", "Art. 17 Abs. 6 a-ter) DPR 633/72"],
];

// Italienische Steuernummer einer Person (16 Zeichen), z.B. LCHTMS93R15B220D
const istPersonenSteuernr = (s) => /^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$/i.test((s || "").replace(/\s/g, ""));
// Firmen mit eigener Rechtsform haben eine eigene (11-stellige) Steuernummer
const istGesellschaft = (name) => /\b(KG|OHG|GmbH|AG|S\.?r\.?l|S\.?n\.?c|S\.?a\.?s|S\.?p\.?A|Genossenschaft)\b/i.test(name || "");

export const standardKollektiv = (f) =>
  `Der Auftragnehmer, das Unternehmen ${f.name || "…"}, wendet keinen Kollektivvertrag an, da das Unternehmen keine Mitarbeiter beschäftigt.`;

const dDatum = (iso) => (iso ? new Date(iso + "T12:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
// Ausgefüllter Wert auf einer Linie, sonst leere Linie zum Ausfüllen von Hand
const linie = (wert, breite) => breite
  ? `<span class="wv-inl" style="min-width:${breite}px">${wert ? esc(wert) : "&nbsp;"}</span>`
  : `<div class="wv-ln">${wert ? esc(wert) : ""}</div>`;
const feld = (label, wert) => `<div><div class="wv-lbl">${esc(label)}</div>${linie(wert)}</div>`;
const kaestchen = (an) => `<span class="wv-box">${an ? "✕" : ""}</span>`;

export function ansicht(kopf, inhalt, id) {
  const b = store.get(id);
  if (!b) { location.hash = "#/"; return; }
  kopf("Werkvertrag", `#/b/${id}`);
  const f = firma();
  const werk = b.wvWerk ?? b.angebotText ?? "Liefern und verlegen der Wand- und Bodenfliesen";
  const art = b.wvArt || "abmass";
  const pauschal = b.wvPauschal || "";
  const sonstiges = b.wvSonstiges || "";
  const mwstZeile = b.wvMwstZeile ?? "";
  const vertragNr = b.wvNr || "";
  const vertragDatum = b.wvDatum || "";
  const kundeAdresse = b.kundeWohnadresse || "";
  const adrZeilen = (f.adresse || "").split("\n").map((z) => z.trim()).filter(Boolean);
  const sitz = adrZeilen.join(", ");
  const kollektiv = f.kollektivText || standardKollektiv(f);
  const baustelle = [b.adresse, b.bauparzelle].filter(Boolean).join(", ");

  // Steuernummer und MwSt.-Nr. der Firma: sind sie gleich, nur einmal nennen
  const stnr = (f.steuernr || "").trim(), mwstnr = (f.ustid || "").trim();
  const gleich = stnr && mwstnr && stnr.replace(/\s/g, "") === mwstnr.replace(/\s/g, "");
  const nrLabel = gleich ? "Steuer- und MwSt.-Nr." : "Steuernummer / MwSt.-Nr.";
  const nrWert = gleich ? stnr : [stnr, mwstnr].filter(Boolean).join(" / ");

  const warnungen = [];
  if (!f.name || !stnr) warnungen.push(`Bei den Firmendaten fehlen Name oder Steuernummer. <a class="link" href="#/einstellungen">Unter ⚙ Einstellungen eintragen</a>`);
  if (istPersonenSteuernr(stnr) && istGesellschaft(f.name))
    warnungen.push(`Als Steuernummer der Firma steht eine <b>persönliche</b> Steuernummer (${esc(stnr)}). Die ${esc(f.name)} hat eine eigene Steuernummer – bei einer KG meist gleich wie die MwSt.-Nr.${mwstnr ? ` (${esc(mwstnr)})` : ""}. <a class="link" href="#/einstellungen">In den Firmendaten korrigieren</a>`);
  const fehlt = [[b.kunde, "Name"], [kundeAdresse, "Wohnadresse"], [b.kundeSteuernr, "Steuernummer"]].filter(([v]) => !v).map(([, l]) => l);
  if (fehlt.length) warnungen.push(`Beim Auftraggeber fehlt noch: ${fehlt.join(", ")} (bleibt sonst als Linie zum Ausfüllen). <a class="link" href="#" data-kunde>Jetzt eintragen</a>`);

  const kopfzeile = (titel) => `<header class="wv-lauf"><b>${esc(titel)}</b><span>${esc(f.name || "")}</span></header>`;
  const fuss = (links, seite) => `<footer class="wv-fuss"><span>${links}</span><span>Seite ${seite} von 3</span></footer>`;

  inhalt.innerHTML = `
    <div class="nicht-drucken dok-steuerung">
      <div class="filter">${Object.entries(ARTEN).map(([k, l]) => `<a class="chip ${k === "werkvertrag" ? "aktiv" : ""}" href="#/dok/${id}/${k}">${l}</a>`).join("")}</div>
      ${warnungen.map((w) => `<p class="warnbox">${w}</p>`).join("")}
      <form class="karte form" id="wv-form">
        <div class="felder">
          <label class="feld halb"><span>Vertrags-Nr. (optional)</span><input name="nr" value="${esc(vertragNr)}"></label>
          <label class="feld halb"><span>Datum (leer = von Hand)</span><input name="datum" type="date" value="${esc(vertragDatum)}"></label>
          <label class="feld"><span>Arbeiten (Gegenstand)</span><input name="werk" value="${esc(werk)}"></label>
          <label class="feld halb"><span>Verrechnung</span><select name="art">
            <option value="abmass" ${art === "abmass" ? "selected" : ""}>Auf Abmaß (Angebotspreise)</option>
            <option value="pauschal" ${art === "pauschal" ? "selected" : ""}>Pauschalpreis</option>
            <option value="offen" ${art === "offen" ? "selected" : ""}>Nichts ankreuzen</option>
          </select></label>
          <label class="feld halb" ${art === "pauschal" ? "" : "hidden"}><span>Pauschalpreis € (netto)</span><input name="pauschal" inputmode="decimal" value="${esc(pauschal)}"></label>
          <label class="feld"><span>Sonstige Vereinbarungen (optional)</span><textarea name="sonstiges" rows="2">${esc(sonstiges)}</textarea></label>
          <label class="feld"><span>MwSt.-Erklärung (Seite 3): Zeile ankreuzen</span><select name="mwstZeile">
            <option value="">– nichts ankreuzen (Kunde kreuzt an) –</option>
            ${MWST_ZEILEN.map(([t, , s], i) => `<option value="${i}" ${String(i) === String(mwstZeile) ? "selected" : ""}>${esc(t)} (${esc(s)})</option>`).join("")}
          </select></label>
        </div>
      </form>
      <div class="knopfreihe"><button class="btn primaer" id="wv-drucken">🖨 Drucken / als PDF speichern</button>
        <button class="btn" id="wv-drive">☁ PDF in Drive speichern</button>
        <button class="btn" data-kunde>✎ Kundendaten &amp; Baustelle</button></div>
    </div>

    <article class="dok wv">
      <section class="wv-seite">
        <div class="wv-band"></div>
        <header class="wv-kopf">
          <div><b>${esc(f.name || "Deine Firma")}</b>${adrZeilen.map((z) => `<div>${esc(z)}</div>`).join("")}${nrWert ? `<div>${esc(nrLabel)} ${esc(nrWert)}</div>` : ""}</div>
          <div class="wv-kontakt">${f.kontakt ? esc(f.kontakt).replace(/\s*[·|,;]\s*/g, "<br>") : ""}</div>
        </header>
        <div class="wv-titelzeile"><h1>Werkvertrag</h1><div>Nr. ${linie(vertragNr, 70)} vom ${linie(dDatum(vertragDatum), 90)}</div></div>
        <p class="wv-unter">Werkvertrag (contratto d’appalto) im Sinne der Art. 1655 ff. des italienischen Zivilgesetzbuches</p>
        <div class="wv-parteien">
          <div class="wv-partei"><div class="wv-ptitel">Auftraggeber</div>
            ${feld("Name", b.kunde)}${feld("Wohnadresse", kundeAdresse)}${feld("Steuernummer", b.kundeSteuernr)}${feld("Telefon / E-Mail", b.telefon)}</div>
          <div class="wv-partei"><div class="wv-ptitel">Auftragnehmer</div>
            ${feld("Firma", f.name)}${feld("Sitz", sitz)}${feld(nrLabel, nrWert)}${feld("Vertreten durch", f.vertreter)}</div>
        </div>
        <div class="wv-abschnitt"><h2><span>1</span>Gegenstand des Auftrags</h2>
          <p>Der Auftraggeber überträgt dem Auftragnehmer, der annimmt, die fachgerechte Ausführung folgender Arbeiten:</p>
          <div class="wv-ln wv-fett">${esc(werk)}</div>
          <div class="wv-zwei">${feld("Baustelle (Adresse, Bp., K.G.)", baustelle)}${feld("Baugenehmigung (Nr. / Datum)", b.baugenehmigung)}</div>
          <p>Bestandteil dieses Vertrags ist das Angebot Nr. ${linie(b.angebotNr, 60)} vom ${linie(dDatum(b.angebotDatum), 100)}. Nicht darin enthaltene Arbeiten sind nicht Teil des Auftrags.</p>
        </div>
        <div class="wv-abschnitt"><h2><span>2</span>Verrechnung und Preise</h2>
          <div class="wv-wahl">${kaestchen(art === "abmass")}<p><b>Auf Abmaß</b> zu den Einheitspreisen des oben genannten Angebots. Abgerechnet werden die tatsächlich verlegten Mengen.</p></div>
          <div class="wv-wahl">${kaestchen(art === "pauschal")}<p><b>Pauschalpreis</b> von € ${linie(art === "pauschal" ? pauschal : "", 110)} zuzüglich MwSt.</p></div>
          <p class="wv-klein">Alle Preise verstehen sich ohne MwSt. Der anzuwendende MwSt.-Satz ergibt sich aus der Erklärung des Auftraggebers auf Seite 3.</p>
        </div>
        ${fuss(`Werkvertrag · ${esc(f.name || "")}`, 1)}
      </section>

      <section class="wv-seite">
        <div class="wv-band"></div>
        ${kopfzeile("Werkvertrag")}
        <div class="wv-abschnitt"><h2><span>3</span>Allgemeine Bestimmungen</h2>
          <p>${esc(kollektiv)} Soweit hier nicht anders geregelt, gelten die Bestimmungen des Zivilgesetzbuches (Art. 1655 ff. ZGB). Gerichtsstand ist Bozen.</p>
          <div class="wv-lbl" style="margin-top:10px">Sonstige Vereinbarungen</div>
          ${sonstiges ? `<div class="wv-ln" style="white-space:pre-line">${esc(sonstiges)}</div>` : `<div class="wv-ln wv-hoch"></div>`.repeat(4)}
        </div>
        <div class="wv-unterschriften">
          <div class="wv-zwei">${feld("Ort", "")}${feld("Datum", dDatum(vertragDatum))}</div>
          <div class="wv-zwei"><div><div class="wv-sig"></div><small>Unterschrift Auftraggeber</small></div><div><div class="wv-sig"></div><small>Unterschrift Auftragnehmer</small></div></div>
        </div>
        ${fuss("Laut Art. 5 Abs. 2 DPR 131/86 keine Registrierungspflicht (Vertrag unterliegt der MwSt.)", 2)}
      </section>

      <section class="wv-seite">
        <div class="wv-band"></div>
        ${kopfzeile("Werkvertrag · Anlage")}
        <h2 class="wv-h2gross">Erklärung des Auftraggebers zum MwSt.-Satz</h2>
        <p class="wv-mittel">Der unterfertigte Auftraggeber erklärt unter eigener Verantwortung und in Kenntnis der Folgen unwahrer Erklärungen (Art. 76 D.P.R. 445/2000, Art. 495 StGB), dass die Voraussetzungen für den angekreuzten MwSt.-Satz gegeben sind. Es handelt sich um:</p>
        <div class="wv-tab">
          <div class="wv-zeile wv-tabkopf"><span></span><span>Art der Arbeiten</span><span>MwSt.</span><span>Rechtsgrundlage</span></div>
          ${MWST_ZEILEN.map(([t, d, s, r], i) => `<div class="wv-zeile">${kaestchen(String(i) === String(mwstZeile))}<div><b>${esc(t)}</b>${d ? `<small>${esc(d)}</small>` : ""}</div><b>${esc(s)}</b><small>${esc(r)}</small></div>`).join("")}
        </div>
        <p class="wv-mittel">Ändern sich diese Angaben, teilt der Auftraggeber dies dem Auftragnehmer unverzüglich mit. Werden die Steuervorteile von der Finanzbehörde aberkannt, trägt der Auftraggeber die nachzuzahlende MwSt. samt Strafen, Zinsen und Spesen und hält den Auftragnehmer schadlos.</p>
        <p class="wv-klein">Datenschutz: Die personenbezogenen Daten werden nur zur Abwicklung dieses Auftrags verarbeitet (Verordnung (EU) 2016/679).</p>
        <div class="wv-zwei wv-unten"><div><div class="wv-sig">${esc(dDatum(vertragDatum))}</div><small>Datum</small></div><div><div class="wv-sig"></div><small>Unterschrift Auftraggeber</small></div></div>
        ${fuss(`Werkvertrag · ${esc(f.name || "")}`, 3)}
      </section>
    </article>`;

  const form = $("#wv-form");
  const speichern = async (daten) => { await store.speichern({ ...store.get(id), ...daten }); ansicht(kopf, inhalt, id); };
  form.nr.onchange = () => speichern({ wvNr: form.nr.value.trim() });
  form.datum.onchange = () => speichern({ wvDatum: form.datum.value });
  form.werk.onchange = () => speichern({ wvWerk: form.werk.value.trim() });
  form.art.onchange = () => speichern({ wvArt: form.art.value });
  form.pauschal.onchange = () => speichern({ wvPauschal: form.pauschal.value.trim() });
  form.sonstiges.onchange = () => speichern({ wvSonstiges: form.sonstiges.value.trim() });
  form.mwstZeile.onchange = () => speichern({ wvMwstZeile: form.mwstZeile.value });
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

