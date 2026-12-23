// Herkenning, rusten (deel van de stap SYMBOLS bij Audiveris), in eigen code. Werkwijze:
// 1. Op het beeld zonder notenbalklijnen nemen we de losse vormen (vormen.mjs) in en rond de balk die niet bij een nootkop,
//    stok of maatstreep horen en niet in de sleutelzone staan.
// 2. Een meermaatsrust is een dikke balk (minstens tweeënhalve lijnafstand lang) precies op de middelste lijn. Die zoeken we
//    rechtstreeks per kolom (hij zit vaak vast aan de sleutel of een maatstreep, dan is het geen losse vorm). Een waardestreep
//    van achtsten op de middelste lijn heeft onderweg stokken; een meermaatsrust alleen een streepje aan beide uiteinden.
// 3. Een hele rust hangt als gevuld blokje onder de tweede lijn; een halve rust staat op de middelste lijn.
// 4. Kwart-, achtste-, zestiende- en tweeëndertigste rusten vergelijken we met de sjablonen uit Bravura, op dezelfde maat
//    geschaald als de vorm (lettertypen verschillen in de details, niet in de grote lijn). Voortekens vergelijken we mee als er
//    vlak rechts een nootkop staat: lijkt de vorm dan meer op een kruis dan op een rust, dan is het een voorteken. Zijn de
//    voortekens al gezocht (voortekens.mjs, optie `voortekens`), dan slaan we die vormen over; ook de balkkop (kop.mjs, optie
//    `balkkoppen`) bevat geen rusten.
// 5. Een vlag van een losse achtste of zestiende kan los van zijn stok raken (waar een notenbalklijn hem raakte) en lijkt dan
//    op een rust. Met de noten en hun stokken (optie `noten`, uit duren.mjs) slaan we een vorm vlak rechts naast het eind van
//    een stok over als hij op een vlag lijkt.
// 6. Een rust valt op een scan soms in stukken (het bolletje van een achtste rust los van de staart): stukken die elkaar
//    (bijna) raken, vergelijken we eerst samen.
// 7. Een los vlekje in een tussenruimte vlak rechts van een rust is een punt (`punt: true`, anderhalf keer zo lang).
// 8. Een meermaatsrust in de oude schrijfwijze: blokjes van de tweede lijn tot de middelste (twee maten) of tot de vierde lijn
//    (vier maten), eventueel met een hele rust erachter, naast elkaar in één maat. Samen zijn ze één meermaatsrust met het
//    opgetelde aantal maten (`aantal`; het getal erboven leest cijfers.mjs).
// Uitkomst per balk: [{ x, soort, links, rechts, punt?, aantal? }] met soort 'meermaats', 'heel', 'half', 'kwart', '8', '16' of
// '32' en x het midden.
import { vindVormen } from './vormen.mjs';
import { sjabloon, vergelijkVorm } from './sjablonen.mjs';
import { maakZoekPunt } from './duren.mjs';

const RUSTEN = [['kwart', 'rust-kwart'], ['8', 'rust-8'], ['16', 'rust-16'], ['32', 'rust-32']];
// Cijfers staan niet midden in een maat op de balk (een 7 lijkt op een achtste rust); voortekens wel, vlak voor een kop.
const ANDERE = ['kruis', 'mol', 'herstel'];
const VLAGGEN = ['vlag-8-op', 'vlag-8-neer', 'vlag-16-op', 'vlag-16-neer'];
const GROEP_DREMPEL = 0.8;

