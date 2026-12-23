// Herkenning, stappen MEASURES, CHORDS, RHYTHMS en PAGE (naar het voorbeeld van Audiveris): van de herkende onderdelen naar het
// muziekmodel (docs/model.md), met één notenbalk en één stem per partij. In eigen code. Werkwijze:
// 0. Zijn balken tot systemen verbonden (systemen.mjs), dan is elke balk van een systeem een eigen partij, met dezelfde
//    maten en maatnummers (partijAantal, gedeeldeVakken). Anders is alles na elkaar één partij.
// 1. De maten komen uit maten.mjs, balk voor balk en bladzijde voor bladzijde. Elke maat krijgt zijn plek op het blad (`vak`),
//    en de eerste maat van een balk `regelbegin`, de eerste van een bladzijde `paginabegin`.
// 2. Sleutel, voortekening en maatsoort komen uit de balkkop (kop.mjs) en gelden tot er een andere komt. Zonder gelezen
//    maatsoort geldt 4/4, zonder sleutel de vioolsleutel. Welke maatsoort waar geldt, kiest maatsoortkeuze.mjs na de opbouw
//    voor het hele stuk tegelijk: wat gelezen is (zeker of met opties) samen met de lengte van de maten.
// 3. Elke nootkop en rust hoort bij de maat waarin zijn midden valt. Op volgorde van links naar rechts krijgen ze hun start:
//    de som van de duren ervoor. Koppen boven elkaar (bijna dezelfde x) zijn een akkoord en starten samen.
// 4. De toonhoogte volgt uit de plek op de balk en de sleutel. De voortekening geeft de standaard; een voorteken bij een noot
//    geldt tot het eind van de maat voor dezelfde plek.
// 5. Herhaaltekens bij de maatstrepen (maten.mjs) worden `herhaling.begin` en `herhaling.eind` van de maten ernaast. Een
//    cijfer bij een groep onder één waardestreep (groepcijfers.mjs) maakt de noten een triool (of een ander groepje): de
//    duur wordt `normaal / aantal` keer zo lang, met 3 in de tijd van 2, 2 en 4 in de tijd van 3, en 5, 6 en 7 in die van 4.
// 7. Een hokje (hokjes.mjs) boven een of meer maten wordt `volta` van die maten: `begin` op de eerste, `eind` op de laatste.
//    Is het nummer niet gelezen, dan krijgt het hokje het nummer na dat van het vorige hokje (of 1).
// 6. Een hele rust die alleen in de maat staat, vult de hele maat. Een meermaatsrust wordt zoveel maten als het getal erboven
//    zegt (cijfers.mjs), of bij de oude schrijfwijze de blokjes samen (rusten.mjs): de eerste met `maatrust`, de andere
//    verborgen.
// De herstelketen (herstelHerkenning, vulRustGaten, herstelTriolen, maatduur) kan daarna op het resultaat draaien, net als na
// Audiveris. Het veld `bron` (waar de bladzijden te vinden zijn) zet de keten in de browser zelf.
import { kiesMaatsoorten } from './maatsoortkeuze.mjs';
import { TIKKEN_PER_KWART } from '../model/duur.mjs';

const STAMMEN = 'CDEFGAB';
const KRUISEN = 'FCGDAEB';
const MOLLEN = 'BEADGCF';
const RUSTDUUR = { kwart: 480, 8: 240, 16: 120, 32: 60, half: 960 };
const ALTER = { kruis: 1, mol: -1, herstel: 0 };
// In de tijd van hoeveel noten een groepje met dit cijfer klinkt.
const NORMAAL = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4 };

// De noot op stap `stap` bij een sleutel: { stap: 'C'..'B', octaaf }. De G-sleutel zet g4 op zijn lijn, de F-sleutel f3, de
// C-sleutel c4 (lijn telt van onder, stap 0 is de bovenste lijn).
export function nootOpStap(stap, sleutel = { teken: 'G', lijn: 2 }) {
  const referentie = { G: 4 * 7 + 4, F: 3 * 7 + 3, C: 4 * 7 }[sleutel.teken] ?? 32;
  const index = referentie + 2 * (5 - sleutel.lijn) - stap;
  return { stap: STAMMEN[((index % 7) + 7) % 7], octaaf: Math.floor(index / 7) };
}

