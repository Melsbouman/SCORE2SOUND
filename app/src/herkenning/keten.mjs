// De keten van de eigen herkenning, voor de browser (in een Web Worker) en voor Node: van grijze bladzijden naar een partituur
// als concept, met dezelfde herstelketen als na Audiveris (voor zover die zonder server en tekstherkenning draait).
// Per bladzijde: zwart-wit (met een drempel net onder het papier als er met Otsu geen notenbalken zijn), schaal, notenbalken,
// maten, notenbalklijnen weg, balkkop (sleutel, voortekening, maatsoort), nootkoppen, duren, hulplijnen weg, voortekens, rusten,
// het aantal maten boven een meermaatsrust, de cijfers boven groepen (triolen) en de hokjes (1. en 2. eind). Daarna de opbouw tot het model (opbouw.mjs)
// en de herstelketen: herstelHerkenning, vulRustGaten, herstelTriolen, lege maten vullen, maatduur controleren, foute maten en
// verdachte noten markeren.
import { vingerafdruk } from '../model/vingerafdruk.mjs';
import { zwartWit, otsuDrempel, papierDrempel, verkleinMet, vergrootMet } from './beeld.mjs';
import { meetSchaal } from './schaal.mjs';
import { vindBalken } from './raster.mjs';
import { zetRechtop } from './rechtop.mjs';
import { verwijderLijnen } from './vormen.mjs';
import { vindMaten } from './maten.mjs';
import { leesBalkkoppen } from './kop.mjs';
import { zoekNootkoppen } from './koppen.mjs';
import { zonderSchijnkoppen } from './schijnkoppen.mjs';
import { koppenAanStokken } from './stokkoppen.mjs';
import { bepaalDuren } from './duren.mjs';
import { verwijderHulplijnen } from './hulplijnen.mjs';
import { zoekVoortekens } from './voortekens.mjs';
import { zoekRusten, zonderKoppenOpRusten } from './rusten.mjs';
import { leesMeermaatsAantallen } from './cijfers.mjs';
import { leesTriolen } from './groepcijfers.mjs';
import { zoekHokjes } from './hokjes.mjs';
import { bouwPartituur } from './opbouw.mjs';
import { vindSystemen } from './systemen.mjs';
import { herstelHerkenning } from '../model/herstel.mjs';
import { vulRustGaten } from '../model/rustgaten.mjs';
import { herstelTriolen } from '../model/triolenherstel.mjs';
import { herstelMaatduur } from '../model/maatduurherstel.mjs';
import { markeerVerdachteNoten } from '../model/verdacht.mjs';
import { controleerMaatduur, maatsoortVermoedens } from '../controle/maatduur.mjs';
import { lijktHandschrift, HANDSCHRIFT_TEKST } from './handschrift.mjs';
import { vulLegeMaten, markeerFouteMaten } from '../controle/nabewerken.mjs';

// De lijnafstand (pixels) waarop de herkenning werkt; een blad met meer dan VERKLEIN_VANAF keer zoveel wordt eerst verkleind.
// (Suite Gothique, gescand op 300 dpi met 18,7 pixels per lijnafstand: 234 maten met een verkeerde duur, verkleind 152.)
export const DOEL_LIJNAFSTAND = 12.5;
const VERKLEIN_VANAF = 1.2;
// Een blad met minder pixels per lijnafstand vergroten we juist tot DOEL_LIJNAFSTAND: de maten in de herkenning en de sjablonen
// passen dan beter. (46 stukken: 4514 maten met een verkeerde duur, vergroot 4248; een doel van 15 is slechter.)
const VERGROOT_ONDER = DOEL_LIJNAFSTAND * 0.996;
const VERGROOT_MATEN = [1, 1.05, 0.95, 1.1];
const LENGTE_BEHOUDEN = 0.98;
const balklengte = (raster) => raster.balken.reduce((som, b) => som + b.rechts - b.links, 0);
// Zijn de notenbalklijnen dunner dan dit (pixels), dan lezen we het blad ook met een hogere drempel.
const DUNNE_LIJN = 1.5;