// Achtste rusten op hun vorm, ook als bolletje en staart op een scan los zijn geraakt (vaak door het weghalen van een
// notenbalklijn) en het sjabloon niet past (oude lettertypen): van de tweede tussenruimte tot de vierde lijn, boven een
// bolletje links, onder een dunne staart die schuin naar linksonder loopt. Een herstellingsteken heeft onderaan een
// rechte streep tegen de rechterkant. Uitkomst: [{ links, rechts, boven, onder, ids }], ids de nummers van de vormen.
export function zoekAchtsten(vormen, labels, breedte, balk, ia) {
  const uit = [];
  const stapOp = (y, x) => (y - balk.lijnen[0].a - balk.lijnen[0].b * x) / (ia / 2);
  for (const staart of vormen) {
    const x = (staart.links + staart.rechts) / 2;
    const voet = stapOp(staart.onder, x);
    if (voet < 5 || voet > 6.8 || stapOp(staart.boven, x) > 4.8 || staart.rechts - staart.links > ia * 1.45
      || staart.onder - staart.boven < ia * 0.7) continue;
    // Een korte voet: de staart is ook onder het bolletje doorgesneden (dunne staart, weg met de lijn). Dan moet er een stuk
    // bij horen; dat steekt met de schuine staart verder naar rechts, en samen mogen ze iets lager zijn.
    const kort = staart.onder - staart.boven < ia;
    const delen = [staart, ...vormen.filter((v) => v !== staart
      && v.links >= staart.links - ia * 0.95 && v.rechts >= staart.links - ia * 0.35 && v.rechts <= staart.rechts + ia * (kort ? 0.45 : 0.1)
      && stapOp(v.boven, x) >= 1.3 && stapOp(v.onder, x) <= 4.8)];
    const links = Math.min(...delen.map((v) => v.links));
    const rechts = Math.max(...delen.map((v) => v.rechts));
    const boven = Math.min(...delen.map((v) => v.boven));
    const onder = Math.max(...delen.map((v) => v.onder));
    const w = (rechts - links + 1) / ia;
    const h = (onder - boven + 1) / ia;
    const top = stapOp(boven, x);
    if (w < 0.65 || w > 1.45 || h < (kort ? 1.5 : 1.7) || h > 2.45 || top < 1.3 || top > 3.2) continue;
    const ids = new Set(delen.map((v) => v.id));
    // Per rij de eerste en laatste zwarte pixel, van een deel van de hoogte.
    const rijen = (van, tot) => {
      const r = [];
      for (let y = boven + Math.round((onder - boven) * van); y <= boven + Math.round((onder - boven) * tot); y += 1) {
        let eerste = -1;
        let laatste = -1;
        for (let px = links; px <= rechts; px += 1) {
          if (!ids.has(labels[y * breedte + px])) continue;
          if (eerste < 0) eerste = px;
          laatste = px;
        }
        if (eerste >= 0) r.push({ eerste, laatste });
      }
      return r;
    };
    const gemiddelde = (r, waarde) => r.reduce((som, rij) => som + waarde(rij), 0) / (r.length || 1);
    const midden = (rij) => (rij.eerste + rij.laatste) / 2;
    const breed = (rij) => (rij.laatste - rij.eerste + 1) / ia;
    const voetStuk = rijen(0.65, 1);
    if (!voetStuk.length || gemiddelde(voetStuk, breed) > 0.45) continue;
    const voetMidden = gemiddelde(voetStuk, midden);
    const plek = (voetMidden - links) / (rechts - links);
    const kop = rijen(0, 0.45);
    // De staart komt van rechtsboven, dus boven steekt er inkt rechts van de voet uit.
    if (plek < 0.1 || plek > 0.75 || Math.max(...kop.map((rij) => rij.laatste)) - voetMidden < ia * 0.25) continue;
    // Het bolletje: boven zit er inkt tegen de linkerkant, en die is breder dan de staart.
    if (!kop.some((rij) => rij.eerste - links <= ia * 0.15 && breed(rij) >= 0.3) || !kop.some((rij) => breed(rij) >= 0.6)) continue;
    uit.push({ links, rechts, boven, onder, ids });
  }
  return uit;
}