// De alter die de voortekening (kwinten, min = mollen) aan een stam geeft.
export function alterUitVoortekening(stam, kwinten) {
  if (kwinten > 0) return KRUISEN.slice(0, kwinten).includes(stam) ? 1 : 0;
  if (kwinten < 0) return MOLLEN.slice(0, -kwinten).includes(stam) ? -1 : 0;
  return 0;
}

// paginas: [{ blad, raster, schaal, maten, balkkoppen, noten, voortekens, rusten, aantallen, triolen, hokjes, systemen }] zoals de
// herkenningsstappen ze geven (aantallen uit cijfers.mjs, triolen uit groepcijfers.mjs, hokjes uit hokjes.mjs en systemen uit
// systemen.mjs mogen ontbreken). Met metLezing krijgt elke noot en rust `lezing` mee: wat er gezien is, voor maatduurherstel.mjs (dat haalt het er
// weer af). Geeft een Partituur.
export function bouwPartituur(paginas, { titel = '', metLezing = false } = {}) {
  const systemen = paginas.flatMap((pagina, p) => {
    const balken = pagina.raster?.balken ?? [];
    const groepen = pagina.systemen ?? balken.map((_, b) => [b]);
    return groepen.map((groep) => ({ pagina, p, groep }));
  });
  const aantalPartijen = partijAantal(systemen.map((systeem) => systeem.groep.length));
  // Zonder partijen onder elkaar is elke balk zijn eigen systeem.
  const delen = aantalPartijen > 1 ? systemen : systemen.flatMap((systeem) => systeem.groep.map((b) => ({ ...systeem, groep: [b] })));
  const partijen = Array.from({ length: aantalPartijen }, () => ({ maten: [], sleutel: { teken: 'G', lijn: 2 }, kwinten: 0 }));
  let maatsoort = { teller: 4, noemer: 4 };
  // Waar een maatsoort begint (index in de maten), met de opties als de cijfers niet zeker gelezen zijn.
  const grenzen = [];
  // De hokjes in volgorde, met de maten (index in de maten) eronder.
  const voltas = [];
  let vorigBlad = null;

  // De maten van balk `b`: per vak een lijstje (leeg bij een overgeslagen vak, meer bij een meermaatsrust). Sleutel en
  // voortekening lopen door in `partij`. Waar een maatsoort gelezen is, komt in `gelezen` met het nummer van het vak.
  const leesBalk = (pagina, p, b, partij, vakken, gelezen) => {
      const ia = pagina.schaal?.lijnafstand ?? 20;
      const balk = pagina.raster.balken[b];
      const kop = pagina.balkkoppen?.[b];
      if (kop?.sleutel) partij.sleutel = { teken: kop.sleutel.soort, lijn: kop.sleutel.lijn };
      if (kop?.sleutel) partij.kwinten = kop.voortekening?.aantal ?? 0;
      if (kop?.maatsoort) {
        maatsoort = { teller: kop.maatsoort.teller, noemer: kop.maatsoort.noemer };
        if (kop.maatsoort.symbool === 'C') maatsoort.symbool = 'common';
        if (kop.maatsoort.symbool === 'alla-breve') maatsoort.symbool = 'cut';
        gelezen.push({ vak: 0, maatsoort, opties: kop.maatsoortOpties ?? null });
      } else if (kop?.maatsoortOpties?.length) gelezen.push({ vak: 0, opties: kop.maatsoortOpties });
      const noten = pagina.noten?.[b] ?? [];
      const tekens = new Map((pagina.voortekens?.[b] ?? []).map((teken) => [teken.kop, teken]));
      // Per nootkop het groepje waar hij in staat (groepcijfers.mjs): { aantal, normaal, plek, lengte }.
      const groepjes = new Map();
      for (const groep of pagina.triolen?.[b] ?? []) {
        if (!NORMAAL[groep.aantal]) continue;
        groep.koppen.forEach((k, plek) => groepjes.set(k, { aantal: groep.aantal, normaal: NORMAAL[groep.aantal], plek, lengte: groep.koppen.length }));
      }
      const rusten = pagina.rusten?.[b] ?? [];
      const aantallen = pagina.aantallen?.[b] ?? [];
      let meermaats = 0;
      const strepen = pagina.maten?.[b]?.strepen ?? [];
      return vakken.map((vak, m) => {
        const maten = [];
        // Een wissel midden in de regel (kop.mjs) aan het begin van deze maat: vanaf hier de nieuwe voortekening en/of maatsoort.
        const wissel = (kop?.wissels ?? []).find((w) => Math.abs(w.x - vak.links) <= ia * 1.5);
        if (wissel?.voortekening) partij.kwinten = wissel.voortekening.aantal;
        if (wissel?.maatsoort) {
          maatsoort = { teller: wissel.maatsoort.teller, noemer: wissel.maatsoort.noemer };
          if (wissel.maatsoort.symbool === 'C') maatsoort.symbool = 'common';
          if (wissel.maatsoort.symbool === 'alla-breve') maatsoort.symbool = 'cut';
          gelezen.push({ vak: m, maatsoort, opties: wissel.maatsoortOpties ?? null });
        } else if (wissel?.maatsoortOpties?.length) gelezen.push({ vak: m, opties: wissel.maatsoortOpties });
        const lengte = (maatsoort.teller * 4 * TIKKEN_PER_KWART) / maatsoort.noemer;
        const binnen = (x) => x >= vak.links && (x < vak.rechts || (m === vakken.length - 1 && x <= vak.rechts));
        const gebeurtenissen = [];
        noten.forEach((noot, k) => { if (binnen(noot.x)) gebeurtenissen.push({ x: noot.x, noot, k }); });
        for (const rust of rusten) if (binnen(rust.x)) gebeurtenissen.push({ x: rust.x, rust });
        gebeurtenissen.sort((p1, p2) => p1.x - p2.x || (p1.noot && p2.noot ? p1.noot.stap - p2.noot.stap : 0));
        // Een eerste 'maat' waarin alleen de balkkop staat (sleutel, voortekening, maatsoort en dan een herhaalteken of dubbele
        // streep, verder van het begin dan maten.mjs zelf herkent; hooguit drie lijnafstanden na de balkkop): geen maat.
        if (m === 0 && !gebeurtenissen.length && kop?.sleutel && vakken.length > 1 && vak.rechts <= kop.einde + ia * 3) return maten;
        const basis = {
          nummer: '', index: 0, opmaat: false, regelbegin: false, paginabegin: false,
          maatsoort: { ...maatsoort }, toonsoort: { kwinten: partij.kwinten, modus: 'majeur' },
          sleutels: [{ teken: partij.sleutel.teken, lijn: partij.sleutel.lijn, notenbalk: 1, octaafVerschuiving: 0 }],
          tempo: null, herhaling: { begin: false, eind: false, keer: 2 },
          vak: { blad: pagina.blad ?? p + 1, links: vak.links, rechts: vak.rechts, boven: vak.boven, onder: vak.onder },
          elementen: [],
        };
        // De maatstreep aan het eind van deze maat: dubbel of eind.
        const streep = strepen.find((s) => Math.abs((s.links + s.rechts) / 2 - vak.rechts) <= ia);
        // Herhaaltekens (maten.mjs): punten rechts van de streep aan het begin van de maat, of links van de streep aan het eind.
        // Bij een herhaling volgt de streep uit het herhaalteken (docs/model.md), dus dan geen eigen maatstreep.
        const beginStreep = strepen.find((s) => Math.abs(s.rechts - vak.links) <= ia || Math.abs((s.links + s.rechts) / 2 - vak.links) <= ia);
        if (beginStreep?.herhaling === 'begin' || beginStreep?.herhaling === 'beide') basis.herhaling.begin = true;
        if (streep?.herhaling === 'eind' || streep?.herhaling === 'beide') basis.herhaling.eind = true;
        if (streep?.soort === 'dubbel' && !basis.herhaling.eind) basis.maatstreep = 'dubbel';
        if (streep?.soort === 'eind' && !basis.herhaling.eind) basis.maatstreep = 'eind';
        // Een meermaatsrust: zoveel maten als het getal erboven.
        const rustbalk = gebeurtenissen.find((g) => g.rust?.soort === 'meermaats');
        if (rustbalk) {
          // Het getal erboven (cijfers.mjs, bij voorkeur op de plek van deze rust; alleen zonder zo'n plek op volgorde), of anders
          // het aantal uit de blokjes van een oude meermaatsrust (rusten.mjs).
          const bijRust = aantallen.find((a) => Math.abs(a.x - rustbalk.rust.x) <= ia);
          const aantal = (bijRust ? bijRust.aantal : aantallen[meermaats]?.aantal) ?? rustbalk.rust.aantal ?? null;
          meermaats += 1;
          const n = aantal && aantal > 0 ? aantal : 1;
          for (let i = 0; i < n; i += 1) {
            const maat = structuredClone(basis);
            // De verborgen maten hebben geen eigen plek op het blad (zoals bij meermaatsrust.mjs).
            if (i === 0) maat.maatrust = n; else { maat.verborgen = true; delete maat.vak; }
            // Een herhaling begint op de eerste maat van de rust en eindigt op de laatste, net als de maatstreep.
            if (i > 0) maat.herhaling.begin = false;
            if (i < n - 1) { delete maat.maatstreep; maat.herhaling.eind = false; }
            maat.elementen.push({
              soort: 'rust', start: 0, duur: lengte, stem: 1, notenbalk: 1, heleMaat: true, zekerheid: aantal ? 0.9 : 0.3,
              ...(i === 0 ? { plek: plekVan(pagina, p, rustbalk.rust, ia, balk) } : {}),
            });
            maten.push(maat);
          }
          return maten;
        }
        const maat = structuredClone(basis);
        // Voortekens gelden tot het eind van de maat op dezelfde plek (dezelfde stam en hetzelfde octaaf).
        const geldend = new Map();
        const bijElement = new Map();
        let start = 0;
        let vorigeNoot = null;
        const alleenHeleRust = gebeurtenissen.length === 1 && gebeurtenissen[0].rust?.soort === 'heel';
        for (const g of gebeurtenissen) {
          if (g.rust) {
            const heel = g.rust.soort === 'heel';
            const zonderPunt = heel ? (alleenHeleRust ? lengte : 1920) : RUSTDUUR[g.rust.soort] ?? 480;
            // Een punt achter de rust (rusten.mjs): anderhalf keer zo lang (niet bij een hele rust die de maat vult).
            const duur = g.rust.punt && !(heel && alleenHeleRust) ? Math.round(zonderPunt * 1.5) : zonderPunt;
            maat.elementen.push({
              soort: 'rust', start, duur, stem: 1, notenbalk: 1, ...(heel && alleenHeleRust ? { heleMaat: true } : {}),
              zekerheid: 0.9, plek: plekVan(pagina, p, g.rust, ia, balk),
              ...(metLezing ? { lezing: { soort: g.rust.soort } } : {}),
            });
            start += duur;
            vorigeNoot = null;
            continue;
          }
          const { noot } = g;
          const plaats = nootOpStap(noot.stap, partij.sleutel);
          const sleutelNaam = `${plaats.stap}${plaats.octaaf}`;
          const teken = tekens.get(g.k);
          if (teken) geldend.set(sleutelNaam, ALTER[teken.soort]);
          const alter = geldend.has(sleutelNaam) ? geldend.get(sleutelNaam) : alterUitVoortekening(plaats.stap, partij.kwinten);
          // In een akkoord (bijna dezelfde x als de vorige kop, of dezelfde stok: bij een secunde staat een kop ernaast) start
          // de noot met de vorige mee.
          const zelfdeStok = noot.stok && vorigeNoot?.noot.stok && Math.abs(noot.stok.x - vorigeNoot.noot.stok.x) <= Math.max(2, ia * 0.2);
          // Een secunde in een akkoord: twee koppen een stap uit elkaar staan naast elkaar. Twee hele noten (zonder stok), of een kop
          // zonder stok die tegen de stok van een andere kop van het akkoord aan staat (duren.mjs zoekt de stok aan de eigen kant
          // van de kop). We vergelijken met elke kop die al in het akkoord staat.
          const tegenStok = (zonder, met) => !zonder.stok && met.stok && Math.abs(zonder.x - met.stok.x) <= ia * 0.9;
          const secunde = (vorigeNoot?.koppen ?? []).some((ander) => Math.abs(noot.stap - ander.stap) === 1 && Math.abs(noot.x - ander.x) <= ia * 1.9
            && ((noot.soort === 'heel' && ander.soort === 'heel') || tegenStok(noot, ander) || tegenStok(ander, noot)));
          const akkoord = Boolean(vorigeNoot && (Math.abs(noot.x - vorigeNoot.noot.x) < ia * 0.6 || zelfdeStok || secunde));
          const groepje = groepjes.get(g.k);
          const duur = groepje ? Math.round(((noot.duur ?? 480) * groepje.normaal) / groepje.aantal) : noot.duur ?? 480;
          const tuplet = groepje ? { aantal: groepje.aantal, normaal: groepje.normaal, begin: groepje.plek === 0, eind: groepje.plek === groepje.lengte - 1 } : null;
          // Had het akkoord tot nu toe geen stok en deze kop wel, dan bepaalt deze kop het akkoord: de duur (van alle koppen), de
          // waardestreep (zetBalken kijkt naar de kop van het eerste element) en het groepje.
          if (secunde && !vorigeNoot.noot.stok && noot.stok) {
            for (const ander of vorigeNoot.elementen) ander.duur = duur;
            start = vorigeNoot.start + duur;
            vorigeNoot.duur = duur;
            vorigeNoot.noot = noot;
            bijElement.set(vorigeNoot.element, noot);
            if (tuplet) vorigeNoot.element.tuplet = { ...tuplet };
          }
          const element = {
            soort: 'noot', start: akkoord ? vorigeNoot.start : start, duur: akkoord ? vorigeNoot.duur : duur, stem: 1, notenbalk: 1,
            toonhoogte: { stap: plaats.stap, alter, octaaf: plaats.octaaf }, akkoord,
            overbinding: { begin: false, eind: false }, articulaties: [], legato: { begin: false, eind: false }, versiering: null,
            zekerheid: 0.9, plek: plekVan(pagina, p, noot, ia),
            ...(metLezing ? { lezing: { stok: Boolean(noot.stok), delingen: noot.delingen ?? 0, soort: noot.soort, score: noot.score } } : {}),
            ...(tuplet ? { tuplet } : {}),
          };
          maat.elementen.push(element);
          bijElement.set(element, noot);
          if (akkoord) {
            vorigeNoot.koppen.push(noot);
            vorigeNoot.elementen.push(element);
          } else {
            vorigeNoot = { noot, start, duur, element, koppen: [noot], elementen: [element] };
            start += duur;
          }
        }
        zetBalken(maat.elementen.filter((e) => e.soort === 'noot' && !e.akkoord), bijElement, ia);
        maten.push(maat);
        return maten;
      });
  };

  for (const { pagina, p, groep } of delen) {
    const ia = pagina.schaal?.lijnafstand ?? 20;
    const vakken = groep.length > 1 ? gedeeldeVakken(pagina, groep, ia) : groep.map((b) => pagina.maten?.[b]?.maten ?? []);
    const gelezen = [];
    const perBalk = groep.map((b, k) => leesBalk(pagina, p, b, partijen[k], vakken[k], gelezen));
    // Per vak evenveel maten in elke partij: wat ontbreekt (een balk minder in dit systeem, een ongelezen meermaatsrust)
    // wordt een hele rust, nooit een noot.
    const eerste = partijen[0].maten.length;
    const plekken = [];
    const aantalVakken = Math.max(0, ...vakken.map((v) => v.length));
    for (let m = 0; m < aantalVakken; m += 1) {
      for (const lezing of gelezen) if (lezing.vak === m) grenzen.push({ ...lezing, vanaf: partijen[0].maten.length });
      const lijsten = perBalk.map((lijst) => lijst[m] ?? []);
      const langste = lijsten.reduce((lang, lijst) => (lijst.length > lang.length ? lijst : lang), []);
      langste.forEach((voorbeeld, i) => {
        const nieuw = partijen.map((partij, k) => lijsten[k]?.[i] ?? vulMaat(voorbeeld, partij));
        const begin = { regelbegin: partijen[0].maten.length === eerste, paginabegin: vorigBlad !== pagina };
        const eindHerhaling = nieuw.some((maat) => maat.herhaling.eind);
        const beginHerhaling = nieuw.some((maat) => maat.herhaling.begin);
        const maatstreep = nieuw.find((maat) => maat.maatstreep)?.maatstreep;
        plekken.push(nieuw.find((maat) => maat.vak)?.vak);
        nieuw.forEach((maat, k) => {
          Object.assign(maat, begin);
          maat.herhaling.begin = beginHerhaling;
          maat.herhaling.eind = eindHerhaling;
          if (maatstreep && !eindHerhaling) maat.maatstreep = maatstreep; else delete maat.maatstreep;
          partijen[k].maten.push(maat);
        });
        vorigBlad = pagina;
      });
    }
    // Een kop zonder vakken: de lezing geldt vanaf de volgende maat.
    if (!aantalVakken) for (const lezing of gelezen) grenzen.push({ ...lezing, vanaf: eerste });
    // De maten van dit systeem onder een hokje: het midden van de maat ligt onder het hokje.
    for (const b of groep) {
      for (const hokje of pagina.hokjes?.[b] ?? []) {
        const onder = [];
        plekken.forEach((vak, i) => {
          if (vak && (vak.links + vak.rechts) / 2 >= hokje.links && (vak.links + vak.rechts) / 2 <= hokje.rechts) onder.push(eerste + i);
        });
        if (onder.length) voltas.push({ nummers: hokje.nummers ?? [], maten: onder });
      }
    }
  }
  let vorigeNummers = [];
  for (const volta of voltas) {
    const nummers = volta.nummers.length ? volta.nummers : [Math.max(0, ...vorigeNummers) + 1];
    vorigeNummers = nummers;
    const eerste = volta.maten[0];
    const laatste = volta.maten.at(-1);
    for (const { maten } of partijen) {
      maten[eerste].volta = { nummers: [...nummers], begin: true, eind: eerste === laatste };
      if (laatste !== eerste) maten[laatste].volta = { nummers: [...nummers], begin: false, eind: true };
    }
  }
  kiesSamen(partijen.map((partij) => partij.maten), grenzen);
  for (const { maten } of partijen) maten.forEach((maat, i) => { maat.index = i; maat.nummer = String(i + 1); });
  return {
    versie: 1, titel, componist: '', arrangeur: '',
    partijen: partijen.map(({ maten }, k) => ({
      id: `P${k + 1}`, naam: aantalPartijen > 1 ? `Partij ${k + 1}` : '', afkorting: '',
      instrument: { midiProgramma: 0, transpositie: { chromatisch: 0, diatonisch: 0 } }, maten,
    })),
  };
}

