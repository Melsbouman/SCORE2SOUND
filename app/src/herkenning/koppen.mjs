// Herkenning, stap HEADS (naar het voorbeeld van Audiveris): nootkoppen zoeken met sjablonen uit een muzieklettertype, in
// eigen code. Werkwijze, in eigen woorden:
// 1. Op het beeld zonder notenbalklijnen (vormen.mjs) zoeken we per balk op elke lijn en tussenruimte, ook op de hulplijnen tot
//    vier lijnafstanden boven en onder de balk.
// 2. Een sjabloon (zwart, half of heel) vergelijken we op een plek met drie soorten pixels: de zwarte pixels van het teken
//    wegen 6, het gat binnenin (bij een halve of hele noot) 4, en een rand van wit eromheen 1. De score is het gewogen deel
//    dat klopt.
// 3. Alleen plekken waar het midden van de kop zwart is (zwarte kop) of de rand van de kop zwart is (halve of hele) proberen
//    we; dat scheelt veel rekenwerk.
// 4. Van treffers die elkaar overlappen houden we de beste.
// 5. Een blokje van een oude meermaatsrust (gevuld, smaller dan een kop, met rechte kanten op de tweede lijn en de middelste of
//    vierde lijn; rusten.mjs) lijkt op een zwarte kop, maar is er geen.
// Uitkomst per balk: [{ x, y, stap, soort, score }], met x en y het midden van de kop in pixels en stap de plek op de balk
// (0 = bovenste lijn, 8 = onderste lijn, oneven = tussenruimte, negatief = erboven).
import { sjabloon } from './sjablonen.mjs';

const SOORTEN = [['zwart', 'kop-zwart'], ['half', 'kop-half'], ['heel', 'kop-heel']];

// Een tweede kans voor een halve kop: een sjabloon waarvan alleen de buitenrand van het zwart telt. Lettertypen verschillen in
// hoe dik de rand van een open kop is (Bravura heeft een dikke, schuine rand, veel gravures een dunne), en op een lichte scan is
// de rand dun. De binnenrand telt dan niet mee, zwart of wit, en ook pixels op een weggehaalde notenbalklijn niet (`open`, zie
// maakKopScore). Zo'n sjabloon past ook op het rondje van een mol of het vakje van een herstellingsteken; daarom moet het gewone
// sjabloon op die plek ook redelijk passen (GEWOON_DREMPEL). Bij een hele kop gaf de buitenrand alleen te veel valse koppen.
const GEWOON_DREMPEL = 0.7;
// Een halve kop met een dikke rand: zo goed moet een sjabloon nog passen, en zoveel wit moet erin zitten.
// (Onder 10 pixels lijnafstand is zo'n gaatje niet meer te onderscheiden van wit naast de kop.)
const DREMPEL_DIKKE_RAND = 0.65;
const GAT_DIKKE_RAND = 0.13;
// Het gat (in lijnafstanden in het kwadraat) dat met een stok genoeg is voor het tweede halve sjabloon.
const GAT_MET_STOK = 0.3;
// Zoveel groter dan in het lettertype is het derde halve sjabloon: met de hand gestoken koppen in oude uitgaven.
const GROTE_KOP = 1.2;
// Hoe dicht een open kop bij de drempel moet komen om ook een paar pixels hoger en lager te proberen.
const BIJNA = 0.12;
// Een derde kans voor een halve kop: op en tegen een notenbalklijn blijft er na het weghalen van de lijn weinig van een dunne
// rand over, en de score komt net niet bij de drempel. Met een stok en een gat erin (zie heeftStok en heeftGat) is deze lager.
const DREMPEL_MET_STOK = 0.73;
function alleenBuitenrand(t) {
  const { breedte: w, hoogte: h } = t;
  const buiten = (x, y) => x < 0 || y < 0 || x >= w || y >= h || (!t.pixels[y * w + x] && !t.binnen[y * w + x]);
  const pixels = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (t.pixels[i] && (buiten(x - 1, y) || buiten(x + 1, y) || buiten(x, y - 1) || buiten(x, y + 1))) pixels[i] = 1;
    }
  }
  return { ...t, pixels };
}