// Kwartrusten van een oude druk (een dunne steel vanaf de bovenste lijn, een dikke ruit in het midden, onderaan weer smal met
// een voetje) lijken niet op het sjabloon uit Bravura; we herkennen ze aan het profiel: per rij één aaneengesloten stuk, boven
// dun, het breedst in het midden en daaronder weer veel smaller. Een kruis, mol of herstellingsteken heeft rijen met twee
// stukken, een noot zonder herkende kop heeft geen smalle plek onder het breedste stuk. Uitkomst zoals zoekAchtsten.
export function zoekOudeKwarten(vormen, labels, breedte, balk, ia) {
  const uit = [];
  const stapOp = (y, x) => (y - balk.lijnen[0].a - balk.lijnen[0].b * x) / (ia / 2);
  for (const vorm of vormen) {
    const x = (vorm.links + vorm.rechts) / 2;
    const h = vorm.onder - vorm.boven + 1;
    const top = stapOp(vorm.boven, x);
    const voet = stapOp(vorm.onder, x);
    if (top < -0.8 || top > 0.8 || voet < 5.2 || voet > 7.8 || h < ia * 2.8 || h > ia * 4.3
      || vorm.rechts - vorm.links + 1 > ia * 1.6) continue;
    const rijen = [];
    let gedeeld = 0;
    for (let y = vorm.boven; y <= vorm.onder; y += 1) {
      let van = -1;
      let tot = -1;
      let n = 0;
      for (let px = vorm.links; px <= vorm.rechts; px += 1) {
        if (labels[y * breedte + px] !== vorm.id) continue;
        if (van < 0) van = px;
        tot = px;
        n += 1;
      }
      // Een los rafeltje telt niet als tweede stuk; een wit gat van een paar pixels wel.
      if (van >= 0 && tot - van + 1 - n > ia * 0.12) gedeeld += 1;
      rijen.push(n);
    }
    if (gedeeld > h * 0.12) continue;
    const boven = rijen.slice(0, Math.round(h * 0.25)).sort((p, q) => p - q);
    const steel = boven[Math.floor(boven.length / 2)];
    const breedst = Math.max(...rijen.slice(Math.round(h * 0.3), Math.round(h * 0.72)));
    if (steel > ia * 0.55 || breedst < ia * 0.6 || breedst < steel * 1.6) continue;
    const midden = rijen.indexOf(breedst, Math.round(h * 0.3));
    if (Math.min(...rijen.slice(midden, Math.round(h * 0.92))) > breedst * 0.75) continue;
    // Een lange dunne steel boven (een noot met de kop onderaan) of onder (een vlag aan een stok) is geen rust.
    const dun = (lijst) => lijst.findIndex((n) => n > ia * 0.35) / h;
    if (dun(rijen) > 0.4 || dun([...rijen].reverse()) > 0.2) continue;
    // Koppen boven elkaar (een akkoord waarvan de stok gebroken is) zijn over de halve hoogte breed, en erboven staat de rest
    // van de stok of de waardestreep. Een rust heeft een korte buik; een boog of cijfer erboven mag dan.
    const kop = [];
    for (let px = vorm.links; px <= vorm.rechts; px += 1) if (labels[vorm.boven * breedte + px] === vorm.id) kop.push(px);
    let erboven = 0;
    for (let y = Math.max(0, vorm.boven - Math.round(ia * 2)); y < vorm.boven; y += 1) if (kop.some((px) => labels[y * breedte + px])) erboven += 1;
    if (erboven > ia * 0.5 && rijen.filter((n) => n >= breedst * 0.85).length > h * 0.45) continue;
    // Het voetje linksonder is op een scan soms los geraakt.
    const delen = [vorm, ...vormen.filter((v) => v !== vorm && v.links >= vorm.links - ia && v.rechts <= vorm.rechts + ia * 0.2
      && v.onder - v.boven < ia * 1.2 && stapOp(v.boven, x) >= 5 && stapOp(v.onder, x) <= 8.5 && v.boven - vorm.onder <= ia * 0.3)];
    uit.push({ links: Math.min(...delen.map((v) => v.links)), rechts: Math.max(...delen.map((v) => v.rechts)),
      boven: vorm.boven, onder: Math.max(...delen.map((v) => v.onder)), ids: new Set(delen.map((v) => v.id)) });
  }
  return uit;
}