// Hoeveel partijen klinken tegelijk? `groottes`: het aantal balken per systeem. Alleen als elk systeem dezelfde N balken
// heeft of er maar een (de partij speelt daar eenstemmig), en de meeste balken in zo'n systeem van N staan. Anders, bij
// twijfel dus, 1: alle balken na elkaar.
function partijAantal(groottes) {
  const n = Math.max(1, ...groottes);
  const totaal = groottes.reduce((som, g) => som + g, 0);
  const samen = groottes.filter((g) => g === n).length * n;
  return n > 1 && groottes.every((g) => g === n || g === 1) && samen * 2 >= totaal ? n : 1;
}

// De vakken van de balken van een systeem met dezelfde maatgrenzen. Een maatstreep die maar in een deel van de balken gezien
// is, telt als minstens de helft hem heeft; bij precies de helft alleen als er in de andere balken geen noot of rust op die
// plek staat (dan is het daar geen stok maar een gemiste streep).
function gedeeldeVakken(pagina, groep, ia) {
  const eigen = groep.map((b) => pagina.maten?.[b]?.maten ?? []);
  const gezien = eigen.flatMap((vakken, k) => vakken.slice(0, -1).map((vak) => ({ x: vak.rechts, k }))).sort((a, b) => a.x - b.x);
  const bundels = [];
  for (const streep of gezien) {
    if (bundels.length && streep.x - bundels.at(-1).at(-1).x <= ia * 1.5) bundels.at(-1).push(streep);
    else bundels.push([streep]);
  }
  const grenzen = bundels.flatMap((bundel) => {
    const met = new Set(bundel.map((streep) => streep.k));
    const x = bundel.reduce((som, streep) => som + streep.x, 0) / bundel.length;
    if (met.size * 2 > groep.length) return [x];
    if (met.size * 2 < groep.length) return [];
    const bezet = groep.some((b, k) => !met.has(k)
      && [...(pagina.noten?.[b] ?? []), ...(pagina.rusten?.[b] ?? [])].some((ding) => Math.abs(ding.x - x) <= ia * 0.8));
    return bezet ? [] : [x];
  });
  return eigen.map((vakken) => {
    if (!vakken.length) return [];
    const bij = (kant, x) => vakken.find((vak) => Math.abs(vak[kant] - x) <= ia * 1.5)?.[kant] ?? Math.round(x);
    return [...grenzen, null].map((grens, i) => ({
      ...vakken[0],
      links: i ? bij('links', grenzen[i - 1]) : vakken[0].links,
      rechts: grens === null ? vakken.at(-1).rechts : bij('rechts', grens),
    }));
  });
}

