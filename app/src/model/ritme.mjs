// Gedeelde regels voor bewerkingen die de maat precies vol en schrijfbaar moeten houden.
import { maatLengte } from './duur.mjs';

// Notenwaarden van heel tot en met vierenzestigste.
export const BASISDUREN = [1920, 960, 480, 240, 120, 60, 30];

export const foutTriool = 'Deze noot past niet in de triool.';

// Een duur is buiten een triool te noteren als een waarde met hoogstens twee punten.
export function isSchrijfbaar(duur) {
  return BASISDUREN.some((basis) => duur === basis || duur * 2 === basis * 3 || duur * 4 === basis * 7);
}

// Verdeelt een stuk van de maat in rustwaarden die op hun tel beginnen; null als dat niet kan.
export function rustDuren(start, duur) {
  if (duur <= 0) return [];
  const past = (basis, waarde) => (waarde === basis || waarde * 2 === basis * 3) && start % (basis / 2) === 0;
  if (BASISDUREN.some((basis) => past(basis, duur))) return [duur];

  const delen = [];
  let positie = start;
  let rest = duur;
  while (rest > 0) {
    const waarde = BASISDUREN
      .flatMap((basis) => [[basis * 3 / 2, basis * 2], [basis, basis]])
      .find(([lengte, raster]) => lengte <= rest && positie % raster === 0)?.[0];
    if (!waarde) return isSchrijfbaar(duur) ? [duur] : null;
    delen.push(waarde);
    positie += waarde;
    rest -= waarde;
  }
  return delen;
}

export function rustElement(start, duur, stem = 1, notenbalk = 1, tuplet = null) {
  return {
    soort: 'rust', start, duur, stem, notenbalk, heleMaat: false, zekerheid: 1,
    ...(tuplet ? { tuplet: { ...tuplet, begin: false, eind: false } } : {}),
  };
}

// Noten en rusten die tijd innemen; versieringsnoten en aanwijzingen niet.
export function neemtTijd(element) {
  return (element.soort === 'noot' || element.soort === 'rust') && !element.voorslag;
}

// De tijdlijn van een stem: per begin een groep (akkoord) elementen.
export function tijdlijn(maat, stem) {
  const perStart = new Map();
  for (const element of maat.elementen) {
    if (!neemtTijd(element) || element.stem !== stem) continue;
    const plek = perStart.get(element.start)
      ?? { start: element.start, einde: element.start, elementen: [] };
    plek.elementen.push(element);
    plek.einde = Math.max(plek.einde, element.start + element.duur);
    perStart.set(element.start, plek);
  }
  return [...perStart.values()].sort((a, b) => a.start - b.start);
}

// De antimetrische groepen (triolen) van een stem.
export function tupletGroepen(maat, stem) {
  const groepen = [];
  let open = null;
  for (const plek of tijdlijn(maat, stem)) {
    const tuplet = plek.elementen.find((element) => element.tuplet)?.tuplet;
    if (!tuplet) {
      open = null;
      continue;
    }
    if (!open || tuplet.begin) {
      open = { aantal: tuplet.aantal, normaal: tuplet.normaal, start: plek.start, einde: plek.einde, plekken: [] };
      groepen.push(open);
    }
    open.plekken.push(plek);
    open.einde = Math.max(open.einde, plek.einde);
    if (tuplet.eind) open = null;
  }
  return groepen;
}

// Zet begin op de eerste en eind op de laatste plek van een triool.
export function zetTupletVlaggen(plekken) {
  plekken.forEach((plek, index) => {
    for (const element of plek.elementen) {
      element.tuplet = { ...element.tuplet, begin: index === 0, eind: index === plekken.length - 1 };
    }
  });
}

export function maatEinde(maat) {
  return maat.elementen.filter(neemtTijd)
    .reduce((einde, element) => Math.max(einde, element.start + element.duur), 0);
}

// Haalt een maat uit een (meermaats)rust voordat er noten in komen.
export function ontMaatrust(partij, maatIndex) {
  let eerste = maatIndex;
  while (eerste > 0 && partij.maten[eerste]?.verborgen) eerste -= 1;
  const maat = partij.maten[eerste];
  if (!maat?.maatrust) return;
  const aantal = typeof maat.maatrust === 'number' ? maat.maatrust : 1;
  delete maat.maatrust;
  for (let index = eerste + 1; index < eerste + aantal; index += 1) {
    if (partij.maten[index]) delete partij.maten[index].verborgen;
  }
}

