// Duur van een noot of rust wijzigen zonder dat de maat scheef gaat.
import {
  BASISDUREN, bindingen, herstelBindingen, isSchrijfbaar, lengteVan, maatEinde, neemtTijd,
  ontMaatrust, rustDuren, rustElement, schoonBindingen, tijdlijn, tupletGroepen, zetTupletVlaggen,
} from './ritme.mjs';

// Keuzes:
// - korter: er komt een rust achter. Is de maat te lang, dan schuift eerst de rest naar voren.
// - langer: de noten en rusten erna leveren tijd in. Is de maat te kort, dan schuiven ze eerst op.
// - past een noot niet in de maat, dan loopt hij met een overbinding door in de volgende;
//   een rust wordt dan niet langer dan tot de maatstreep.
// - in een triool is de gevraagde duur de genoteerde waarde; kan dat niet, dan verandert er niets.

// Haalt [van, tot) vrij in een stem. Wat half overblijft wordt korter. Geeft false als dat niet kan.
function maakVrij(maat, stem, van, tot) {
  const weg = new Set();
  const nieuw = [];
  const vulRust = (start, duur, notenbalk) => {
    const delen = rustDuren(start, duur);
    if (!delen) return false;
    let positie = start;
    for (const deel of delen) {
      nieuw.push(rustElement(positie, deel, stem, notenbalk));
      positie += deel;
    }
    return true;
  };

  // Een triool die maar half geraakt wordt, lost als geheel op in rusten.
  for (const groep of tupletGroepen(maat, stem)) {
    if (groep.start >= tot || groep.einde <= tot || groep.start < van) continue;
    const notenbalk = groep.plekken[0].elementen[0].notenbalk;
    for (const element of maat.elementen) {
      if (element.stem === stem && element.start >= groep.start && element.start < groep.einde
        && element.soort !== 'aanwijzing') weg.add(element);
    }
    if (!vulRust(tot, groep.einde - tot, notenbalk)) return false;
  }

  for (const plek of tijdlijn(maat, stem)) {
    if (plek.start < van || plek.start >= tot || plek.elementen.some((element) => weg.has(element))) continue;
    if (plek.einde <= tot) {
      for (const element of maat.elementen) {
        if (element.stem === stem && element.start === plek.start && element.soort !== 'aanwijzing') weg.add(element);
      }
      continue;
    }
    const over = plek.einde - tot;
    const [eerste] = plek.elementen;
    if (eerste.soort === 'rust') {
      for (const element of plek.elementen) weg.add(element);
      if (!vulRust(tot, over, eerste.notenbalk)) return false;
      continue;
    }
    const duur = isSchrijfbaar(over) ? over
      : [...BASISDUREN].flatMap((basis) => [basis * 3 / 2, basis]).find((waarde) => waarde <= over);
    if (!duur || !vulRust(tot, over - duur, eerste.notenbalk)) return false;
    for (const element of maat.elementen) {
      if (element.stem === stem && element.start === plek.start && element.soort !== 'aanwijzing') {
        if (!element.voorslag) element.duur = duur;
        element.start = plek.einde - duur;
      }
    }
  }

  maat.elementen = maat.elementen.filter((element) => !weg.has(element)).concat(nieuw);
  return true;
}

function sorteer(maat) {
  maat.elementen.sort((a, b) => a.start - b.start);
}

function verschuifNa(maat, stem, vanaf, afstand) {
  for (const element of maat.elementen) {
    if (element.stem === stem && element.soort !== 'aanwijzing' && element.start >= vanaf) {
      element.start += afstand;
    }
  }
}

function plekVan(maat, element) {
  return maat.elementen.filter((ander) => ander === element
    || (element.soort === 'noot' && ander.soort === 'noot' && neemtTijd(ander)
      && ander.start === element.start && ander.stem === element.stem));
}