// Een maat voor een partij die hier niets te spelen heeft: een hele rust, met de sleutel en voortekening van die partij.
function vulMaat(voorbeeld, partij) {
  const maat = structuredClone(voorbeeld);
  delete maat.vak;
  delete maat.maatrust;
  delete maat.verborgen;
  maat.toonsoort = { kwinten: partij.kwinten, modus: 'majeur' };
  maat.sleutels = [{ teken: partij.sleutel.teken, lijn: partij.sleutel.lijn, notenbalk: 1, octaafVerschuiving: 0 }];
  const duur = (maat.maatsoort.teller * 4 * TIKKEN_PER_KWART) / maat.maatsoort.noemer;
  maat.elementen = [{ soort: 'rust', start: 0, duur, stem: 1, notenbalk: 1, heleMaat: true, zekerheid: 0.3 }];
  return maat;
}

// De maatsoort geldt voor alle partijen tegelijk: kiezen op de maten samen (de inhoud van elke partij telt), en dan overnemen.
function kiesSamen(perPartij, grenzen) {
  if (perPartij.length === 1) return kiesMaatsoorten(perPartij[0], grenzen);
  const samen = perPartij[0].map((_, i) => {
    const gevuld = perPartij.map((maten) => maten[i]).filter((maat) => !maat.verborgen && !maat.maatrust
      && !maat.elementen.some((e) => e.heleMaat));
    return { elementen: structuredClone((gevuld.length ? gevuld : [perPartij[0][i]]).flatMap((maat) => maat.elementen)) };
  });
  kiesMaatsoorten(samen, grenzen);
  for (const maten of perPartij) {
    maten.forEach((maat, i) => {
      maat.maatsoort = { ...samen[i].maatsoort };
      const duur = (maat.maatsoort.teller * 4 * TIKKEN_PER_KWART) / maat.maatsoort.noemer;
      for (const e of maat.elementen) if (e.heleMaat) e.duur = duur;
    });
  }
  return undefined;
}