// Eén grijze bladzijde ({ breedte, hoogte, pixels } met 0 = zwart, 255 = wit) herkennen. Geeft alle tussenresultaten (voor de
// opbouw en voor metingen); zonder notenbalken is `raster.balken` leeg.
export function herkenPagina(origineel) {
  let grijs = origineel;
  let zw;
  let schaal;
  let raster;
  const lees = () => {
    zw = zwartWit(grijs);
    schaal = meetSchaal(zw);
    raster = vindBalken(zw, schaal);
    // Dunne of lichtgrijze notenbalklijnen (een digitale pdf op lage resolutie) vallen weg bij de gewone drempel,
    // soms maar op een deel van de balken. Dan telt een lezing met een hogere drempel, als die meer balken vindt.
    if (raster.balken.length && !(schaal?.lijndikte < DUNNE_LIJN)) return;
    const papier = papierDrempel(grijs.pixels);
    // Eerst halverwege (houdt de vormen het scherpst), dan pas vlak onder het papier.
    for (const drempel of [Math.round((otsuDrempel(grijs.pixels) + papier) / 2), papier]) {
      const licht = zwartWit(grijs, { drempel });
      const lichtSchaal = meetSchaal(licht);
      const lichtRaster = vindBalken(licht, lichtSchaal);
      if (lichtRaster.balken.length > raster.balken.length) { zw = licht; schaal = lichtSchaal; raster = lichtRaster; }
    }
  };
  lees();
  // Een scan met een grote lijnafstand (300 dpi of meer) verkleinen we eerst tot ongeveer DOEL_LIJNAFSTAND pixels per
  // lijnafstand: de sjablonen en drempels zijn daarop afgesteld, en op een hoge resolutie zijn de randen van open koppen naar
  // verhouding dun. De plekken (vak, plek) gelden dan voor het verkleinde blad (breedte en hoogte). Niet verder dan dat de
  // notenbalklijnen minstens een pixel dik blijven (dunnere lijnen worden na het middelen te lichtgrijs), en vindt het
  // verkleinde blad minder notenbalken, dan blijft het origineel.
  if (schaal && raster.balken.length && schaal.lijnafstand > DOEL_LIJNAFSTAND * VERKLEIN_VANAF) {
    const factor = Math.min(schaal.lijnafstand / DOEL_LIJNAFSTAND, schaal.lijndikte ?? 0);
    if (factor > VERKLEIN_VANAF) {
      const eerst = { zw, schaal, raster };
      grijs = verkleinMet(origineel, factor);
      lees();
      if (!schaal || raster.balken.length < eerst.raster.balken.length) {
        grijs = origineel;
        ({ zw, schaal, raster } = eerst);
      }
    }
  }
  // Een klein blad vergroten. Vinden we daarna minder notenbalk (alle balklengtes samen), dan proberen we een iets andere maat:
  // dunne lijnen vallen na het vergroten soms net verkeerd op de pixels. Lukt geen enkele maat, dan blijft het zoals het was.
  // (Een blad dat net verkleind is, blijft zoals het is.)
  if (grijs === origineel && schaal && raster.balken.length && schaal.lijnafstand < VERGROOT_ONDER) {
    const eerst = { zw, schaal, raster };
    const nodig = LENGTE_BEHOUDEN * balklengte(raster);
    const gelukt = VERGROOT_MATEN.some((maat) => {
      const factor = (maat * DOEL_LIJNAFSTAND) / eerst.schaal.lijnafstand;
      grijs = vergrootMet(origineel, factor);
      lees();
      return schaal && balklengte(raster) >= nodig * factor;
    });
    if (!gelukt) { grijs = origineel; ({ zw, schaal, raster } = eerst); }
  }
  const leeg = { breedte: grijs.breedte, hoogte: grijs.hoogte, schaal, raster, maten: [], balkkoppen: [], noten: [], voortekens: [], rusten: [], aantallen: [], triolen: [], hokjes: [] };
  if (!schaal || !raster.balken.length) return leeg;
  const kaal = verwijderLijnen(zw, raster, schaal);
  const maten = vindMaten(zw, raster, schaal);
  const balkkoppen = leesBalkkoppen(kaal, raster, schaal, { zw, strepen: maten.map((maat) => maat.strepen) });
  const gevonden = zonderKoppenOpRusten(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal, { balkkoppen, zw }));
  const aangevuld = koppenAanStokken(gevonden, kaal, zw, raster, schaal, { strepen: maten.map((maat) => maat.strepen), balkkoppen });
  const koppen = zonderSchijnkoppen(aangevuld, kaal, zw, raster, schaal, { strepen: maten.map((m) => m.strepen), balkkoppen });
  const noten = bepaalDuren(kaal, raster, schaal, koppen);
  // Voortekens op het beeld zonder hulplijnen: een kruis dat een hulplijn raakt, is dan een losse vorm.
  const zonderHulplijnen = verwijderHulplijnen(kaal, raster, schaal, koppen);
  const voortekens = zoekVoortekens(zonderHulplijnen, raster, schaal, { koppen: noten, balkkoppen });
  const rusten = zoekRusten(kaal, raster, schaal, { koppen, strepen: maten.map((maat) => maat.strepen), balkkoppen, voortekens, noten });
  const aantallen = leesMeermaatsAantallen(kaal, raster, schaal, rusten);
  const triolen = leesTriolen(kaal, raster, schaal, noten);
  const hokjes = zoekHokjes(kaal, raster, schaal);
  return { breedte: grijs.breedte, hoogte: grijs.hoogte, schaal, raster, maten, balkkoppen, noten, voortekens, rusten, aantallen, triolen, hokjes, systemen: vindSystemen(zw, raster, schaal, maten) };
}

// Een melding over de herkenning zelf (zoals de server die geeft).
const herkenMelding = (tekst) => ({ soort: 'herkenning', ernst: 'waarschuwing', partij: null, maat: null, tekst });

function fout(tekst, code) {
  const uit = new Error(tekst);
  uit.code = code;
  return uit;
}