const zelfdeToon = (a, b) => a.stem === b.stem && a.toonhoogte?.stap === b.toonhoogte?.stap
  && a.toonhoogte?.alter === b.toonhoogte?.alter && a.toonhoogte?.octaaf === b.toonhoogte?.octaaf;

// Sluit de tweede noot (in maat maatB) direct op de eerste (in maat maatA) aan?
function sluitAan(partij, a, maatA, b, maatB) {
  if (!zelfdeToon(a, b)) return false;
  if (maatA === maatB) return a.start + a.duur === b.start;
  return maatB === maatA + 1 && b.start === 0 && a.start + a.duur === maatEinde(partij.maten[maatA]);
}

function notenMetMaat(partij, van, tot) {
  const noten = [];
  for (let index = Math.max(0, van); index <= Math.min(partij.maten.length - 1, tot); index += 1) {
    for (const noot of partij.maten[index].elementen) {
      if (noot.soort === 'noot' && !noot.voorslag) noten.push({ noot, maat: index });
    }
  }
  return noten;
}

// De kloppende overbindingen rond de maten die gaan veranderen (vastleggen voor de bewerking).
export function bindingen(partij, van, tot) {
  const noten = notenMetMaat(partij, van - 2, tot + 2);
  const paren = [];
  for (const { noot, maat } of noten) {
    if (!noot.overbinding?.begin) continue;
    const doel = noten.find((ander) => ander.noot.overbinding?.eind
      && sluitAan(partij, noot, maat, ander.noot, ander.maat));
    if (doel) paren.push([noot, doel.noot]);
  }
  return paren;
}

// Ruimt na de bewerking de overbindingen op die niet meer aansluiten; wat al los stond blijft zo.
export function herstelBindingen(partij, paren, van, tot) {
  const noten = notenMetMaat(partij, van - 2, tot + 2);
  const maatVan = new Map(noten.map(({ noot, maat }) => [noot, maat]));
  const sluit = (a, b) => maatVan.has(a) && maatVan.has(b)
    && sluitAan(partij, a, maatVan.get(a), b, maatVan.get(b));

  // Eerst bepalen wat nog klopt: in een akkoord kan een noot meer dan een binding hebben.
  const heel = paren.filter(([eerste, tweede]) => sluit(eerste, tweede));
  for (const [eerste, tweede] of paren) {
    if (sluit(eerste, tweede) || !maatVan.has(eerste) || maatVan.has(tweede)) continue;
    // Slokte de eerste noot de tweede op, dan loopt de binding door naar de derde.
    let volgende = tweede;
    while (volgende) {
      volgende = paren.find(([van1]) => van1 === volgende)?.[1];
      if (volgende && sluit(eerste, volgende)) {
        heel.push([eerste, volgende]);
        break;
      }
    }
  }

  for (const [eerste, tweede] of paren) {
    if (maatVan.has(eerste) && !heel.some(([van1]) => van1 === eerste)) {
      eerste.overbinding = { ...eerste.overbinding, begin: false };
    }
    if (maatVan.has(tweede) && !heel.some(([, naar]) => naar === tweede)) {
      tweede.overbinding = { ...tweede.overbinding, eind: false };
    }
  }
  for (const [eerste, tweede] of heel) {
    eerste.overbinding = { ...eerste.overbinding, begin: true };
    tweede.overbinding = { ...tweede.overbinding, eind: true };
  }
}

// Haalt overbindingen zonder tegenpool weg uit maten met geplakte noten.
export function schoonBindingen(partij, van, tot) {
  const noten = notenMetMaat(partij, van - 1, tot + 1);
  for (const { noot, maat } of noten) {
    if (maat < van || maat > tot || !noot.overbinding) continue;
    const heeftVervolg = noten.some((ander) => ander.noot.overbinding?.eind
      && sluitAan(partij, noot, maat, ander.noot, ander.maat));
    const heeftVoorganger = noten.some((ander) => ander.noot.overbinding?.begin
      && sluitAan(partij, ander.noot, ander.maat, noot, maat));
    noot.overbinding = {
      begin: noot.overbinding.begin && heeftVervolg,
      eind: noot.overbinding.eind && heeftVoorganger,
    };
  }
}

export function lengteVan(maat) {
  return maatLengte(maat.maatsoort);
}
