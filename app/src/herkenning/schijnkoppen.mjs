// Herkenning, nootkoppen die geen noot zijn. Op scans (vooral van met de hand geschreven of zwaar gedrukte bladen) past het
// sjabloon van een kop ook op andere zwarte vlekken. Vier daarvan zijn aan hun omgeving te herkennen:
// 1. een dikke maatstreep (herhaling of slot): over de hele breedte van de "kop" loopt het zwart door van de bovenste tot de
//    onderste lijn;
// 2. een kruis of herstellingsteken: de losse vorm waar de "kop" in ligt is zo groot als een voorteken, heeft twee stokken
//    naast elkaar (een noot heeft er een) en lijkt op het sjabloon van een kruis of herstel;
//    Zit het teken vast aan iets anders, dan verraden de twee dunne stokken het: die lopen boven en onder de "kop" allebei door;
// 3. een letter van een sterkteteken (mf, p) onder of boven de balk: een zwarte of halve "kop" buiten de balk zonder stok;
// 4. een maatsoort (C, C met streep, of twee cijfers boven elkaar) aan het begin van de regel of vlak na een maatstreep.
// De voortekens worden daarna gezocht (voortekens.mjs) en slaan een vorm met een kop erin over: zonder deze stap is een kruis
// met een valse kop dus ook als kruis verloren.
import { vindVormen } from './vormen.mjs';
import { sjabloon, vergelijkVorm } from './sjablonen.mjs';
import { kruisOfHerstel } from './voortekens.mjs';

// Vanaf deze score lijkt een vorm met twee stokken genoeg op een kruis of herstel.
const TEKEN_DREMPEL = 0.6;
// Vanaf deze score lijkt een vorm op de plek van een maatsoort genoeg op een C, of op een cijfer.
const C_DREMPEL = 0.8;
const CIJFER_DREMPEL = 0.84;
// Een vrije stok vanaf zoveel lijnafstanden hoort bij een noot, niet bij een cijfer of een C. Lijkt de vorm heel
// goed (vanaf ZEKER), dan mag de stok langer zijn: de stam van een 4 is soms dun gedrukt.
const VRIJE_STOK = 1;
const VRIJE_STOK_ZEKER = 1.7;
const ZEKER = 0.87;

// Loopt het zwart in kolom x door van de bovenste tot de onderste lijn van de balk? Een gaatje van een paar pixels mag.
function volleKolom(inkt, x, boven, onder, gat) {
  let leeg = 0;
  for (let y = boven; y <= onder; y += 1) {
    if (inkt(x, y)) leeg = 0;
    else if (++leeg > gat) return false;
  }
  return true;
}

