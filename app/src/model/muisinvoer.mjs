// Van een klikplek op de notenbalk naar een nieuwe noot: toonhoogte uit de hoogte, plek in de maat uit de breedte.
import { lengteVan } from './ritme.mjs';
import { schrijfNootMetOverbinding } from './invoeren.mjs';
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
export function alterOpPlek(maat, stap, octaaf, start) {
  const eerder = maat?.elementen.findLast((element) => element.soort === 'noot' && element.start < start
    && element.toonhoogte?.stap === stap && element.toonhoogte.octaaf === octaaf);
  return eerder ? eerder.toonhoogte.alter : alterUitToonsoort(stap, maat?.toonsoort?.kwinten ?? 0);
}

// Een lange rust heeft meerdere beginplekken: om de gekozen duur, over de breedte van de rust verdeeld.
export function startInRust(rust, fractie, duur) {
  const plekken = Math.max(1, Math.ceil(rust.duur / duur));
  const deel = Math.floor(Math.min(0.999, Math.max(0, fractie)) * plekken);
  return rust.start + deel * duur;
}

// Schrijft de noot; `volgende` is de plek waar de invoercursor daarna hoort.
export function zetNootOpKlik(partituur, { partijId, maatIndex, rust, fractie, stappen, duur }) {
  const maat = partituur.partijen.find((partij) => partij.id === partijId)?.maten[maatIndex];
  if (!maat) return null;
  const sleutel = maat.sleutels?.find((item) => (item.notenbalk ?? 1) === 1);
  const toonhoogte = toonhoogteOpHoogte(sleutel, maat.toonsoort?.kwinten ?? 0, stappen);
  if (!toonhoogte) return null;
  const start = startInRust(rust, fractie, duur);
  toonhoogte.alter = alterOpPlek(maat, toonhoogte.stap, toonhoogte.octaaf, start);

  let nieuw = schrijfNootMetOverbinding(partituur, partijId, maatIndex, start, duur, toonhoogte);
  const maten = nieuw.partijen.find((partij) => partij.id === partijId).maten;
  if (maatIndex === maten.length - 1 && start + duur >= lengteVan(maten[maatIndex])) {
    nieuw = voegMaatToe(nieuw, maatIndex);
  }

  const partij = nieuw.partijen.find((item) => item.id === partijId);
  const plekken = partij.maten.flatMap((item, index) => item.elementen.map((element, elementIndex) => ({
    element, maatIndex: index, id: `n-${partijId}-${index}-${elementIndex}`,
  }))).filter(({ element }) => (element.soort === 'noot' || element.soort === 'rust')
    && (element.stem ?? 1) === 1 && (element.notenbalk ?? 1) === 1 && !element.voorslag);
  const geschreven = plekken.find((plek) => plek.maatIndex === maatIndex && plek.element.start === start);
  const na = plekken.find((plek) => plek.maatIndex > maatIndex
    || (plek.maatIndex === maatIndex && plek.element.start >= start + duur));
  return { partituur: nieuw, volgende: (na ?? geschreven)?.id ?? null };
}