// Wijzigt de duur binnen een triool. Geeft de werkelijke duur buiten de triool terug als die verdwijnt.
function inTriool(maat, element, duur, groep) {
  const werkelijk = duur * groep.normaal / groep.aantal;
  const noten = plekVan(maat, element);
  const oud = Math.max(...noten.map((noot) => noot.duur));
  const span = groep.einde - groep.start;
  const stem = element.stem;

  if (element.start === groep.start && duur >= span) {
    // De gevraagde waarde beslaat de hele triool: de triool wordt een gewone noot of rust.
    if (!isSchrijfbaar(span)) return null;
    const weg = new Set(groep.plekken.flatMap((plek) => plek.elementen));
    for (const noot of noten) weg.delete(noot);
    maat.elementen = maat.elementen.filter((ander) => !weg.has(ander)
      && !(ander.voorslag && ander.stem === stem && ander.start > groep.start && ander.start < groep.einde));
    for (const noot of noten) {
      noot.duur = span;
      delete noot.tuplet;
    }
    return { gewoon: true };
  }

  if (groep.aantal !== 3 || groep.normaal !== 2 || !BASISDUREN.includes(duur)
    || !Number.isInteger(werkelijk) || element.start + werkelijk > groep.einde) return null;
  if (werkelijk === oud) return { gewoon: false };

  // Vult een gat in de triool met rusten die op hun plaats in de groep beginnen.
  const rusten = (start, lengte) => {
    let positie = (start - groep.start) * 3 / 2;
    let rest = lengte * 3 / 2;
    const uit = [];
    while (rest > 0) {
      const waarde = BASISDUREN.find((basis) => basis <= rest && positie % basis === 0);
      if (!waarde) return null;
      uit.push(rustElement(groep.start + positie * 2 / 3, waarde * 2 / 3, stem, element.notenbalk, element.tuplet));
      positie += waarde;
      rest -= waarde;
    }
    return uit;
  };

  const einde = element.start + werkelijk;
  const weg = new Set();
  let nieuw = [];
  if (werkelijk < oud) {
    nieuw = rusten(einde, oud - werkelijk);
  } else {
    for (const plek of groep.plekken) {
      if (plek.start <= element.start || plek.start >= einde) continue;
      for (const ander of plek.elementen) weg.add(ander);
      if (plek.einde > einde) nieuw = rusten(einde, plek.einde - einde);
    }
  }
  if (!nieuw) return null;
  for (const noot of noten) noot.duur = werkelijk;
  maat.elementen = maat.elementen.filter((ander) => !weg.has(ander)).concat(nieuw);
  sorteer(maat);
  const bijgewerkt = tijdlijn(maat, stem)
    .filter((plek) => plek.start >= groep.start && plek.start < groep.einde);
  zetTupletVlaggen(bijgewerkt);
  return { gewoon: false };
}

// Past de duur aan in de (gekopieerde) partij. Geeft false als de bewerking niet kan,
// en de doorgebonden noten met hun laatste maat als de noot over de maatstreep loopt.
function pasDuur(partij, maatIndex, element, gevraagd) {
  const maat = partij.maten[maatIndex];
  const lengte = lengteVan(maat);
  let duur = gevraagd;

  const groep = element.tuplet && tupletGroepen(maat, element.stem)
    .find((kandidaat) => kandidaat.plekken.some((plek) => plek.elementen.includes(element)));
  if (groep) {
    const uitkomst = inTriool(maat, element, duur, groep);
    if (!uitkomst) return false;
    if (!uitkomst.gewoon) return true;
  }

  const noten = plekVan(maat, element);
  const oud = Math.max(...noten.map((noot) => noot.duur));
  const heleRust = element.soort === 'rust' && duur === lengte && element.start === 0;
  if (!isSchrijfbaar(duur) && !heleRust) return false;

  const stem = element.stem;
  const start = element.start;
  const oudEinde = start + oud;
  const stemEinde = Math.max(...tijdlijn(maat, stem).map((plek) => plek.einde));
  const korteMaat = !maat.opmaat && maatEinde(maat) < lengte;
  const zetPlek = (waarde) => {
    for (const noot of noten) {
      noot.duur = waarde;
      if (noot.soort === 'rust') noot.heleMaat = !isSchrijfbaar(waarde);
    }
  };

  if (duur <= oud) {
    const vrij = oud - duur;
    const schuif = stemEinde > lengte ? Math.min(vrij, stemEinde - lengte) : 0;
    const delen = rustDuren(start + duur, vrij - schuif);
    if (!delen) return false;
    zetPlek(duur);
    if (schuif > 0) verschuifNa(maat, stem, oudEinde, -schuif);
    let positie = start + duur;
    for (const deel of delen) {
      maat.elementen.push(rustElement(positie, deel, stem, element.notenbalk));
      positie += deel;
    }
    sorteer(maat);
    return true;
  }

  // Een maat die al te lang is, mag niet verder groeien.
  const grens = Math.max(lengte, stemEinde);
  let eind = start + duur;
  let overloop = 0;
  if (eind > grens) {
    if (element.soort === 'rust') {
      duur = grens - start;
      if (duur <= oud || (!isSchrijfbaar(duur) && !(start === 0 && duur === lengte))) return false;
    } else {
      if (stemEinde > lengte) return false;
      overloop = eind - grens;
      duur = grens - start;
    }
    eind = grens;
  }

  if (korteMaat) {
    const schuif = Math.max(0, Math.min(eind - oudEinde, lengte - stemEinde));
    if (schuif > 0) verschuifNa(maat, stem, oudEinde, schuif);
  }
  if (!maakVrij(maat, stem, start + 1, eind)) return false;

  if (!overloop) {
    zetPlek(duur);
    sorteer(maat);
    return true;
  }
  const laatste = bindDoor(partij, maatIndex, noten, duur, overloop);
  return laatste === null ? false : { noten, laatste };
}