// De score van een kopsjabloon met zijn ankerpunt op (ax, ay): zwarte pixels van het teken wegen 6, het gat binnenin 4, een
// rand wit eromheen 1. Ook gebruikt door kop.mjs (is er vlak na een voorteken een noot?).
// Met het beeld vóór het weghalen van de notenbalklijnen (zw) tellen bij een sjabloon met `t.open` pixels op een weggehaalde
// lijn niet mee: daar weten we niet of de kop zwart was. Een open kop met een dunne rand tussen twee lijnen raakt met zijn
// boven- en onderrand de lijnen, en die rand is met de lijn weggehaald.
export function maakKopScore(kaal, lijnafstand, zw = null) {
  const { breedte, hoogte, pixels } = kaal;
  const zwart = (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && pixels[y * breedte + x] === 1;
  const opLijn = zw ? (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && zw.pixels[y * breedte + x] === 1 && pixels[y * breedte + x] !== 1 : () => false;
  const rand = Math.max(1, Math.round(lijnafstand * 0.15));
  return (t, ax, ay) => {
    const x0 = ax - t.ankerX;
    const y0 = ay - t.ankerY;
    let goed = 0;
    let totaal = 0;
    for (let y = -rand; y < t.hoogte + rand; y += 1) {
      for (let x = -rand; x < t.breedte + rand; x += 1) {
        const binnenSjabloon = x >= 0 && x < t.breedte && y >= 0 && y < t.hoogte;
        const i = y * t.breedte + x;
        let gewicht;
        let wilZwart;
        if (binnenSjabloon && t.pixels[i]) { gewicht = 6; wilZwart = true; } else if (binnenSjabloon && t.binnen[i]) { gewicht = 4; wilZwart = false; } else if (!binnenSjabloon) { gewicht = 1; wilZwart = false; } else continue;
        if (t.open && opLijn(x0 + x, y0 + y)) continue;
        totaal += gewicht;
        if (zwart(x0 + x, y0 + y) === wilZwart) goed += gewicht;
      }
    }
    return goed / totaal;
  };
}

export function zoekNootkoppen(kaal, raster, schaal, { drempel = 0.78, balkkoppen = null, zw = null } = {}) {
  const { breedte, hoogte, pixels } = kaal;
  const ia = schaal.lijnafstand;
  const zwart = (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && pixels[y * breedte + x] === 1;
  const sjablonen = SOORTEN.map(([soort, naam]) => ({ soort, open: soort === 'heel', ...sjabloon(naam, ia) }));
  const halfGewoon = sjablonen.find((t) => t.soort === 'half');
  sjablonen.push({ ...alleenBuitenrand(halfGewoon), open: true, gewoon: { ...halfGewoon, open: true } });
  const groot = { soort: 'half', open: true, ...sjabloon('kop-half', ia * GROTE_KOP) };
  sjablonen.push({ ...alleenBuitenrand(groot), open: true, gewoon: groot, groot: true });
  const score = maakKopScore(kaal, ia, zw);
  // Een dunne open kop op een scan is soms een paar pixels breder dan het sjabloon: bij het tweede halve sjabloon zoeken we de
  // randen in de voorkeuze met wat speling.
  const speling = Math.max(1, Math.round(ia * 0.15));
  const hoogteSpeling = Math.max(1, Math.round(ia * 0.2));
  const randZwart = (x, y, richting, ruim) => { for (let d = 0; d <= (ruim ? speling : 0); d += 1) if (zwart(x + d * richting, y)) return true; return false; };

  // Een kop ver buiten de balk (vanaf de tweede hulplijn) heeft hulplijnen tussen zich en de balk: dunne horizontale lijnen die
  // aan beide kanten wat buiten de kop uitsteken. Zonder die lijnen is het iets anders (een repetitiecijfer, een letter). Bij een
  // open kop eisen we beide kanten echt, anders is de tweede p van pp een halve noot.
  const heeftHulplijnen = (balk, x, stap, kopBreedte, open) => {
    const richting = stap < 0 ? -1 : 1;
    const eerste = stap < 0 ? -2 : 10;
    const laatste = stap < 0 ? Math.ceil(stap / 2) * 2 : Math.floor(stap / 2) * 2;
    for (let lijn = eerste; richting < 0 ? lijn >= laatste : lijn <= laatste; lijn += 2 * richting) {
      const y = Math.round(balk.lijnen[0].a + balk.lijnen[0].b * x + (lijn * ia) / 2);
      let gevonden = false;
      for (let dy = -Math.ceil(schaal.lijndikte); dy <= Math.ceil(schaal.lijndikte) && !gevonden; dy += 1) {
        let l = Math.round(x);
        let r = Math.round(x);
        while (zwart(l - 1, y + dy) && x - l < ia * 2) l -= 1;
        while (zwart(r + 1, y + dy) && r - x < ia * 2) r += 1;
        if (r - l + 1 >= kopBreedte * 1.15 && (!open || (l < x - kopBreedte / 2 && r > x + kopBreedte / 2))) gevonden = true;
      }
      if (!gevonden) return false;
    }
    return true;
  };

  // Een zwarte "kop" in een waardestreep: vanuit het midden loopt een dikke zwarte strook naar links en rechts veel verder dan
  // een kop (of twee koppen van een akkoord) breed is. We volgen de strook kolom voor kolom, zodat een schuine streep meetelt.
  // Een hulplijn of rest van een notenbalklijn is dunner dan die strook en telt niet.
  const minDik = Math.max(Math.ceil(schaal.lijndikte) + 1, Math.round(ia * 0.35));
  const strookRond = (x, y) => {
    if (!zwart(x, y)) return null;
    let boven = y;
    while (zwart(x, boven - 1) && y - boven < ia) boven -= 1;
    let onder = y;
    while (zwart(x, onder + 1) && onder - y < ia) onder += 1;
    return { boven, onder };
  };
  const loopt = (x, y, richting, ver) => {
    let yy = y;
    let d = 0;
    while (d < ver) {
      const xx = x + richting * (d + 1);
      // De streep schuift per kolom hoogstens een pixel of twee.
      const s = strookRond(xx, yy) ?? strookRond(xx, yy - 1) ?? strookRond(xx, yy + 1);
      if (!s || s.onder - s.boven + 1 < minDik) break;
      // Bij een stok is de strook hoog: daar houden we de hoogte vast.
      if (s.onder - s.boven + 1 <= ia * 0.8) yy = Math.round((s.boven + s.onder) / 2);
      d += 1;
    }
    return d;
  };
  const inWaardestreep = (x, y) => {
    const s = strookRond(x, y);
    if (!s || s.onder - s.boven + 1 < minDik) return false;
    const midden = s.onder - s.boven + 1 <= ia * 0.8 ? Math.round((s.boven + s.onder) / 2) : y;
    // Twee koppen naast elkaar (seconde, divisi) zijn samen zo'n 2,6 lijnafstanden: de grens ligt daarboven.
    const ver = Math.round(ia * 3);
    return loopt(x, midden, -1, ver) + loopt(x, midden, 1, ver) >= ver;
  };

  // Op het beeld met notenbalklijnen (zw): daar zijn stokken en de rand van een open kop nog heel.
  const inkt = (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && zw.pixels[y * breedte + x] === 1;
  // Hoe ver loopt er vanaf (x, y) een rechte lijn omhoog (-1) of omlaag (1)?
  const lijnLengte = (x, y, richting) => {
    let xx = x;
    let d = 0;
    while (d < ia * 2) {
      const yy = y + richting * d;
      if (!inkt(xx, yy)) {
        if (inkt(xx - 1, yy)) xx -= 1; else if (inkt(xx + 1, yy)) xx += 1; else break;
      }
      d += 1;
    }
    return d;
  };
  // Staat er van y1 tot y2 een (bijna) ononderbroken lijn rond kolom x?
  const doorlopend = (x, y1, y2) => {
    const marge = Math.max(2, Math.round(ia * 0.2));
    const boven = Math.round(Math.min(y1, y2));
    const onder = Math.round(Math.max(y1, y2));
    let raak = 0;
    for (let y = boven; y <= onder; y += 1) {
      for (let d = -marge; d <= marge; d += 1) if (inkt(x + d, y)) { raak += 1; break; }
    }
    return raak >= (onder - boven + 1) * 0.9;
  };
  // Een stok die niet schuin staat: links omlaag of rechts omhoog, tot twee en een halve lijnafstand.
  const heeftRechteStok = (links, y, kopBreedte) => doorlopend(links, y + Math.round(ia * 0.5), y + Math.round(ia * 2.5))
    || doorlopend(links + kopBreedte - 1, y - Math.round(ia * 0.5), y - Math.round(ia * 2.5));
  // Een stok is dun. Het lijf van een kwartrust is dat niet: daar is de strook breder dan een halve lijnafstand. Heel lange
  // stroken zijn notenbalklijnen en tellen niet mee.
  const isDun = (x, y1, y2) => {
    const marge = Math.max(2, Math.round(ia * 0.2));
    let rijen = 0;
    let dik = 0;
    for (let y = Math.round(Math.min(y1, y2)); y <= Math.round(Math.max(y1, y2)); y += 1) {
      const d = [0, -1, 1, -2, 2, -3, 3].find((v) => Math.abs(v) <= marge && inkt(x + v, y));
      if (d === undefined) continue;
      let l = x + d; while (inkt(l - 1, y) && x - l < ia * 2) l -= 1;
      let r = x + d; while (inkt(r + 1, y) && r - x < ia * 2) r += 1;
      if (r - l + 1 >= ia * 2) continue;
      rijen += 1;
      if (r - l + 1 > ia * 0.55) dik += 1;
    }
    return dik <= rijen * 0.3;
  };
  const heeftDunneStok = (links, y, kopBreedte) => [[links, 1], [links + kopBreedte - 1, -1]].some(([x, richting]) => {
    const [y1, y2] = [y + richting * Math.round(ia * 0.8), y + richting * Math.round(ia * 2.5)];
    return doorlopend(x, y1, y2) && isDun(x, y1, y2);
  });
  // Precies een stok: rechts omhoog of links omlaag, en aan de andere kant van de kop geen rechte lijn. Een mol of een
  // herstellingsteken heeft zijn lijn links omhoog, en tussen twee stokken onder een waardestreep staat geen halve noot.
  const heeftStok = (links, y, kopBreedte) => {
    const marge = Math.max(2, Math.round(ia * 0.25));
    const half = Math.round(ia * 0.5);
    const langs = (x, past) => { for (let d = -marge; d <= marge; d += 1) if (past(x + d)) return true; return false; };
    const stok = (x, richting) => langs(x, (xx) => lijnLengte(xx, y + richting * half, richting) >= ia * 2 && lijnLengte(xx, y - richting * half, -richting) < ia);
    const lijn = (x) => langs(x, (xx) => lijnLengte(xx, y - half, -1) >= ia * 1.2 || lijnLengte(xx, y + half, 1) >= ia * 1.2);
    const rechts = links + kopBreedte - 1;
    return (stok(rechts, -1) && !lijn(links)) || (stok(links, 1) && !lijn(rechts));
  };
  // Een gat: wit rond het midden van de kop dat binnen de maten van een kop door zwart is ingesloten.
  const heeftGat = (mx, my) => {
    const zoek = Math.max(2, Math.round(ia * 0.3));
    const gezien = new Set();
    for (let sy = my - zoek; sy <= my + zoek; sy += 1) {
      for (let sx = mx - 2; sx <= mx + 2; sx += 1) {
        if (inkt(sx, sy) || gezien.has(sy * breedte + sx)) continue;
        const rij = [[sx, sy]];
        gezien.add(sy * breedte + sx);
        let n = 0;
        let dicht = true;
        while (rij.length && dicht) {
          const [px, py] = rij.pop();
          n += 1;
          if (Math.abs(px - mx) > ia * 0.6 || Math.abs(py - my) > ia * 0.45) dicht = false;
          for (const [qx, qy] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
            if (inkt(qx, qy) || gezien.has(qy * breedte + qx)) continue;
            gezien.add(qy * breedte + qx);
            rij.push([qx, qy]);
          }
        }
        if (dicht && n >= ia * ia * 0.08) return true;
      }
    }
    return false;
  };
  // Hoeveel ingesloten wit zit er samen rond het midden (in lijnafstanden in het kwadraat)? Een halve kop met een dikke rand
  // heeft alleen een smal schuin gaatje, dat een notenbalklijn vaak in tweeën deelt.
  const gatOpp = (mx, my) => {
    const gezien = new Set();
    let som = 0;
    for (let sy = Math.round(my - ia * 0.3); sy <= my + ia * 0.3; sy += 1) {
      for (let sx = Math.round(mx - ia * 0.35); sx <= mx + ia * 0.35; sx += 1) {
        if (inkt(sx, sy) || gezien.has(sy * breedte + sx)) continue;
        const rij = [[sx, sy]];
        gezien.add(sy * breedte + sx);
        let n = 0;
        let dicht = true;
        while (rij.length && dicht) {
          const [px, py] = rij.pop();
          n += 1;
          if (Math.abs(px - mx) > ia * 0.65 || Math.abs(py - my) > ia * 0.5) dicht = false;
          for (const [qx, qy] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
            if (inkt(qx, qy) || gezien.has(qy * breedte + qx)) continue;
            gezien.add(qy * breedte + qx);
            rij.push([qx, qy]);
          }
        }
        // Een paar witte pixels in een korrelige kop tellen niet.
        if (dicht && n >= 3) som += n;
      }
    }
    return som / (ia * ia);
  };
  // Een dikke strook die vlak boven of onder de kop veel breder is dan de kop: een waardestreep (of tremolo).
  const streepNaast = (mx, my) => {
    const ver = Math.round(ia * 2);
    for (let y = Math.round(my - ia * 0.8); y <= my + ia * 0.8; y += 1) {
      const s = strookRond(mx, y);
      if (s && s.onder - s.boven + 1 >= minDik && loopt(mx, y, -1, ver) + loopt(mx, y, 1, ver) >= ia * 1.5) return true;
    }
    return false;
  };

  // Aan het einde van een (schuine) waardestreep loopt vlak bij het midden een dikke strook ver door; in een kop niet. Op het
  // beeld met notenbalklijnen, want een streep langs een lijn gaat met die lijn weg; de lijn zelf is te dun om mee te tellen.
  const dikOp = (x, y) => {
    if (!inkt(x, y)) return null;
    let boven = y; while (inkt(x, boven - 1) && y - boven < ia) boven -= 1;
    let onder = y; while (inkt(x, onder + 1) && onder - y < ia) onder += 1;
    if (onder - boven + 1 < minDik) return null;
    // Een stok die de strook kruist, is hoger dan een lijnafstand: daar blijven we op dezelfde hoogte.
    return onder - boven + 1 > ia ? y : Math.round((boven + onder) / 2);
  };
  const balkEinde = (mx, my) => {
    const ver = Math.round(ia * 3);
    for (let y0 = Math.round(my - ia * 0.6); y0 <= my + ia * 0.6; y0 += 1) {
      let samen = 0;
      for (const richting of [-1, 1]) {
        let y = y0;
        for (let d = 1; d <= ver; d += 1) {
          const x = mx + richting * d;
          const volgende = dikOp(x, y) ?? dikOp(x, y - 1) ?? dikOp(x, y + 1);
          if (volgende === null) break;
          y = volgende;
          samen += 1;
        }
      }
      if (dikOp(mx, y0) !== null && samen >= ia * 2) return true;
    }
    return false;
  };

  // Welk deel van het vierkant rond (mx, my) met deze halve zijde is zwart?
  const vol = (mx, my, half) => {
    let donker = 0;
    for (let dy = -half; dy <= half; dy += 1) for (let dx = -half; dx <= half; dx += 1) if ((zw ? inkt : zwart)(mx + dx, my + dy)) donker += 1;
    return donker / (2 * half + 1) ** 2;
  };
  // Is de smalle plek bij (mx, y) geen kop? Bij een lus van een cijfer in de maatsoort staat de rest van het cijfer erboven
  // of eronder; in een stuk wit tussen dikke strepen en koppen zijn de vier hoeken rondom zwart, bij een ovaal wit.
  const geenKop = (mx, y) => {
    const groot = Math.round(ia * 0.5);
    const ver = Math.round(ia * 1.25);
    if (vol(mx, y - ver, groot) > 0.3 || vol(mx, y + ver, groot) > 0.5) return true;
    let hoeken = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) hoeken += vol(mx + sx * Math.round(ia * 0.75), y + sy * Math.round(ia * 0.55), Math.floor(ia * 0.15) + 1);
    return hoeken > 2;
  };

  return raster.balken.map((balk, b) => {
    const treffers = [];
    const yOp = (stap, x) => balk.lijnen[0].a + balk.lijnen[0].b * x + (stap * ia) / 2;
    // Sleutel, voortekening en maatsoort staan aan het begin van de balk; daar staan geen noten (de onderste krul van een
    // vioolsleutel lijkt op een zwarte kop). Zonder gelezen balkkop (kop.mjs) slaan we de eerste drie lijnafstanden over.
    const kopEinde = balkkoppen?.[b]?.einde ?? balk.links + Math.round(ia * 3);
    const van = Math.max(0, Math.round(kopEinde));
    const tot = Math.min(breedte - 1, balk.rechts);
    // De cijfers van een maatsoortwissel midden in de regel (kop.mjs) zijn geen koppen.
    const wissels = balkkoppen?.[b]?.wissels ?? [];
    for (let stap = -8; stap <= 16; stap += 1) {
      for (let x = van; x <= tot; x += 1) {
        if (wissels.length && wissels.some((w) => x >= w.x && x <= w.rechts)) continue;
        const y = Math.round(yOp(stap, x));
        for (const t of sjablonen) {
          // Snelle voorkeuze: bij een zwarte kop moet het midden zwart zijn, bij een halve of hele de linker- en rechterrand.
          const midden = x - t.ankerX + Math.round(t.breedte / 2);
          // Een hele noot is in sommige lettertypen een paar pixels smaller dan het sjabloon: dan zoeken we de randen ook naar binnen.
          let smal = false;
          if (t.soort === 'zwart') { if (!zwart(midden, y)) continue; } else {
            const links = x - t.ankerX + 1;
            const rechts = x - t.ankerX + t.breedte - 2;
            const linkerRand = randZwart(links, y, -1, !!t.gewoon);
            const rechterRand = randZwart(rechts, y, 1, !!t.gewoon);
            if (!linkerRand || !rechterRand) {
              if (t.soort !== 'heel' || !(linkerRand || randZwart(links, y, 1, true)) || !(rechterRand || randZwart(rechts, y, -1, true))) continue;
              smal = true;
            }
          }
          // Zo'n smalle plek is ook het wit tussen stokken en strepen (die lopen boven en onder door) of een lus van een cijfer.
          if (smal && (geenKop(midden, y) || !!zw && [x - t.ankerX + 1, x - t.ankerX + t.breedte - 2].some((xx) => doorlopend(xx, y - ia, y + ia)))) continue;
          // Een schuine, dikke ovaal (handschriftletter) past alleen op de buitenrand: dan zijn een lange stok en een groot gat genoeg.
          // (De stok van een achtste met vlag of het eind van een meermaatsrust is korter.)
          const langeStok = (links, yy, kopBreedte) => doorlopend(links + kopBreedte - 1, yy - ia, yy - ia * 3) || doorlopend(links, yy + ia, yy + ia * 3);
          // Een lijn die naast de kop zowel boven als onder doorloopt (maatstreep, herstellingsteken) is geen stok.
          const maatstreepBij = (links, yy, kopBreedte) => [links, links + kopBreedte - 1].some((xx) => doorlopend(xx, yy - ia, yy + ia));
          // Een maatstreep is ook te herkennen aan zijn lengte: hij loopt van de bovenste tot de onderste balklijn. Zo valt een
          // fermate of een achtste rust vlak na de streep niet als kop met een stok op.
          const lijnOp = (i, xx) => balk.lijnen[i].a + balk.lijnen[i].b * xx;
          const heleMaatstreep = (links) => {
            const marge = Math.max(2, Math.round(ia * 0.25));
            for (let xx = links - marge; xx <= links + marge; xx += 1) {
              let gemist = 0;
              for (let yb = Math.round(lijnOp(0, xx)); yb <= Math.round(lijnOp(4, xx)); yb += 1) if (![-1, 0, 1].some((dx) => inkt(xx + dx, yb))) gemist += 1;
              if (gemist <= 1) return true;
            }
            return false;
          };
          // Onder het bovenste cijfer van de maatsoort staat het onderste: veel zwart twee lijnafstanden lager.
          const cijferEronder = (mx, yy) => {
            const half = Math.round(ia * 0.5);
            let donker = 0;
            for (let dy = -half; dy <= half; dy += 1) for (let dx = -half; dx <= half; dx += 1) if (zwart(mx + dx, yy + 2 * Math.round(ia) + dy)) donker += 1;
            return donker > (2 * half + 1) ** 2 * 0.25;
          };
          const openMetStok = (links, mx, yy, kopBreedte) => heeftStok(links, yy, kopBreedte) && heeftDunneStok(links, yy, kopBreedte) && langeStok(links, yy, kopBreedte) && gatOpp(mx, yy) >= GAT_MET_STOK && !balkEinde(mx, yy)
            && !maatstreepBij(links, yy, kopBreedte) && !heleMaatstreep(links) && !cijferEronder(mx, yy);
          // Past het sjabloon op hoogte yy? (Bij het tweede halve sjabloon moet ook het gewone redelijk passen, of er staat een stok.)
          const past = (yy) => {
            const v = score(t, x, yy);
            // Het grote sjabloon telt alleen als ook de hele vorm redelijk past en er een stok aan het gat zit.
            if (t.groot) return { v, ja: v >= drempel && score(t.gewoon, x, yy) >= GEWOON_DREMPEL && !!zw && openMetStok(x - t.ankerX, midden, yy, t.breedte) };
            return { v, ja: v >= drempel && (!t.gewoon || score(t.gewoon, x, yy) >= GEWOON_DREMPEL || !!zw && openMetStok(x - t.ankerX, midden, yy, t.breedte)) };
          };
          let beste = past(y);
          let ky = y;
          // Een open kop die net niet past, staat op een scan soms een paar pixels boven of onder zijn plek op de balk (tot
          // ongeveer een vijfde lijnafstand). Bij zwarte koppen niet: die worden al goed gevonden, en met speling schuiven ze
          // naar een buurplek.
          if (!beste.ja && t.soort !== 'zwart' && beste.v >= drempel - BIJNA) {
            for (let d = 1; d <= hoogteSpeling; d += 1) {
              for (const dy of [-d, d]) {
                const p = past(y + dy);
                if (p.ja && (!beste.ja || p.v > beste.v)) { beste = p; ky = y + dy; }
              }
            }
          }
          let metStok = false;
          if (!beste.ja && zw && t.soort === 'half' && !t.gewoon) {
            const zonderLijnen = { ...t, open: true };
            for (let dy = -hoogteSpeling; dy <= hoogteSpeling; dy += 1) {
              const v = score(zonderLijnen, x, y + dy);
              if (v >= DREMPEL_MET_STOK && (!metStok || v > beste.v) && heeftStok(x - t.ankerX, y + dy, t.breedte) && heeftGat(midden, y + dy) && !streepNaast(midden, y + dy)) {
                beste = { v, ja: true };
                ky = y + dy;
                metStok = true;
              }
            }
          }
          // Ook een zwarte kop die net niet past (korrelige druk) telt met een stok. Die moet hier recht zijn: de schuine staart
          // onder het bolletje van een achtste rust is geen stok.
          if (!beste.ja && zw && t.soort === 'zwart' && beste.v >= DREMPEL_MET_STOK) {
            const links = x - t.ankerX;
            // Een open kop (halve noot) heeft een gat, en het einde van een waardestreep loopt vanuit het midden ver door.
            if (heeftDunneStok(links, y, t.breedte) && heeftStok(links, y, t.breedte) && !streepNaast(midden, y) && !heeftGat(midden, y) && !balkEinde(midden, y)) { beste = { v: beste.v, ja: true }; metStok = true; }
          }
          // Een kop met een stok en een duidelijk gaatje is een halve noot, ook als de rand zo dik is dat hij zwart lijkt of dat
          // het halve sjabloon niet past.
          // Het wit tussen twee schuine waardestrepen is ook ingesloten: aan het einde van een streep (balkEinde) telt het niet.
          let soort = t.soort;
          if (zw && ia >= 10 && !t.gewoon && (soort === 'zwart' || (soort === 'half' && !beste.ja)) && beste.v >= DREMPEL_DIKKE_RAND
            && heeftStok(x - t.ankerX, ky, t.breedte) && gatOpp(midden, ky) >= GAT_DIKKE_RAND && !balkEinde(midden, ky)) {
            if (!beste.ja) metStok = true;
            beste = { v: beste.v, ja: true };
            soort = 'half';
          }
          if (beste.ja && !(soort === 'zwart' && inWaardestreep(midden, ky)) && (stap > -2 && stap < 10 || heeftHulplijnen(balk, x - t.ankerX + t.breedte / 2, stap, t.breedte, soort !== 'zwart'))) treffers.push({ x: x - t.ankerX + t.breedte / 2, y: ky, stap, soort, score: beste.v, breedte: t.breedte, hoogte: t.hoogte, tweedeKans: metStok || !!t.gewoon, zwakZwart: metStok && soort === 'zwart' });
        }
      }
    }
    // De beste per plek: overlappende treffers (meer dan een derde van de kleinste) vallen weg. Het tweede halve sjabloon (alleen
    // de buitenrand) is een tweede kans: het vult alleen plekken waar geen gewoon sjabloon past (de buitenrand van een hele
    // kop past er ook op).
    // Een zwarte kop uit de tweede kans komt het laatst: op die plek kan ook een halve kop met alleen een buitenrand staan.
    treffers.sort((a, b) => (a.tweedeKans - b.tweedeKans) || (!!a.zwakZwart - !!b.zwakZwart) || (b.score - a.score));
    const gekozen = [];
    for (const kandidaat of treffers) {
      const overlapt = gekozen.some((ander) => {
        // Twee koppen die elkaar voor het grootste deel dekken en minder dan een stap schelen, zijn dezelfde kop nog eens (een
        // halve plek ernaast). Bij een secunde in een akkoord staan de koppen naast elkaar, aan weerszijden van de stok.
        if (Math.abs(kandidaat.x - ander.x) < kandidaat.breedte * 0.75 && Math.abs(kandidaat.y - ander.y) < ia * 0.85) return true;
        const ox = Math.min(kandidaat.x + kandidaat.breedte / 2, ander.x + ander.breedte / 2) - Math.max(kandidaat.x - kandidaat.breedte / 2, ander.x - ander.breedte / 2);
        const oy = Math.min(kandidaat.y + kandidaat.hoogte / 2, ander.y + ander.hoogte / 2) - Math.max(kandidaat.y - kandidaat.hoogte / 2, ander.y - ander.hoogte / 2);
        return ox > 0 && oy > 0 && ox * oy > Math.min(kandidaat.breedte * kandidaat.hoogte, ander.breedte * ander.hoogte) / 3;
      });
      if (!overlapt) gekozen.push(kandidaat);
    }
    // Een blokje van een oude meermaatsrust: vanuit het midden van de kop de zwarte strook naar links, rechts, boven en onder.
    const isBlokje = (kop) => {
      const x = Math.round(kop.x);
      const y = Math.round(kop.y);
      if (!zwart(x, y)) return false;
      let l = x; while (zwart(l - 1, y) && x - l < ia) l -= 1;
      let r = x; while (zwart(r + 1, y) && r - x < ia) r += 1;
      let o = y; while (zwart(x, o - 1) && y - o < ia * 2) o -= 1;
      let n = y; while (zwart(x, n + 1) && n - y < ia * 2) n += 1;
      // (Dezelfde breedte als een blokje in rusten.mjs.)
      if (r - l + 1 > ia * 0.9 || r - l + 1 < ia * 0.3) return false;
      const bovenStap = (o - yOp(0, x)) / (ia / 2);
      const onderStap = (n - yOp(0, x)) / (ia / 2);
      if (Math.abs(bovenStap - 2) > 0.6 || (Math.abs(onderStap - 4) > 0.6 && Math.abs(onderStap - 6) > 0.6)) return false;
      let vol = 0;
      for (let yy = o; yy <= n; yy += 1) for (let xx = l; xx <= r; xx += 1) if (zwart(xx, yy)) vol += 1;
      return vol >= (r - l + 1) * (n - o + 1) * 0.88;
    };
    // Het haakje van een vlag lijkt op een halve kop: de linkerrand is dan de stok van een zwarte kop verderop. Bij een stok
    // omlaag hangt de vlag onder die kop (stok links), bij een stok omhoog erboven (stok rechts).
    const isVlaghaak = (kop) => !!zw && kop.soort === 'half' && gekozen.some((ander) => ander.soort === 'zwart'
      && [[ander.x - ander.breedte / 2, 1], [ander.x + ander.breedte / 2 - 1, -1]].some(([stokX, richting]) => {
        const afstand = (kop.y - ander.y) * richting;
        return Math.abs(kop.x - kop.breedte / 2 - stokX) <= ia * 0.35 && afstand >= ia * 1.3 && afstand <= ia * 4.5
          && doorlopend(Math.round(stokX), ander.y + richting * Math.round(ia * 0.6), kop.y - richting * Math.round(ia * 0.5));
      }));
    // Het bolletje van een achtste (of zestiende) rust lijkt ook op een halve kop: eronder loopt een dunne staart schuin naar
    // links omlaag. Onder een halve kop staat hoogstens een rechte stok.
    const heeftRustStaart = (kop) => {
      const links = Math.round(kop.x - kop.breedte / 2);
      const van = Math.round(kop.y + ia * 0.7);
      const tot = Math.round(kop.y + ia * 1.5);
      let x = links + kop.breedte - 1 + Math.round(ia * 0.3);
      while (x > links && !zwart(x, van)) x -= 1;
      if (x <= links) return false;
      const begin = x;
      for (let y = van + 1; y <= tot; y += 1) {
        // De volgende rij: recht eronder of iets naar links.
        const volgende = [0, -1, -2, 1].find((d) => zwart(x + d, y));
        if (volgende === undefined) return false;
        x += volgende;
        let l = x; while (zwart(l - 1, y) && x - l < ia) l -= 1;
        let r = x; while (zwart(r + 1, y) && r - x < ia) r += 1;
        if (r - l + 1 > ia * 0.5) return false;
        x = Math.round((l + r) / 2);
      }
      return begin - x >= ia * 0.25;
    };
    const isRustbol = (kop) => !!zw && kop.soort === 'half' && !heeftRechteStok(Math.round(kop.x - kop.breedte / 2), kop.y, kop.breedte) && heeftRustStaart(kop);
    // De zwarte strook in kolom x die (ongeveer) op hoogte y ligt, als [boven, onder].
    const kolom = (x, y) => {
      const d = [0, -1, 1, -2, 2].find((v) => zwart(x, y + v));
      if (d === undefined) return null;
      let o = y + d; while (zwart(x, o - 1) && y - o < ia * 2) o -= 1;
      let n = y + d; while (zwart(x, n + 1) && n - y < ia * 2) n += 1;
      return [o, n];
    };
    // Een stuk van een (schuine) waardestreep: vanuit het midden loopt een even dikke strook veel verder door dan een kop breed
    // is. Of een kort streepje van een zestiende: laag, met een recht afgesneden eind in plaats van een ronding.
    const isBalkStuk = (kop) => {
      const mx = Math.round(kop.x);
      const midden = kolom(mx, kop.y);
      if (!midden) return false;
      const dik = midden[1] - midden[0] + 1;
      if (dik < ia * 0.5 || dik > ia * 1.4) return false;
      const kant = (richting) => {
        const hoogtes = [];
        let y = Math.round((midden[0] + midden[1]) / 2);
        for (let d = 1; d <= ia * 2.5; d += 1) {
          const s = kolom(mx + richting * d, y);
          const h = s ? s[1] - s[0] + 1 : 0;
          if (h < dik * 0.3 || h > dik * 1.35) return { hoogtes, open: h < dik * 0.3 };
          hoogtes.push(h);
          y = Math.round((s[0] + s[1]) / 2);
        }
        return { hoogtes, open: false };
      };
      const kanten = [kant(-1), kant(1)];
      const gelijk = (k) => { const i = k.hoogtes.findIndex((h) => h < dik * 0.7); return i < 0 ? k.hoogtes.length : i; };
      if (gelijk(kanten[0]) + gelijk(kanten[1]) + 1 >= ia * 2) return true;
      const hoog = Math.max(dik, ...kanten[0].hoogtes, ...kanten[1].hoogtes);
      if (hoog > ia * 0.9) return false;
      const rand = Math.max(1, Math.round(ia * 0.15));
      return kanten.some((k) => k.open && k.hoogtes.length > rand + ia * 0.3 && k.hoogtes[k.hoogtes.length - 1 - rand] >= hoog * 0.85);
    };
    return gekozen.filter((kop) => (kop.soort !== 'zwart' || (!isBlokje(kop) && !isBalkStuk(kop))) && !isVlaghaak(kop) && !isRustbol(kop))
      .sort((a, b) => a.x - b.x).map(({ x, y, stap, soort, score: s }) => ({ x: Math.round(x), y, stap, soort, score: Math.round(s * 1000) / 1000 }));
  });
}
