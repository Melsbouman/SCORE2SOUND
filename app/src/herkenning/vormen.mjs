// Vormen: de stap na GRID in de herkenning.
// Naar het voorbeeld van de werkwijze van Audiveris (eerst de notenbalklijnen weghalen,
// dan de losse vormen zoeken), maar in eigen code.
//
// Een zwart-witbeeld is { breedte, hoogte, pixels } met 1 = zwart en 0 = wit.
// - verwijderLijnen haalt kale lijnstukken weg en laat staan wat een lijn kruist
//   (nootkoppen, stokken), zodat die symbolen niet beschadigd raken.
// - vindVormen zoekt de losse vormen (8 buren) met hun kader, zonder recursie.
// Alleen Uint8Array/Int32Array en gewone JavaScript: het draait ook in de browser.

// De zwarte strook in kolom x die het dichtst bij hoogte yc ligt (binnen `ruimte`), als boven * STROOK + onder, of -1. Een punt
// vlak naast de lijn is een andere strook dan de lijn zelf: we kiezen dus niet zomaar de bovenste. (Eén getal in plaats van
// een object: dit gebeurt honderdduizenden keren per bladzijde.)
const STROOK = 0x100000;
function strookBij(pixels, breedte, hoogte, x, yc, ruimte) {
  const y0 = Math.round(yc);
  for (let d = 0; d <= ruimte; d += 1) {
    let y = y0 - d;
    if (!(y >= 0 && y < hoogte && pixels[y * breedte + x] === 1)) {
      y = y0 + d;
      if (!(y >= 0 && y < hoogte && pixels[y * breedte + x] === 1)) continue;
    }
    let boven = y;
    while (boven > 0 && pixels[(boven - 1) * breedte + x] === 1) boven -= 1;
    let onder = y;
    while (onder < hoogte - 1 && pixels[(onder + 1) * breedte + x] === 1) onder += 1;
    return boven * STROOK + onder;
  }
  return -1;
}

// De plek van de eerste waarde in de gesorteerde rij (lengte k) die niet kleiner is dan `waarde`.
function plekIn(rij, k, waarde) {
  let laag = 0;
  let hoog = k;
  while (laag < hoog) {
    const midden = (laag + hoog) >> 1;
    if (rij[midden] < waarde) laag = midden + 1; else hoog = midden;
  }
  return laag;
}

// Het midden van de lijn per kolom. Een notenbalklijn op een scan golft een paar pixels rond de rechte lijn uit raster.mjs: we
// nemen de mediaan van de afwijking van de dunne stroken in de buurt (ongeveer twee lijnafstanden naar elke kant).
function volgLijn({ pixels, breedte, hoogte }, lijn, van, tot, schaal, ruimte, maxDikte) {
  const n = tot - van + 1;
  const afwijking = new Float32Array(n).fill(NaN);
  const recht = (x) => lijn.a + lijn.b * x;
  for (let x = van; x <= tot; x += 1) {
    const strook = strookBij(pixels, breedte, hoogte, x, recht(x), ruimte);
    if (strook < 0) continue;
    const onder = strook % STROOK;
    const boven = (strook - onder) / STROOK;
    if (onder - boven + 1 <= maxDikte) afwijking[x - van] = (boven + onder) / 2 - recht(x);
  }
  const straal = Math.round(schaal.lijnafstand * 2);
  const stap = Math.max(1, Math.round(schaal.lijnafstand / 4));
  const uit = new Float32Array(n);
  // De waarden in de buurt blijven gesorteerd terwijl het venster opschuift (opnieuw sorteren per stap is veel trager).
  const buurt = new Float32Array(2 * straal + 1);
  let k = 0;
  let begin = 0; // de eerste kolom in het venster
  let eind = 0; // de eerste kolom erachter
  for (let i = 0; i < n; i += stap) {
    for (; begin < i - straal; begin += 1) {
      if (begin >= eind || Number.isNaN(afwijking[begin])) continue;
      const plek = plekIn(buurt, k, afwijking[begin]);
      buurt.copyWithin(plek, plek + 1, k);
      k -= 1;
    }
    for (eind = Math.max(eind, begin); eind <= Math.min(n - 1, i + straal); eind += 1) {
      if (Number.isNaN(afwijking[eind])) continue;
      const plek = plekIn(buurt, k, afwijking[eind]);
      buurt.copyWithin(plek + 1, plek, k);
      buurt[plek] = afwijking[eind];
      k += 1;
    }
    const d = k >= straal / 2 ? buurt[k >> 1] : 0;
    for (let j = i; j < Math.min(n, i + stap); j += 1) uit[j] = recht(van + j) + d;
  }
  return uit;
}