// De meldingen worden niet met het project bewaard; de maat onthoudt daarom zelf dat de scan er iets bij had.
function markeerNakijken(partituur, meldingen) {
  for (const melding of meldingen) {
    const maat = partituur.partijen.find((p) => p.id === melding.partij)?.maten.find((m) => m.index === melding.maat);
    if (maat) maat.nakijken = vingerafdruk(maat);
  }
}

// De herkende bladzijden (uitkomsten van herkenPagina met `blad`, in volgorde) als partituur, met de herstelketen erachter.
// opties: { titel, overgeslagen: [{ blad, reden }] } (bladzijden die al eerder wegvielen). Geeft { partituur, meldingen,
// bladenZonderBalken }. Zijn er nergens notenbalken, dan een fout met code 'geen-notenbalken'.
export function bouwUitPaginas(paginas, { titel = '', overgeslagen = [] } = {}) {
  // (In meldingen de bladzijde uit het bestand, niet het doorgenummerde blad.)
  const bladenZonderBalken = paginas.filter((pagina) => !pagina.raster?.balken?.length).map((pagina) => pagina.herkomst?.pagina ?? pagina.blad);
  const metBalken = paginas.filter((pagina) => pagina.raster?.balken?.length);
  if (!metBalken.length) throw fout('Op deze bladzijden zijn geen notenbalken gevonden.', 'geen-notenbalken');
  let partituur = bouwPartituur(metBalken, { titel, metLezing: true });
  partituur = {
    ...partituur,
    bron: { herkenning: 'browser', bladen: metBalken.map((pagina) => ({ nummer: pagina.blad, breedte: pagina.breedte, hoogte: pagina.hoogte, herkomst: pagina.herkomst })) },
  };
  partituur = herstelHerkenning(partituur);
  const rustGaten = vulRustGaten(partituur);
  const triolen = herstelTriolen(rustGaten.partituur);
  const maatduren = herstelMaatduur(triolen.partituur);
  partituur = vulLegeMaten(maatduren.partituur);
  const maatMeldingen = [...controleerMaatduur(partituur), ...maatsoortVermoedens(partituur)];
  partituur = markeerVerdachteNoten(markeerFouteMaten(partituur, maatMeldingen));
  const meldingen = [
    ...overgeslagen.map(({ blad }) => herkenMelding(`Pagina ${blad} is overgeslagen: daar kon de app geen muziek lezen.`)),
    ...bladenZonderBalken.map((blad) => herkenMelding(`Op pagina ${blad} zijn geen notenbalken gevonden.`)),
    ...metBalken.filter((pagina) => pagina.handschrift).map(({ blad }) => herkenMelding(`Pagina ${blad} ${HANDSCHRIFT_TEKST}`)),
    ...(rustGaten.meldingen ?? []),
    ...(triolen.meldingen ?? []),
    ...maatduren.meldingen,
    ...maatMeldingen,
  ];
  return { partituur, meldingen, bladenZonderBalken };
}

// Bladzijde voor bladzijde herkennen, voor Node en de browser: een blad rechtop zetten, zo nodig in tweeën, en herkennen.
// Gaat een blad in tweeën, dan schuiven de bladnummers daarna (`blad`, ook in `vak.blad` en `plek.blad`) een op; `herkomst.pagina`
// blijft de bladzijde uit het bestand. Een deel waar de herkenning op vastloopt, komt in `overgeslagen`.
export function maakHerkenner() {
  const paginas = [];
  const overgeslagen = [];
  let opschuiving = 0;
  const herken = (grijs, pagina) => {
    let delen;
    try {
      delen = zetRechtop(grijs);
    } catch {
      delen = [grijs];
    }
    delen.forEach((deel, j) => {
      const blad = pagina + opschuiving + j;
      const herkomst = { pagina, draai: deel.herkomst?.draai ?? 0, helft: deel.herkomst?.helft ?? null };
      try {
        const gelezen = herkenPagina(deel);
        paginas.push({ ...gelezen, handschrift: lijktHandschrift(deel, gelezen), blad, herkomst });
      } catch {
        overgeslagen.push({ blad: pagina, reden: 'fout' });
      }
    });
    opschuiving += delen.length - 1;
  };
  return { paginas, overgeslagen, herken };
}

// Grijze bladzijden (in volgorde, met `blad`) herkennen en als partituur opbouwen. Een bladzijde waar de herkenning op vastloopt,
// wordt overgeslagen. opties: { titel, voortgang({ fase: 'blad' | 'opbouw', blad, van }) }.
export function herkenPartituur(grijzen, { titel = '', voortgang = () => {} } = {}) {
  const { paginas, overgeslagen, herken } = maakHerkenner();
  grijzen.forEach((grijs, i) => {
    voortgang({ fase: 'blad', blad: i + 1, van: grijzen.length });
    herken(grijs, grijs.blad ?? i + 1);
  });
  voortgang({ fase: 'opbouw', blad: grijzen.length, van: grijzen.length });
  return bouwUitPaginas(paginas, { titel, overgeslagen });
}
