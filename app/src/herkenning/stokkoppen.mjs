// Herkenning, nootkoppen via hun stok (naar het idee van de "stem seeds" van Audiveris, eigen code). In handschrift en in
// lettertypes die daarop lijken zijn de koppen kleiner en ronder dan het sjabloon, en dan mist zoekNootkoppen ze. De stok
// is dan nog wel te zien, al is hij soms dun en onderbroken. Deze stap zoekt met een kleiner sjabloon naar zwarte vlekken met
// de maat van een kop, en neemt er alleen een aan als er een stok aan vastzit. Zonder stok komt er nooit een kop bij.
import { sjabloon } from './sjablonen.mjs';
import { maakKopScore } from './koppen.mjs';

const MATEN = [0.75, 0.85, 0.95];
const DREMPEL = 0.86;
const AANDEEL = 0.12; // zoveel koppen moeten er op het blad bij komen, vergeleken met wat er al is
const MINSTENS = 8;
const STREEPLENGTE = 1.2; // zoveel lijnafstanden vanaf het midden: verder komt een kop niet
const STOKLENGTE = 2.2; // zoveel lijnafstanden loopt een stok minstens door voorbij de kop
const STOKDEKKING = 0.7; // zoveel van die lengte is zwart

// `koppen` is de uitkomst van zoekNootkoppen; geeft dezelfde lijsten, aangevuld en op x gesorteerd. `strepen` per balk zijn de
// maatstrepen, `balkkoppen` de sleutels, voortekening en maatsoort (ook midden in de regel).
export function koppenAanStokken(koppen, kaal, zw, raster, schaal, { strepen = [], balkkoppen = [] } = {}) {
  const ia = schaal.lijnafstand;
  const { breedte, hoogte, pixels } = kaal;
  const zwart = (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && pixels[y * breedte + x] === 1;
  const score = maakKopScore(kaal, ia, zw);
  const vormen = MATEN.map((m) => sjabloon('kop-zwart', ia * m));
  const lijn = (balk, k, x) => balk.lijnen[k].a + balk.lijnen[k].b * x;
  const reik = (x, y, dx, dy, max) => {
    let n = 0;
    while (n <= max && zwart(x + dx * (n + 1), y + dy * (n + 1))) n += 1;
    return n;
  };

  // Loopt er vanaf de zijkant van de kop een dunne stok naar boven (kant -1) of beneden (1)? Hij mag een pixel per lijnafstand
  // scheef staan en gaatjes hebben. Geeft het deel dat zwart is, of 0 als het geen dunne lijn is.
  const stokVan = (kop, kant) => {
    let beste = 0;
    const begin = Math.round(kop.y + kant * ia * 0.55);
    const lengte = Math.round(ia * STOKLENGTE);
    // omhoog zit een stok rechts aan de kop, omlaag links; in handschrift ook wel in het midden
    const [van, tot] = kant < 0 ? [0.1, 0.75] : [-0.75, 0.15];
    for (let x0 = Math.round(kop.x + ia * van); x0 <= kop.x + ia * tot; x0 += 1) {
      let x = x0;
      let raak = 0;
      let dun = 0;
      for (let n = 0; n < lengte; n += 1) {
        const y = begin + kant * n;
        const hier = [x, x - 1, x + 1].find((p) => zwart(p, y));
        if (hier === undefined) continue;
        raak += 1;
        if (n % 3 === 0) x = hier;
        if (reik(hier, y, -1, 0, ia) + reik(hier, y, 1, 0, ia) + 1 <= ia * 0.4) dun += 1;
      }
      if (dun >= raak * 0.6) beste = Math.max(beste, raak / lengte);
    }
    return beste;
  };

  // Het eind van een waardestreep lijkt met de stok erbij op een kop. We volgen de vlek kolom voor kolom naar links en rechts: een
  // streep loopt door waar een kop ophoudt.
  const loopt = (kop, kant) => {
    let y = kop.y;
    let n = 0;
    for (; n < ia * STREEPLENGTE; n += 1) {
      const x = kop.x + kant * (n + 1);
      const hier = [0, -1, 1, -2, 2].map((d) => y + d).find((p) => zwart(x, p));
      if (hier === undefined) break;
      const op = reik(x, hier, 0, -1, ia);
      const neer = reik(x, hier, 0, 1, ia);
      if (op + neer + 1 < ia * 0.25) break;
      if (op + neer + 1 <= ia * 0.8) y = Math.round(hier + (neer - op) / 2); // bij een stok of vlek houden we de hoogte vast
    }
    return n >= ia * STREEPLENGTE;
  };

  const erbij = koppen.map((lijst, i) => {
    const balk = raster.balken[i];
    const uit = [...lijst];
    const nieuw = [];
    const gebieden = [[-Infinity, balkkoppen[i]?.einde ?? balk.links + ia * 3], ...(balkkoppen[i]?.wissels ?? []).map((w) => [w.x, w.rechts]),
      ...(strepen[i] ?? []).map((s) => [s.links - ia * 0.5, s.rechts + ia * 0.5])];
    const kandidaten = [];
    for (let x = Math.max(0, Math.round(balk.links)); x <= Math.min(breedte - 1, balk.rechts); x += 1) {
      if (gebieden.some(([a, b]) => x >= a && x <= b)) continue;
      const boven = Math.round(lijn(balk, 0, x) - ia * 0.75);
      const onder = Math.round(lijn(balk, 4, x) + ia * 0.75);
      for (let y = boven; y <= onder; y += 1) {
        if (!zwart(x, y)) continue;
        const breed = reik(x, y, -1, 0, ia * 2) + reik(x, y, 1, 0, ia * 2) + 1;
        if (breed < ia * 0.6 || breed > ia * 1.5) continue;
        const hoog = reik(x, y, 0, -1, ia * 2) + reik(x, y, 0, 1, ia * 2) + 1;
        if (hoog < ia * 0.55 || hoog > ia * 1.3) continue;
        const waarde = Math.max(...vormen.map((t) => score(t, x, y)));
        if (waarde >= DREMPEL) kandidaten.push({ x, y, score: waarde });
      }
    }
    kandidaten.sort((a, b) => b.score - a.score);
    for (const k of kandidaten) {
      if (uit.some((u) => Math.abs(u.x - k.x) <= ia * 1.1 && Math.abs(u.y - k.y) < ia * 0.8)) continue;
      if (loopt(k, -1) || loopt(k, 1)) continue;
      if (Math.max(stokVan(k, -1), stokVan(k, 1)) < STOKDEKKING) continue;
      const stap = Math.round((k.y - lijn(balk, 0, k.x)) / (ia / 2));
      const kop = { x: k.x, y: Math.round(lijn(balk, 0, k.x) + (stap * ia) / 2), stap, soort: 'zwart', score: Math.round(k.score * 1000) / 1000 };
      uit.push(kop);
      nieuw.push(kop);
    }
    return nieuw;
  });

  // Alleen een blad met zulke kleine koppen heeft er veel. Een los geval op een ander blad is vrijwel altijd een kwartrust.
  const aantal = erbij.flat().length;
  if (aantal < MINSTENS || aantal < koppen.flat().length * AANDEEL) return koppen;
  return koppen.map((lijst, i) => [...lijst, ...erbij[i]].sort((a, b) => a.x - b.x));
}