export function verwijderLijnen(zw, raster, schaal) {
  const { breedte, hoogte } = zw;
  const pixels = Uint8Array.from(zw.pixels);
  const maxDikte = Math.max(schaal.lijndikteMax + 1, Math.round(schaal.lijndikte * 1.8));
  const ruimte = Math.max(1, Math.ceil(schaal.lijndikte));
  for (const balk of raster.balken) {
    for (const lijn of balk.lijnen) {
      // Een lijn waarvan het begin of eind verkeerd gevolgd is (een sleutel of tekst kruist hem), loopt toch tot het begin en
      // eind van de balk: anders blijft er een stuk lijn staan dat de sleutel aan de noten vastmaakt.
      const van = Math.max(0, Math.min(lijn.links, balk.links ?? lijn.links) - 2);
      const tot = Math.min(breedte - 1, Math.max(lijn.rechts, balk.rechts ?? lijn.rechts) + 2);
      const midden = volgLijn(zw, lijn, van, tot, schaal, ruimte, maxDikte);
      for (let x = van; x <= tot; x += 1) {
        const strook = strookBij(zw.pixels, breedte, hoogte, x, midden[x - van], ruimte);
        if (strook < 0) continue;
        const onder = strook % STROOK;
        const boven = (strook - onder) / STROOK;
        if (onder - boven + 1 > maxDikte) continue;
        for (let y = boven; y <= onder; y += 1) pixels[y * breedte + x] = 0;
      }
    }
  }
  return { breedte, hoogte, pixels };
}

export function vindVormen(zw, { minPixels = 1 } = {}) {
  const { breedte, hoogte, pixels } = zw;
  const n = breedte * hoogte;
  const labels = new Int32Array(n);
  const ouder = new Int32Array(Math.ceil(breedte / 2) * Math.ceil(hoogte / 2) + 2);
  let aantal = 0;
  const vind = (a) => {
    let wortel = a;
    while (ouder[wortel] !== wortel) wortel = ouder[wortel];
    while (ouder[a] !== wortel) { const volgende = ouder[a]; ouder[a] = wortel; a = volgende; }
    return wortel;
  };
  const verenig = (a, b) => {
    const ra = vind(a);
    const rb = vind(b);
    if (ra === rb) return;
    if (ra < rb) ouder[rb] = ra; else ouder[ra] = rb;
  };
  for (let y = 0; y < hoogte; y += 1) {
    for (let x = 0; x < breedte; x += 1) {
      const i = y * breedte + x;
      if (pixels[i] !== 1) continue;
      let label = 0;
      const buren = [];
      if (x > 0 && labels[i - 1]) buren.push(labels[i - 1]);
      if (y > 0) {
        const o = i - breedte;
        if (x > 0 && labels[o - 1]) buren.push(labels[o - 1]);
        if (labels[o]) buren.push(labels[o]);
        if (x < breedte - 1 && labels[o + 1]) buren.push(labels[o + 1]);
      }
      if (buren.length === 0) {
        aantal += 1;
        ouder[aantal] = aantal;
        label = aantal;
      } else {
        label = buren[0];
        for (let k = 1; k < buren.length; k += 1) verenig(label, buren[k]);
      }
      labels[i] = label;
    }
  }
  const gegevens = new Map();
  for (let y = 0; y < hoogte; y += 1) {
    for (let x = 0; x < breedte; x += 1) {
      const i = y * breedte + x;
      if (!labels[i]) continue;
      const wortel = vind(labels[i]);
      labels[i] = wortel;
      let vorm = gegevens.get(wortel);
      if (!vorm) {
        vorm = { id: 0, links: x, rechts: x, boven: y, onder: y, pixels: 0 };
        gegevens.set(wortel, vorm);
      }
      if (x < vorm.links) vorm.links = x;
      if (x > vorm.rechts) vorm.rechts = x;
      if (y < vorm.boven) vorm.boven = y;
      if (y > vorm.onder) vorm.onder = y;
      vorm.pixels += 1;
    }
  }
  const vormen = [...gegevens.entries()]
    .filter(([, vorm]) => vorm.pixels >= minPixels)
    .sort((p, q) => (p[1].links - q[1].links) || (p[1].boven - q[1].boven));
  const nieuw = new Map();
  vormen.forEach(([wortel, vorm], k) => { vorm.id = k + 1; nieuw.set(wortel, vorm.id); });
  for (let i = 0; i < n; i += 1) {
    if (labels[i]) labels[i] = nieuw.get(labels[i]) || 0;
  }
  return { labels, vormen: vormen.map(([, vorm]) => vorm) };
}
