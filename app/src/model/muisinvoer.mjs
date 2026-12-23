// Van een klikplek op de notenbalk naar een nieuwe noot of akkoordtoon: toonhoogte uit de hoogte, plek in de maat uit de breedte.
import { lengteVan } from './ritme.mjs';
import { schrijfNootMetOverbinding, voegAkkoordNootToe } from './invoeren.mjs';
import { voegMaatToe } from './maten-bewerken.mjs';

const STAPPEN = 'CDEFGAB';
const REFERENTIE = { G: ['G', 4], F: ['F', 3], C: ['C', 4] };
const KRUISEN = 'FCGDAEB';

// stappen: halve lijnafstanden boven de onderste lijn van de balk (negatief is eronder).
export function toonhoogteOpHoogte(sleutel, kwinten, stappen) {
  const referentie = REFERENTIE[sleutel?.teken];
  if (!referentie) return null;
  const [naam, octaaf] = referentie;
  const onderste = (octaaf + (sleutel.octaafVerschuiving ?? 0)) * 7 + STAPPEN.indexOf(naam)
    - 2 * (sleutel.lijn - 1);
  const plek = onderste + stappen;
  const stap = STAPPEN[((plek % 7) + 7) % 7];
  return { stap, alter: alterUitToonsoort(stap, kwinten), octaaf: Math.floor(plek / 7) };
}

function alterUitToonsoort(stap, kwinten) {
  if (kwinten > 0) return KRUISEN.indexOf(stap) < kwinten ? 1 : 0;
  return 6 - KRUISEN.indexOf(stap) < -kwinten ? -1 : 0;
}

// Het voorteken dat op deze plek geldt: dat van de laatste gelijke noot eerder in de maat, anders dat van de toonsoort.
export function alterOpPlek(maat, stap, octaaf, start, notenbalk = 1) {
  const eerder = maat?.elementen.findLast((element) => element.soort === 'noot' && element.start < start
    && (element.notenbalk ?? 1) === notenbalk && element.toonhoogte?.stap === stap && element.toonhoogte.octaaf === octaaf);
  return eerder ? eerder.toonhoogte.alter : alterUitToonsoort(stap, maat?.toonsoort?.kwinten ?? 0);
}

// Een lange rust heeft meerdere beginplekken: om de gekozen duur, over de breedte van de rust verdeeld.
export function startInRust(rust, fractie, duur) {
  const plekken = Math.max(1, Math.ceil(rust.duur / duur));
  const deel = Math.floor(Math.min(0.999, Math.max(0, fractie)) * plekken);
  return rust.start + deel * duur;
}

// Schrijft de noot; `volgende` is de plek waar de invoercursor daarna hoort.
// `doel` is de aangeklikte rust of noot; een klik op een noot van dezelfde duur maakt een akkoord.
export function zetNootOpKlik(partituur, { partijId, maatIndex, doel, fractie, stappen, duur }) {
  const maten0 = partituur.partijen.find((partij) => partij.id === partijId)?.maten;
  const maat = maten0?.[maatIndex];
  if (!maat) return null;
  const stem = doel.stem ?? 1;
  const notenbalk = doel.notenbalk ?? 1;
  const sleutel = maten0.slice(0, maatIndex + 1).flatMap((item) => item.sleutels ?? [])
    .findLast((item) => (item.notenbalk ?? 1) === notenbalk);
  const toonhoogte = toonhoogteOpHoogte(sleutel, maat.toonsoort?.kwinten ?? 0, stappen);
  if (!toonhoogte) return null;
  const opNoot = doel.soort === 'noot';
  const start = opNoot ? doel.start : startInRust(doel, fractie, duur);
  toonhoogte.alter = alterOpPlek(maat, toonhoogte.stap, toonhoogte.octaaf, start, notenbalk);
  const plek = { stem, notenbalk };

  // Wat er op de noot genoteerd staat; in een triool klinkt die korter.
  const genoteerd = doel.tuplet ? doel.duur * doel.tuplet.aantal / doel.tuplet.normaal : doel.duur;
  let nieuw;
  let lengte = duur;
  if (opNoot && genoteerd === duur) {
    const staatEr = maat.elementen.some((element) => element.soort === 'noot' && element.start === start
      && (element.stem ?? 1) === stem && (element.notenbalk ?? 1) === notenbalk
      && element.toonhoogte.stap === toonhoogte.stap && element.toonhoogte.octaaf === toonhoogte.octaaf);
    if (staatEr) return null;
    nieuw = voegAkkoordNootToe(partituur, partijId, maatIndex, start, toonhoogte, plek);
    lengte = doel.duur;
  } else {
    nieuw = schrijfNootMetOverbinding(partituur, partijId, maatIndex, start, duur, toonhoogte, plek);
  }
  const maten = nieuw.partijen.find((partij) => partij.id === partijId).maten;
  if (maatIndex === maten.length - 1 && start + lengte >= lengteVan(maten[maatIndex])) {
    nieuw = voegMaatToe(nieuw, maatIndex);
  }

  const partij = nieuw.partijen.find((item) => item.id === partijId);
  const plekken = partij.maten.flatMap((item, index) => item.elementen.map((element, elementIndex) => ({
    element, maatIndex: index, id: `n-${partijId}-${index}-${elementIndex}`,
  }))).filter(({ element }) => (element.soort === 'noot' || element.soort === 'rust')
    && (element.stem ?? 1) === stem && (element.notenbalk ?? 1) === notenbalk
    && !element.voorslag && !element.akkoord);
  const geschreven = plekken.find((plek) => plek.maatIndex === maatIndex && plek.element.start === start);
  const na = plekken.find((plek) => plek.maatIndex > maatIndex
    || (plek.maatIndex === maatIndex && plek.element.start >= start + lengte));
  return { partituur: nieuw, volgende: (na ?? geschreven)?.id ?? null };
}