// Noten onder één waardestreep krijgen `balk`: 'begin', 'midden' of 'eind'. Twee noten na elkaar horen bij dezelfde streep als
// de streep van de ene tot de stok van de andere loopt (duren.mjs geeft per noot hoe ver zijn streep loopt).
function zetBalken(elementen, bijElement, ia) {
  let groep = [];
  const sluit = () => {
    if (groep.length >= 2) groep.forEach((e, i) => { e.balk = i === 0 ? 'begin' : i === groep.length - 1 ? 'eind' : 'midden'; });
    groep = [];
  };
  for (const element of elementen) {
    const noot = bijElement.get(element);
    const vorige = groep.length ? bijElement.get(groep.at(-1)) : null;
    const verbonden = noot?.balk && noot.stok && vorige?.balk && vorige.stok
      && vorige.balk.rechts >= noot.stok.x - Math.max(2, ia * 0.2) && noot.balk.links <= vorige.stok.x + Math.max(2, ia * 0.2);
    if (!verbonden) sluit();
    if (noot?.balk && noot.stok) groep.push(element);
  }
  sluit();
}

// De plek van een kop of rust op het blad: linksboven, breedte en hoogte (zoals bij Audiveris). Een rust heeft geen eigen
// hoogte uit rusten.mjs; die krijgt het midden van de balk.
function plekVan(pagina, p, ding, ia, balk) {
  const breedte = ding.links !== undefined ? ding.rechts - ding.links + 1 : Math.round(ia * 1.2);
  const hoogte = Math.round(ia);
  const x = ding.links !== undefined ? ding.links : Math.round(ding.x - breedte / 2);
  const midden = ding.y ?? (balk ? balk.lijnen[0].a + balk.lijnen[0].b * ding.x + 2 * ia : hoogte / 2);
  return { blad: pagina.blad ?? p + 1, x, y: Math.round(midden - hoogte / 2), breedte, hoogte };
}