// Koppen die in werkelijkheid op een rust liggen, vallen weg (de rusten lezen we pas na de koppen). Een kwartrust in oude druk
// is zo dik dat het kopsjabloon er een of twee keer in past. Als losse vorm lijkt hij sterk op de kwartrust uit Bravura
// (0,85 of meer, een kop met stok komt niet boven 0,7) en hij staat midden op de balk. Een blokje dat gevuld is en maar een
// halve lijnafstand hoog, is een hele of halve rust: een losse kop is een lijnafstand hoog.
export function zonderKoppenOpRusten(kaal, raster, schaal, koppen) {
  const ia = schaal.lijnafstand;
  const { labels, vormen } = vindVormen(kaal, { minPixels: Math.round(ia * ia * 0.3) });
  const kwart = sjabloon('rust-kwart', ia);
  return koppen.map((rij, b) => {
    const lijn = raster.balken[b].lijnen[0];
    const rusten = vormen.filter((v) => {
      const w = (v.rechts - v.links + 1) / ia;
      const h = (v.onder - v.boven + 1) / ia;
      if (w < 0.6 || w > 1.8 || h > 3.4 || !rij.some((kop) => ligtIn(kop, v))) return false;
      const vulling = v.pixels / ((v.rechts - v.links + 1) * (v.onder - v.boven + 1));
      if (h <= 0.75) return w >= 0.9 && vulling >= 0.85;
      const midden = ((v.boven + v.onder) / 2 - lijn.a - lijn.b * v.links) / ia;
      if (h < 2 || midden < 1 || midden > 3 || vulling > 0.7) return false;
      return vergelijkVorm((x, y) => labels[y * kaal.breedte + x] === v.id, v, kwart) >= 0.8;
    });
    // Ook op een kwartrust van een oude druk passen koppen.
    const balk = raster.balken[b];
    rusten.push(...zoekOudeKwarten(vormen.filter((v) => v.links >= balk.links && v.rechts <= balk.rechts), labels, kaal.breedte, balk, ia));
    return rusten.length ? rij.filter((kop) => !rusten.some((v) => ligtIn(kop, v))) : rij;
  });
}

const ligtIn = (kop, vorm) => kop.x >= vorm.links && kop.x <= vorm.rechts && kop.y >= vorm.boven && kop.y <= vorm.onder;