// `koppen` is de uitkomst van zoekNootkoppen (per balk een lijst); geeft dezelfde lijst zonder de valse koppen.
export function zonderSchijnkoppen(koppen, kaal, zw, raster, schaal, { strepen, balkkoppen } = {}) {
  const ia = schaal.lijnafstand;
  const { breedte, hoogte } = zw;
  const inkt = (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && zw.pixels[y * breedte + x] === 1;
  const { labels, vormen } = vindVormen(kaal, { minPixels: Math.max(2, Math.round(ia * ia * 0.1)) });
  const perId = new Map(vormen.map((v) => [v.id, v]));
  const tekens = ['kruis', 'herstel'].map((naam) => sjabloon(naam, ia));
  const gat = Math.max(1, Math.round(schaal.lijndikte / 2));

  const inDikkeStreep = (balk, kop) => {
    const lijn = (k, x) => balk.lijnen[k].a + balk.lijnen[k].b * x;
    const speling = Math.round(ia * 0.2);
    let vol = 0;
    // De streep is dikker dan een stok: een halve lijnafstand breed rond het midden van de kop.
    const half = Math.round(ia * 0.7);
    for (let x = Math.round(kop.x) - half; x <= Math.round(kop.x) + half; x += 1) {
      if (volleKolom(inkt, x, Math.round(lijn(0, x)) + speling, Math.round(lijn(4, x)) - speling, gat)) vol += 1;
    }
    return vol >= ia * 0.35;
  };

  // De losse vorm waar het midden van de kop in ligt (bij een open kop de dichtstbijzijnde pixel).
  const vormVan = (kop) => {
    const [x, y] = [Math.round(kop.x), Math.round(kop.y)];
    for (let d = 0; d <= ia * 0.5; d += 1) {
      for (const [px, py] of [[x, y - d], [x, y + d], [x - d, y], [x + d, y]]) {
        if (px < 0 || px >= breedte || py < 0 || py >= hoogte) continue;
        const v = perId.get(labels[py * breedte + px]);
        if (v) return v;
      }
    }
    return null;
  };
  const oordeel = new Map();
  const isTeken = (v) => {
    if (!oordeel.has(v.id)) {
      const w = (v.rechts - v.links + 1) / ia;
      const h = (v.onder - v.boven + 1) / ia;
      const isZwart = (x, y) => labels[y * breedte + x] === v.id;
      oordeel.set(v.id, w >= 0.5 && w <= 1.6 && h >= 2.2 && h <= 3.6 && kruisOfHerstel(isZwart, v) !== null
        && Math.max(...tekens.map((t) => vergelijkVorm(isZwart, v, t))) >= TEKEN_DREMPEL);
    }
    return oordeel.get(v.id);
  };

  // Lopen er twee dunne stokken naast elkaar door, boven en onder de kop? Een noot heeft er een, en maar naar een kant.
  // De rijen van de notenlijnen tellen niet mee: daar is alles een brede streep.
  const tweeStokken = (kop) => {
    const [x0, x1] = [Math.round(kop.x - ia * 0.8), Math.round(kop.x + ia * 0.8)];
    const rijMetTwee = (y) => {
      const midden = [];
      let start = null;
      for (let x = x0; x <= x1 + 1; x += 1) {
        if (x <= x1 && inkt(x, y)) start ??= x;
        else if (start !== null) {
          if (x - start > ia * 0.4) return null;
          midden.push((x + start - 1) / 2);
          start = null;
        }
      }
      const goed = midden.length === 2 && midden[1] - midden[0] >= ia * 0.3 && midden[1] - midden[0] <= ia * 0.95
        && midden[0] < kop.x + ia * 0.1 && midden[1] > kop.x - ia * 0.1;
      return goed ? midden : null;
    };
    const kant = (richting) => {
      const rijen = [];
      for (let d = Math.round(ia * 0.4); d <= ia * 1.4; d += 1) {
        const rij = rijMetTwee(Math.round(kop.y) + richting * d);
        if (rij) rijen.push(rij);
      }
      return rijen.length >= Math.max(2, ia * 0.25) ? [0, 1].map((k) => rijen.reduce((som, rij) => som + rij[k], 0) / rijen.length) : null;
    };
    const [boven, onder] = [kant(-1), kant(1)];
    return Boolean(boven && onder) && [0, 1].every((k) => Math.abs(boven[k] - onder[k]) <= ia * 0.25);
  };

  // Langste stok aan de kop, omhoog of omlaag; hij mag een beetje scheef lopen en een klein gat hebben.
  const stoklengte = (kop) => {
    let beste = 0;
    for (const richting of [-1, 1]) {
      for (let x0 = Math.round(kop.x - ia * 0.9); x0 <= kop.x + ia * 0.9; x0 += 1) {
        let x = x0;
        let leeg = 0;
        let d = 0;
        for (; leeg <= ia * 0.25; d += 1) {
          const y = Math.round(kop.y) + richting * d;
          const stap = [0, -1, 1].find((s) => inkt(x + s, y));
          if (stap === undefined) leeg += 1;
          else { x += stap; leeg = 0; }
        }
        beste = Math.max(beste, d - leeg);
      }
    }
    return beste;
  };
  const isLetter = (balk, kop) => {
    if (kop.soort === 'heel') return false;
    const y = (k) => balk.lijnen[k].a + balk.lijnen[k].b * kop.x;
    const [boven, onder] = [y(0) - kop.y, kop.y - y(4)];
    if (Math.max(boven, onder) < ia * 0.8 || stoklengte(kop) >= ia * 1.9) return false;
    // Een noot met een te lichte stok heeft nog wel zijn hulplijn: een dunne streep die links en rechts uitsteekt.
    const lijn = boven > onder ? y(0) - Math.floor(boven / ia + 0.25) * ia : y(4) + Math.floor(onder / ia + 0.25) * ia;
    const steektUit = (kant) => {
      const x = Math.round(kop.x + kant * ia * 0.8);
      for (let d = -Math.round(ia * 0.4); d <= ia * 0.4; d += 1) {
        const y0 = Math.round(lijn) + d;
        if (!inkt(x, y0) || inkt(x, y0 - 1)) continue;
        let dik = 1;
        while (inkt(x, y0 + dik)) dik += 1;
        if (dik <= ia * 0.4) return true;
      }
      return false;
    };
    return !(steektUit(-1) || steektUit(1));
  };

  // Staat de kop in een maatsoort? Alle vormen in zijn kolommen samen, binnen de balk, moeten dan een C of twee cijfers zijn.
  const cTekens = ['maat-c', 'maat-alla-breve'].map((naam) => sjabloon(naam, ia));
  const cijfers = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => sjabloon(`cijfer-${n}`, ia));
  const besteScore = (isZwart, kader, lijst) => Math.max(...lijst.map((t) => vergelijkVorm(isZwart, kader, t)));
  const kaderIn = (ids, x0, y0, x1, y1) => {
    const k = { links: Infinity, rechts: -Infinity, boven: Infinity, onder: -Infinity };
    for (let y = Math.max(0, y0); y <= Math.min(hoogte - 1, y1); y += 1) {
      for (let x = Math.max(0, x0); x <= Math.min(breedte - 1, x1); x += 1) {
        if (!ids.has(labels[y * breedte + x])) continue;
        k.links = Math.min(k.links, x);
        k.rechts = Math.max(k.rechts, x);
        k.boven = Math.min(k.boven, y);
        k.onder = Math.max(k.onder, y);
      }
    }
    return k.links <= k.rechts ? k : null;
  };
  // Het langste stuk (in pixels) waarin een smalle rechte stok vrij staat. Een noot heeft er bijna altijd een van twee
  // lijnafstanden; de poot van een 4 is veel korter en de rug van een C is dik en rond.
  const vrijeStok = (isZwart, k) => {
    let langste = 0;
    for (let x = k.links; x <= k.rechts; x += 1) {
      let lengte = 0;
      for (let y = k.boven; y <= k.onder; y += 1) {
        let vrij = false;
        for (const mx of [x, x - 1, x + 1]) {
          if (!isZwart(mx, y)) continue;
          let [l, r] = [mx, mx];
          while (isZwart(l - 1, y)) l -= 1;
          while (isZwart(r + 1, y)) r += 1;
          vrij = r - l + 1 <= ia * 0.35;
          break;
        }
        lengte = vrij ? lengte + 1 : 0;
        langste = Math.max(langste, lengte);
      }
    }
    return langste;
  };
  const isMaatsoort = (b, kop) => {
    const einde = balkkoppen?.[b]?.einde;
    const vanaf = [...(einde ? [einde] : []), ...(strepen?.[b] ?? []).map((s) => s.rechts)];
    if (!vanaf.some((x) => kop.x > x - ia * 0.5 && kop.x - x < ia * 3.5)) return false;
    const lijn = (k) => raster.balken[b].lijnen[k].a + raster.balken[b].lijnen[k].b * kop.x;
    const [boven, midden, onder] = [lijn(0), lijn(2), lijn(4)];
    const groep = vormen.filter((v) => Math.abs((v.links + v.rechts) / 2 - kop.x) <= ia * 1.1
      && v.onder > boven - ia * 0.5 && v.boven < onder + ia * 0.5
      && !(v.rechts - v.links < ia * 0.6 && v.onder - v.boven > ia * 3.5));
    if (!groep.length) return false;
    const k = { links: Math.min(...groep.map((v) => v.links)), rechts: Math.max(...groep.map((v) => v.rechts)),
      boven: Math.min(...groep.map((v) => v.boven)), onder: Math.max(...groep.map((v) => v.onder)) };
    const [w, h] = [(k.rechts - k.links + 1) / ia, (k.onder - k.boven + 1) / ia];
    const ids = new Set(groep.map((v) => v.id));
    const isZwart = (x, y) => ids.has(labels[y * breedte + x]);
    const c = h >= 1.7 && h <= 3.4 && w >= 1.2 && w <= 2.3 && Math.abs((k.boven + k.onder) / 2 - midden) <= ia * 0.4
      ? besteScore(isZwart, k, cTekens) : 0;
    // Twee hele noten boven elkaar lijken op een C, maar zijn rechts onder het midden zwart; een C is daar open.
    const rechtsDicht = () => {
      const y0 = (k.boven + k.onder) / 2;
      let [zwart, alles] = [0, 0];
      for (let y = Math.round(y0 + ia * 0.3); y <= Math.round(y0 + ia * 0.6); y++) {
        for (let x = Math.round(k.rechts - (k.rechts - k.links) * 0.3); x <= k.rechts; x++) { alles++; if (isZwart(x, y)) zwart++; }
      }
      return zwart / alles;
    };
    // Een C en twee cijfers boven elkaar vullen de hoogte; tussen een hele noot en zijn tremolostrepen is het wit.
    const heeftGat = () => {
      let leeg = 0;
      for (let y = k.boven; y <= k.onder; y++) {
        let zwart = false;
        for (let x = k.links; x <= k.rechts && !zwart; x++) zwart = isZwart(x, y);
        leeg = zwart ? 0 : leeg + 1;
        if (leeg > ia * 0.5) return true;
      }
      return false;
    };
    let n = 0;
    if (h >= 4 && h <= 4.8 && w >= 0.9 && w <= 2 && Math.abs((k.boven + k.onder) / 2 - midden) <= ia * 0.5) {
      const m = Math.round(midden);
      const delen = [kaderIn(ids, k.links, k.boven, k.rechts, m), kaderIn(ids, k.links, m, k.rechts, k.onder)];
      if (delen.every((d) => d && d.onder - d.boven + 1 >= ia * 1.5)) n = Math.min(...delen.map((d) => besteScore(isZwart, d, cijfers)));
    }
    if (n < CIJFER_DREMPEL && (c < C_DREMPEL || rechtsDicht() > 0.5)) return false;
    if (heeftGat()) return false;
    return vrijeStok(isZwart, k) < ia * (Math.max(c, n) >= ZEKER ? VRIJE_STOK_ZEKER : VRIJE_STOK);
  };

  return koppen.map((rij, b) => rij.filter((kop) => {
    if (inDikkeStreep(raster.balken[b], kop) || tweeStokken(kop) || isLetter(raster.balken[b], kop) || isMaatsoort(b, kop)) return false;
    const v = vormVan(kop);
    // Een kruis of herstellingsteken steekt boven en onder de "kop" uit; een noot met een korte stok maar naar een kant.
    const steekt = v && Math.min(kop.y - v.boven, v.onder - kop.y) >= ia * 0.6;
    return !(steekt && isTeken(v));
  }));
}
