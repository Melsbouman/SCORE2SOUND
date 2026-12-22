// Herkenning, het cijfer bij een groep noten onder één waardestreep (triolen e.d.; deel van de stap SYMBOLS bij Audiveris), in
// eigen code. Werkwijze:
// 1. Op het beeld zonder notenbalklijnen nemen we eenmaal de losse vormen (vormen.mjs) van het hele blad.
// 2. Per balk nemen we de noten met een stok en een waardestreep (uit duren.mjs), op volgorde van x, en maken groepen: een noot
//    hoort bij de groep van de vorige als de streep van de vorige tot aan zijn stok loopt en de streep van de noot vanaf de stok
//    van de vorige (met een kleine marge).
// 3. Per groep van minstens twee noten zoeken we de vormen tussen de eerste en de laatste stok (een halve lijnafstand ruimer),
//    bij stokken omhoog net boven de streep, bij stokken omlaag net eronder, met een hoogte tussen 0,8 en 1,7 lijnafstand (een
//    triolencijfer is klein: op de bladen in de testset 1,1 tot 1,5 lijnafstand; tekst erboven is meestal groter).
// 4. Een vorm met een even hoge buur vlak ernaast (op dezelfde regel) is een letter van een woord, zoals de tekst
//    "Optional cut" boven Devils Galop maat 45; die slaan we over.
// 5. Elke kandidaat vergelijken we met de sjablonen van de cijfers 2 tot en met 7; de beste telt als score minstens 0,75 is.
//    De eerste kandidaat die telt, is het cijfer van de groep.
// 6. Cursieve cijfers lijken in de sjablonen veel op elkaar (een 5 leest als 3). Scoort het aantal stokken van de groep bijna
//    even goed (hooguit 0,1 minder), dan is dat het cijfer.
// 7. Staat een 3 niet boven het midden maar boven drie stokken van een langere streep, dan geldt hij alleen voor die drie.
// Uitkomst per balk: [{ koppen, aantal, x }] met koppen de plekken (indexen in noten[b]) van de noten in de groep, aantal het
// cijfer en x het midden van het cijfer. Een balk zonder zulke groepen geeft een lege lijst.
import { vindVormen } from './vormen.mjs';
import { sjabloon, vergelijkVorm } from './sjablonen.mjs';

const CIJFERS = [2, 3, 4, 5, 6, 7];

// De noten van de drie stokken waar de 3 midden boven staat, als dat duidelijk beter past dan de hele groep; anders null.
function drieOnder(groep, stokX, x, ia) {
  const afstand = (van, tot) => Math.abs((stokX[van] + stokX[tot]) / 2 - x);
  let beste = null;
  for (let i = 0; i + 2 < stokX.length; i += 1) {
    if (beste === null || afstand(i, i + 2) < afstand(beste, beste + 2)) beste = i;
  }
  if (afstand(beste, beste + 2) > ia || afstand(beste, beste + 2) > afstand(0, stokX.length - 1) - ia * 0.8) return null;
  return groep.filter((i) => i.noot.stok.x >= stokX[beste] - 1 && i.noot.stok.x <= stokX[beste + 2] + 1);
}

export function leesTriolen(kaal, raster, schaal, noten) {
  const ia = schaal.lijnafstand;
  const m = Math.max(2, ia * 0.2);
  const { labels, vormen } = vindVormen(kaal, { minPixels: Math.max(2, Math.round(ia * ia * 0.04)) });
  return raster.balken.map((balk, b) => {
    const lijst = (noten && noten[b]) || [];
    const metBalk = [];
    lijst.forEach((noot, plek) => {
      if (noot && noot.balk && noot.stok) metBalk.push({ noot, plek });
    });
    metBalk.sort((p, q) => p.noot.x - q.noot.x);
    const groepen = [];
    for (const item of metBalk) {
      const groep = groepen[groepen.length - 1];
      const vorige = groep && groep[groep.length - 1].noot;
      if (vorige && vorige.balk.rechts >= item.noot.stok.x - m && item.noot.balk.links <= vorige.stok.x + m) groep.push(item);
      else groepen.push([item]);
    }
    const uitkomst = [];
    for (const groep of groepen) {
      if (groep.length < 2) continue;
      const stokken = groep.map((i) => i.noot.stok);
      // De koppen van een akkoord delen een stok: per stok de x, van links naar rechts.
      const stokX = stokken.map((s) => s.x).filter((x, i, alle) => i === 0 || x - alle[i - 1] > m);
      const omhoog = stokken[0].richting === 'op';
      const van = stokken[0].x - ia * 0.5;
      const tot = stokken[stokken.length - 1].x + ia * 0.5;
      const eind = omhoog ? Math.min(...stokken.map((s) => s.eind)) : Math.max(...stokken.map((s) => s.eind));
      // Bij een schuine streep loopt het eind mee: de hoogte van de streep bij x, tussen de eerste en de laatste stok.
      const [eerste, laatste] = [stokken[0], stokken[stokken.length - 1]];
      const eindBij = (x) => eerste.eind + ((laatste.eind - eerste.eind) * Math.min(1, Math.max(0, (x - eerste.x) / (laatste.x - eerste.x || 1))));
      const past = (v, e) => (omhoog
        ? v.onder <= e + ia * 0.3 && v.onder >= e - ia * 2
        : v.boven >= e - ia * 0.3 && v.boven <= e + ia * 2);
      const kandidaten = vormen.filter((v) => {
        const midden = (v.links + v.rechts) / 2;
        const hoogte = (v.onder - v.boven + 1) / ia;
        if (midden < van || midden > tot || hoogte < 0.8 || hoogte > 1.7) return false;
        return past(v, eind) || past(v, eindBij(midden));
      }).filter((v) => !vormen.some((w) => w !== v && Math.abs(w.onder - v.onder) <= ia * 0.3
        && Math.abs((w.onder - w.boven) - (v.onder - v.boven)) <= (v.onder - v.boven + 1) * 0.4
        && Math.max(w.links - v.rechts, v.links - w.rechts) <= ia * 0.4)).sort((p, q) => p.links - q.links);
      for (const vorm of kandidaten) {
        const isZwart = (x, y) => labels[y * kaal.breedte + x] === vorm.id;
        let beste = -1;
        let cijfer = null;
        const scores = {};
        for (const n of CIJFERS) {
          scores[n] = vergelijkVorm(isZwart, vorm, sjabloon('cijfer-' + n, ia));
          if (scores[n] > beste) { beste = scores[n]; cijfer = n; }
        }
        if (cijfer !== null && beste >= 0.75) {
          const x = (vorm.links + vorm.rechts) / 2;
          // Een 3 die duidelijk boven drie stokken staat, is een 3; anders weegt het aantal stokken mee.
          const deel = cijfer === 3 && stokX.length > 3 && stokX.length !== 6 ? drieOnder(groep, stokX, x, ia) : null;
          if (!deel && stokX.length >= 3 && scores[stokX.length] >= beste - 0.1) cijfer = stokX.length;
          // Bij twee stokken kan het geen kwartool of meer zijn: dat is een accent of ander teken.
          if (stokX.length < 3 && cijfer > 3) continue;
          uitkomst.push({ koppen: (deel ?? groep).map((i) => i.plek), aantal: cijfer, x });
          break;
        }
      }
    }
    return uitkomst;
  });
}