// Verdeelt een te lange noot (of akkoord) over deze en de volgende maten, met overbindingen.
function bindDoor(partij, maatIndex, noten, inMaat, overloop) {
  const { stem, start, notenbalk } = noten[0];
  const delen = [];
  const verdeel = (index, begin, lengte) => {
    const waarden = isSchrijfbaar(lengte) ? [lengte] : rustDuren(begin, lengte);
    if (!waarden) return false;
    let positie = begin;
    for (const duur of waarden) {
      delen.push({ index, start: positie, duur });
      positie += duur;
    }
    return true;
  };

  if (inMaat > 0 && !verdeel(maatIndex, start, inMaat)) return null;
  let rest = overloop;
  for (let index = maatIndex + 1; rest > 0; index += 1) {
    const maat = partij.maten[index];
    if (!maat || maat.verborgen || typeof maat.maatrust === 'number') return null;
    const lengte = lengteVan(maat);
    if (maatEinde(maat) > lengte) return null;
    const deel = Math.min(rest, lengte);
    ontMaatrust(partij, index);
    const nieuweStem = tijdlijn(maat, stem).length === 0;
    if (!maakVrij(maat, stem, 0, deel) || !verdeel(index, 0, deel)) return null;
    // Had de stem hier nog niets, dan vullen rusten de maat van die stem.
    if (nieuweStem && deel < lengte) {
      const delenRust = rustDuren(deel, lengte - deel);
      if (!delenRust) return null;
      let positie = deel;
      for (const duur of delenRust) {
        maat.elementen.push(rustElement(positie, duur, stem, notenbalk));
        positie += duur;
      }
    }
    rest -= deel;
  }

  const uit = noten.map((noot) => noot.overbinding?.begin ?? false);
  const [eerste] = delen;
  noten.forEach((noot, nootIndex) => {
    const sjabloon = structuredClone(noot);
    delen.forEach((deel, deelIndex) => {
      const doel = deelIndex === 0 ? noot : structuredClone(sjabloon);
      doel.start = deel.start;
      doel.duur = deel.duur;
      doel.zekerheid = 1;
      doel.overbinding = {
        begin: deelIndex < delen.length - 1 || uit[nootIndex],
        eind: deelIndex === 0 ? (sjabloon.overbinding?.eind ?? false) : true,
      };
      if (deel === eerste) return;
      doel.notenbalk = notenbalk;
      doel.versiering = null;
      doel.articulaties = [];
      delete doel.teksten;
      delete doel.plek;
      delete doel.fermate;
      delete doel.balk;
      partij.maten[deel.index].elementen.push(doel);
    });
  });
  for (const { index } of delen) sorteer(partij.maten[index]);
  return delen.at(-1).index;
}

export function wijzigDuur(partituur, plaats, duur) {
  const { partijId, maatIndex, elementIndex } = plaats;
  const kopie = structuredClone(partituur);
  const partij = kopie.partijen.find((kandidaat) => kandidaat.id === partijId);
  const maat = partij.maten[maatIndex];
  const element = maat.elementen[elementIndex];
  if (!neemtTijd(element) || !(duur > 0) || maat.verborgen
    || (typeof maat.maatrust === 'number' && maat.maatrust > 1)) return kopie;

  if (element.duur === duur && !element.tuplet
    && plekVan(maat, element).every((noot) => noot.duur === duur)) {
    element.zekerheid = 1;
    return kopie;
  }

  const paren = bindingen(partij, maatIndex, maatIndex);
  const uitkomst = pasDuur(partij, maatIndex, element, duur);
  if (!uitkomst) return structuredClone(partituur);
  element.zekerheid = 1;
  delete partij.maten[maatIndex].maatrust;
  // De binding van de doorgebonden noot zelf loopt nu vanaf haar laatste stuk verder.
  const over = paren.filter(([eerste]) => !uitkomst.noten?.includes(eerste));
  herstelBindingen(partij, over, maatIndex, maatIndex + 8);
  if (uitkomst.noten) schoonBindingen(partij, maatIndex, uitkomst.laatste);
  return kopie;
}