export function zoekRusten(kaal, raster, schaal, { koppen = [], strepen = [], balkkoppen = null, voortekens = null, noten = null } = {}) {
  const ia = schaal.lijnafstand;
  const { breedte } = kaal;
  const { labels, vormen } = vindVormen(kaal, { minPixels: Math.round(ia * ia * 0.08) });
  const sjablonen = [
    ...RUSTEN.map(([soort, naam]) => ({ soort, rust: true, ...sjabloon(naam, ia) })),
    ...ANDERE.map((naam) => ({ soort: naam, rust: false, ...sjabloon(naam, ia) })),
  ];
  const vlaggen = VLAGGEN.map((naam) => sjabloon(naam, ia));
  const zwart = (x, y) => x >= 0 && x < breedte && y >= 0 && y < kaal.hoogte && kaal.pixels[y * breedte + x] === 1;
  const zoekPunt = maakZoekPunt(kaal, ia);
  return raster.balken.map((balk, b) => {
    const yOp = (stap, x) => balk.lijnen[0].a + balk.lijnen[0].b * x + (stap * ia) / 2;
    // Meermaatsrusten: per kolom de dikte van de zwarte strook door de middelste lijn.
    const balkenOpMidden = [];
    let begin = -1;
    // Een balk die al begonnen is, mag iets verder van de berekende lijn liggen: een lijn is nooit helemaal recht.
    const dikOpMidden = (x, marge) => {
      const y = Math.round(yOp(4, x));
      if (!zwart(x, y)) return false;
      let o = y; let n = y;
      while (zwart(x, o - 1) && y - o < ia) o -= 1;
      while (zwart(x, n + 1) && n - y < ia) n += 1;
      const dikte = n - o + 1;
      return dikte >= ia * 0.35 && dikte <= ia * 1.2 && Math.abs((o + n) / 2 - y) <= ia * marge;
    };
    for (let x = Math.round(balk.links + ia * 2); x <= balk.rechts + 1; x += 1) {
      const dik = x <= balk.rechts && dikOpMidden(x, begin < 0 ? 0.3 : 0.5);
      if (dik && begin < 0) begin = x;
      if (!dik && begin >= 0) {
        if (x - begin >= ia * 2.5) balkenOpMidden.push({ links: begin, rechts: x - 1 });
        begin = -1;
      }
    }
    // Stokken onderweg: kolommen binnen de balk (niet aan de uiteinden) waar een dunne strook boven of onder de balk ver doorloopt.
    const strookVan = (x) => {
      const y = Math.round(yOp(4, x));
      let o = y; while (zwart(x, o - 1) && y - o < ia * 5) o -= 1;
      let n = y; while (zwart(x, n + 1) && n - y < ia * 5) n += 1;
      return { o, n };
    };
    const strook = (x) => { const { o, n } = strookVan(x); return n - o; };
    // Een maatstreep loopt precies van de bovenste tot de onderste lijn (een stok naar een kop houdt ergens anders op).
    const maatstreep = (x) => {
      const { o, n } = strookVan(x);
      return Math.abs(o - yOp(0, x)) <= Math.max(2, ia * 0.25) && Math.abs(n - yOp(8, x)) <= Math.max(2, ia * 0.25);
    };
    // Aan de uiteinden heeft een meermaatsrust een streepje van een lijnafstand naar boven en naar beneden (samen twee
    // lijnafstanden). Een stok aan het eind van een waardestreep loopt veel verder door, naar zijn nootkop: dan zijn het
    // waardestrepen tussen twee stokken (een voorteken in een groep zestienden maakt dat stuk soms lang genoeg).
    const heeftStokken = (bar) => {
      for (let x = bar.links + Math.round(ia * 0.6); x <= bar.rechts - Math.round(ia * 0.6); x += 1) if (strook(x) >= ia * 2) return true;
      for (const kant of [bar.links, bar.rechts]) {
        for (let dx = -2; dx <= 2; dx += 1) if (strook(kant + dx) >= ia * 2.8 && !maatstreep(kant + dx)) return true;
      }
      return false;
    };
    const meermaats = balkenOpMidden.filter((bar) => !heeftStokken(bar));
    const bezet = (vorm) => (koppen[b] ?? []).some((kop) => kop.x >= vorm.links - ia * 0.3 && kop.x <= vorm.rechts + ia * 0.3
      && kop.y >= vorm.boven - ia * 0.3 && kop.y <= vorm.onder + ia * 0.3)
      || (strepen[b] ?? []).some((streep) => streep.links <= vorm.rechts && streep.rechts >= vorm.links)
      // Een vorm die (een stuk van) een voorteken is (voortekens.mjs), is geen rust.
      || (voortekens?.[b] ?? []).some((v) => v.links <= vorm.rechts && v.rechts >= vorm.links && v.boven <= vorm.onder && v.onder >= vorm.boven);
    const uit = [];
    // Sleutel, voortekening en maatsoort (kop.mjs) zijn geen rusten; zonder gelezen balkkop de eerste drie lijnafstanden.
    const kopEinde = balkkoppen?.[b]?.einde ?? balk.links + ia * 3;
    // Een vorm vlak rechts naast het eind van een stok (waar een vlag hangt) die op een vlag lijkt.
    const isVlag = (kader, isZwart) => (noten?.[b] ?? []).some((noot) => {
      const stok = noot.stok;
      if (!stok) return false;
      if (kader.links < stok.x - 2 || kader.links > stok.x + ia * 1.2) return false;
      const [van, tot] = stok.richting === 'op' ? [stok.eind - ia * 0.3, stok.eind + ia * 3] : [stok.eind - ia * 3, stok.eind + ia * 0.3];
      const samen = Math.min(tot, kader.onder) - Math.max(van, kader.boven);
      if (samen < (kader.onder - kader.boven + 1) * 0.5) return false;
      return vlaggen.some((t) => vergelijkVorm(isZwart, kader, t) >= 0.75);
    });
    // De soort van een vorm (of een paar stukken samen), of null.
    const soortVan = (kader, isZwart, pixels, drempel = 0.7) => {
      const x = (kader.links + kader.rechts) / 2;
      const w = (kader.rechts - kader.links + 1) / ia;
      const h = (kader.onder - kader.boven + 1) / ia;
      const midden = ((kader.boven + kader.onder) / 2 - yOp(0, x)) / (ia / 2); // in stappen
      const vulling = pixels / ((kader.rechts - kader.links + 1) * (kader.onder - kader.boven + 1));
      // Een blokje van een oude meermaatsrust: gevuld, smal, van de tweede lijn tot de middelste of tot de vierde lijn.
      // Het hoge blokje mag een spleetje hebben (een kwartrust vult nog niet de helft van zijn kader); het lage blokje is
      // minstens bijna een lijnafstand hoog (anders is het het losse bolletje van een achtste rust).
      if (w >= 0.4 && w <= 0.9 && vulling >= 0.75) {
        const bovenStap = (kader.boven - yOp(0, x)) / (ia / 2);
        const onderStap = (kader.onder - yOp(0, x)) / (ia / 2);
        if (vulling >= 0.8 && h >= 0.9 && Math.abs(bovenStap - 2) <= 0.6 && Math.abs(onderStap - 4) <= 0.6) return 'twee';
        if (Math.abs(bovenStap - 2) <= 0.6 && Math.abs(onderStap - 6) <= 0.6) return 'vier';
      }
      if (w >= 0.7 && w <= 1.7 && h >= 0.3 && h <= 0.75 && vulling >= 0.75) {
        // Bovenkant tegen de tweede lijn (stap 2): hele rust; onderkant op de middelste lijn (stap 4): halve rust.
        const bovenStap = (kader.boven - yOp(0, x)) / (ia / 2);
        const onderStap = (kader.onder - yOp(0, x)) / (ia / 2);
        if (Math.abs(bovenStap - 2) <= 0.6) return 'heel';
        if (Math.abs(onderStap - 4) <= 0.6) return 'half';
        return null;
      }
      if (h >= 1.2 && h <= 4.2 && w >= 0.35 && w <= 1.6 && midden >= 1 && midden <= 7) {
        if (isVlag(kader, isZwart)) return null;
        // Een voorteken staat vlak tegen de kop aan (tot een lijnafstand ertussen) en op dezelfde hoogte (een mol iets hoger).
        const midY = (kader.boven + kader.onder) / 2;
        const kopErnaast = (koppen[b] ?? []).some((kop) => {
          const gat = kop.x - ia * 0.6 - kader.rechts;
          return gat >= -ia * 0.2 && gat <= ia && midY - kop.y >= -ia * 0.9 && midY - kop.y <= ia * 0.4;
        });
        const beste = sjablonen.filter((t) => t.rust || kopErnaast)
          .map((t) => ({ t, score: vergelijkVorm(isZwart, kader, t) })).sort((p, q) => q.score - p.score)[0];
        if (!beste.t.rust || beste.score < drempel) return null;
        // Een kwartrust is ongeveer drie lijnafstanden hoog en ruim een breed; een kort of smal stuk is de staart van een
        // achtste rust of een eind maatstreep.
        if (beste.t.soort === 'kwart' && (h < 2 || w < 0.55)) return null;
        // Tussen achtste, zestiende en tweeëndertigste rust zegt de hoogte meer dan de vorm (lettertypen verschillen vooral in de
        // vorm van de haakjes): een achtste is ongeveer 1,7 lijnafstand hoog, een zestiende 2,7, een tweeëndertigste 3,7.
        if (['8', '16', '32'].includes(beste.t.soort)) return h < 2.25 ? '8' : h < 3.2 ? '16' : '32';
        return beste.t.soort;
      }
      return null;
    };
    let kandidaten = vormen.filter((vorm) => {
      const x = (vorm.links + vorm.rechts) / 2;
      if (x < kopEinde || x > balk.rechts) return false;
      if (vorm.onder < yOp(-1, x) || vorm.boven > yOp(9, x) || bezet(vorm)) return false;
      // De cijfers van een maatsoortwissel midden in de regel (kop.mjs) zijn geen rust.
      if ((balkkoppen?.[b]?.wissels ?? []).some((w) => x >= w.x && x <= w.rechts)) return false;
      // Recht boven of onder een nootkop staat in één stem geen rust (wel een tremolo of een accent).
      if ((koppen[b] ?? []).some((kop) => Math.abs(x - kop.x) <= ia * 0.6)) return false;
      return !meermaats.some((bar) => bar.links <= vorm.rechts && bar.rechts >= vorm.links);
    });
    // Cijfers van een maatsoort midden in of aan het eind van de balk staan vlak na een maatstreep boven elkaar: elk een
    // halve balk hoog, het ene tot de middelste lijn en het andere daaronder. Verder van een streep kan zo'n stapel een
    // rust zijn die op de middelste lijn in tweeën is gevallen.
    const halveBalk = (v, boven) => {
      const x = (v.links + v.rechts) / 2;
      return Math.abs(v.boven - yOp(boven, x)) <= ia * 0.35 && Math.abs(v.onder - yOp(boven + 4, x)) <= ia * 0.35;
    };
    const naStreep = (v) => (strepen[b] ?? []).some((s) => s.rechts < v.links + 2 && v.links - s.rechts <= ia * 1.3);
    const cijfer = (v) => naStreep(v) && [0, 4].some((boven) => halveBalk(v, boven) && vormen.some((o) => o !== v && halveBalk(o, 4 - boven)
      && Math.min(v.rechts, o.rechts) - Math.max(v.links, o.links) >= ia * 0.5));
    // Hangen de cijfers aan elkaar (of staat er een ¢), dan is het na een streep één vorm over de hele balk. Geen rust is zo
    // hoog; zo'n maatsoort aan het eind van de regel leest kop.mjs niet, dus die werd hier een kwartrust.
    const heleBalk = (v) => {
      const x = (v.links + v.rechts) / 2;
      return v.boven <= yOp(0, x) + ia * 0.25 && v.onder >= yOp(8, x) - ia * 0.25;
    };
    // Na de laatste maatstreep, vlak voor het eind van de balk, staat geen maat meer: wat daar staat, kondigt de volgende
    // regel aan (maatsoort, ¢, voortekens).
    const naSlot = (v) => (strepen[b] ?? []).some((s) => s.rechts < v.links && balk.rechts - s.rechts <= ia * 4.5)
      && !(strepen[b] ?? []).some((s) => s.links > v.rechts);
    kandidaten = kandidaten.filter((v) => !cijfer(v) && !naSlot(v) && !(naStreep(v) && heleBalk(v)));
    // Achtste rusten op hun vorm eerst; hun stukken doen verder niet mee.
    const gebruikt = new Set();
    const vrij = vormen.filter((vorm) => vorm.links >= kopEinde && vorm.rechts <= balk.rechts
      && !(strepen[b] ?? []).some((streep) => streep.links <= vorm.rechts && streep.rechts >= vorm.links));
    for (const kwart of zoekOudeKwarten(vrij, labels, breedte, balk, ia)) {
      if (!kandidaten.some((v) => kwart.ids.has(v.id))) continue;
      for (const id of kwart.ids) gebruikt.add(id);
      uit.push({ x: Math.round((kwart.links + kwart.rechts) / 2), soort: 'kwart', links: kwart.links, rechts: kwart.rechts });
    }
    for (const achtste of zoekAchtsten(vrij, labels, breedte, balk, ia)) {
      if (!kandidaten.some((v) => achtste.ids.has(v.id)) || [...achtste.ids].some((id) => gebruikt.has(id))) continue;
      for (const id of achtste.ids) gebruikt.add(id);
      uit.push({ x: Math.round((achtste.links + achtste.rechts) / 2), soort: '8', links: achtste.links, rechts: achtste.rechts });
    }
    kandidaten = kandidaten.filter((v) => !gebruikt.has(v.id));
    // Stukken die elkaar (bijna) raken, als groepje.
    const ouder = kandidaten.map((_, i) => i);
    const wortel = (i) => (ouder[i] === i ? i : (ouder[i] = wortel(ouder[i])));
    const raak = Math.max(1, Math.round(ia * 0.15));
    for (let i = 0; i < kandidaten.length; i += 1) {
      for (let j = i + 1; j < kandidaten.length; j += 1) {
        const p = kandidaten[i];
        const q = kandidaten[j];
        if (q.links - p.rechts <= raak && p.links - q.rechts <= raak && q.boven - p.onder <= raak && p.boven - q.onder <= raak) ouder[wortel(j)] = wortel(i);
      }
    }
    const groepen = new Map();
    kandidaten.forEach((vorm, i) => { const w = wortel(i); if (!groepen.has(w)) groepen.set(w, []); groepen.get(w).push(vorm); });
    for (const groep of groepen.values()) {
      if (groep.length > 1) {
        const kader = {
          links: Math.min(...groep.map((v) => v.links)), rechts: Math.max(...groep.map((v) => v.rechts)),
          boven: Math.min(...groep.map((v) => v.boven)), onder: Math.max(...groep.map((v) => v.onder)),
        };
        const ids = new Set(groep.map((v) => v.id));
        // Een groepje moet duidelijker op een rust lijken dan een losse vorm (stukjes ruis bij elkaar lijken snel op iets).
        const soort = soortVan(kader, (x, y) => ids.has(labels[y * breedte + x]), groep.reduce((som, v) => som + v.pixels, 0), GROEP_DREMPEL);
        if (soort) {
          uit.push({ x: Math.round((kader.links + kader.rechts) / 2), soort, links: kader.links, rechts: kader.rechts });
          continue;
        }
      }
      for (const vorm of groep) {
        const soort = soortVan(vorm, (x, y) => labels[y * breedte + x] === vorm.id, vorm.pixels);
        if (soort) uit.push({ x: Math.round((vorm.links + vorm.rechts) / 2), soort, links: vorm.links, rechts: vorm.rechts });
      }
    }
    // Een punt achter een rust (een los vlekje in een tussenruimte vlak rechts ervan) maakt hem anderhalf keer zo lang. Twee
    // vlekjes boven elkaar op stap 3 en 5 zijn de punten van een herhaalteken, geen punt; ook niet vlak voor een maatstreep
    // met herhaalpunten links ervan (maten.mjs).
    const herhaalStrepen = (strepen[b] ?? []).filter((streep) => streep.herhaling === 'eind' || streep.herhaling === 'beide');
    for (const rust of uit) {
      if (herhaalStrepen.some((streep) => streep.links > rust.rechts && streep.links - rust.rechts <= ia * 2)) continue;
      const x0 = Math.round(rust.rechts + Math.max(2, ia * 0.15));
      const op = (stap) => zoekPunt(x0, x0 + Math.round(ia * 0.9), Math.round(yOp(stap, x0)));
      const drie = op(3);
      const vijf = op(5);
      if ((drie || vijf || op(1)) && !(drie && vijf)) rust.punt = true;
    }
    // Een blokje met vlak rechts een achtste rust is het bolletje daarvan, geen rust van twee maten.
    for (let i = uit.length - 1; i >= 0; i -= 1) {
      const blok = uit[i];
      if (blok.soort === 'twee' && uit.some((r) => r.soort === '8' && r.links >= blok.links && r.links - blok.rechts <= ia * 0.3)) uit.splice(i, 1);
    }
    for (const bar of meermaats) uit.push({ x: Math.round((bar.links + bar.rechts) / 2), soort: 'meermaats', links: bar.links, rechts: bar.rechts });
    // Blokjes van een oude meermaatsrust met de hele rusten ernaast (tot anderhalve lijnafstand ertussen, geen maatstreep):
    // één meermaatsrust. Een hele rust zonder blokje ernaast blijft een hele rust.
    uit.sort((p, q) => p.x - q.x);
    const MATEN = { twee: 2, vier: 4, heel: 1 };
    const samen = [];
    for (const rust of uit) {
      const vorige = samen.at(-1);
      const streepTussen = (links, rechts) => (strepen[b] ?? []).some((streep) => streep.links >= links && streep.rechts <= rechts);
      if (MATEN[rust.soort] && vorige?.kerk && rust.links - vorige.rechts <= ia * 1.5 && !streepTussen(vorige.rechts, rust.links)) {
        vorige.delen.push(rust);
        vorige.rechts = rust.rechts;
      } else {
        samen.push(MATEN[rust.soort] ? { kerk: true, delen: [rust], links: rust.links, rechts: rust.rechts } : rust);
      }
    }
    return samen.flatMap((ding) => {
      if (!ding.kerk) return [ding];
      if (!ding.delen.some((rust) => rust.soort !== 'heel')) return ding.delen;
      const aantal = ding.delen.reduce((som, rust) => som + MATEN[rust.soort], 0);
      return [{ x: Math.round((ding.links + ding.rechts) / 2), soort: 'meermaats', links: ding.links, rechts: ding.rechts, aantal }];
    });
  });
}
