import {
  BASISDUREN, bindingen, foutTriool, herstelBindingen, isSchrijfbaar, lengteVan, neemtTijd,
  ontMaatrust, rustDuren, rustElement, tijdlijn, tupletGroepen, zetTupletVlaggen,
} from './ritme.mjs';

const nietPassend = 'De noot past niet in de maat.';

export function herstelMaatrust(partituur, partijId, maatIndex) {
  const nieuw = structuredClone(partituur);
  const maat = nieuw.partijen.find((kandidaat) => kandidaat.id === partijId)?.maten[maatIndex];
  if (!maat || !maat.elementen.every((element) => element.stem === 1 && element.soort === 'rust')) {
    return nieuw;
  }

  const maatduur = maat.maatsoort.teller * 480 * 4 / maat.maatsoort.noemer;
  maat.elementen = [rustElement(0, maatduur)];
  maat.elementen[0].heleMaat = true;
  maat.maatrust = true;
  return nieuw;
}

// Rusten op [van, tot), in de triool als die meegegeven is.
function rusten(van, tot, groep, tuplet, stem, notenbalk) {
  let delen = [];
  if (groep) {
    let positie = (van - groep.start) * 3 / 2;
    let rest = (tot - van) * 3 / 2;
    while (rest > 0) {
      const waarde = BASISDUREN.find((basis) => basis <= rest && positie % basis === 0);
      if (!waarde) throw new Error(foutTriool);
      delen.push(waarde * 2 / 3);
      positie += waarde;
      rest -= waarde;
    }
  } else {
    delen = rustDuren(van, tot - van);
    if (!delen) throw new Error(nietPassend);
  }
  let start = van;
  return delen.map((duur) => {
    const rust = rustElement(start, duur, stem, notenbalk, groep ? tuplet : null);
    start += duur;
    return rust;
  });
}

// `plek` kiest stem en balk; zonder opgave de eerste stem op de bovenste balk.
export function schrijfNoot(partituur, partijId, maatIndex, start, duur, toonhoogte, plek = {}) {
  const { stem = 1, notenbalk = 1 } = plek;
  const partij = partituur.partijen.find((kandidaat) => kandidaat.id === partijId);
  const maat = partij?.maten[maatIndex];
  if (!maat) return structuredClone(partituur);

  const maatduur = lengteVan(maat);
  if (start < 0 || start >= maatduur) throw new Error('De noot past niet in de maat.');

  // In een triool is de gevraagde duur de genoteerde waarde, tenzij die de hele triool vervangt.
  const groep = tupletGroepen(maat, stem).find((kandidaat) => start >= kandidaat.start && start < kandidaat.einde);
  const inTriool = groep && !(start === groep.start && duur >= groep.einde - groep.start);
  const werkelijk = inTriool ? duur * 2 / 3 : duur;
  if (inTriool && (groep.aantal !== 3 || groep.normaal !== 2 || !BASISDUREN.includes(duur)
    || !Number.isInteger(werkelijk) || start + werkelijk > groep.einde
    || !groep.plekken.some((tel) => tel.start === start))) throw new Error(foutTriool);

  const einde = start + werkelijk;
  if (einde > maatduur) throw new Error('De noot past niet in de maat.');

  const nieuw = structuredClone(partituur);
  const nieuwePartij = nieuw.partijen.find((kandidaat) => kandidaat.id === partijId);
  const nieuweMaat = nieuwePartij.maten[maatIndex];
  const paren = bindingen(nieuwePartij, maatIndex, maatIndex);

  // Wat weg moet: alles wat de nieuwe noot raakt, plus de hele triool die van buiten half geraakt wordt.
  let van = start;
  let tot = einde;
  if (!inTriool) {
    for (const geraakt of tupletGroepen(nieuweMaat, stem)) {
      if (geraakt.start < einde && geraakt.einde > start) {
        van = Math.min(van, geraakt.start);
        tot = Math.max(tot, geraakt.einde);
      }
    }
  }
  const raakt = tijdlijn(nieuweMaat, stem).filter((tel) => tel.elementen[0].notenbalk === notenbalk
    && tel.start < tot && tel.einde > van);
  const weg = new Set(raakt.flatMap((tel) => tel.elementen));
  const links = Math.min(start, ...raakt.map((tel) => tel.start));
  const rechts = Math.max(einde, ...raakt.map((tel) => tel.einde));
  const tuplet = inTriool ? groep.plekken[0].elementen[0].tuplet : null;
  const opvulling = [
    ...rusten(links, start, inTriool ? groep : null, tuplet, stem, notenbalk),
    ...rusten(einde, rechts, inTriool ? groep : null, tuplet, stem, notenbalk),
  ];

  const noot = {
    soort: 'noot', start, duur: werkelijk, stem, notenbalk,
    toonhoogte, akkoord: false,
    overbinding: { begin: false, eind: false }, articulaties: [],
    legato: { begin: false, eind: false }, versiering: null, zekerheid: 1,
    ...(inTriool ? { tuplet: { ...tuplet } } : {}),
  };
  nieuweMaat.elementen = nieuweMaat.elementen.filter((element) => !weg.has(element)
    && !(element.voorslag && element.stem === stem && element.notenbalk === notenbalk
      && element.start > start && element.start < rechts))
    .concat(opvulling, noot);
  nieuweMaat.elementen.sort((a, b) => a.start - b.start);
  if (inTriool) {
    zetTupletVlaggen(tijdlijn(nieuweMaat, stem)
      .filter((tel) => tel.start >= groep.start && tel.start < groep.einde));
  }
  ontMaatrust(nieuwePartij, maatIndex);
  herstelBindingen(nieuwePartij, paren, maatIndex, maatIndex);
  return nieuw;
}

export function voegAkkoordNootToe(partituur, partijId, maatIndex, start, toonhoogte, plek = {}) {
  const { stem = 1, notenbalk = 1 } = plek;
  const maat = partituur.partijen
    .find((kandidaat) => kandidaat.id === partijId)?.maten[maatIndex];
  const noot = maat?.elementen.find((element) => (
    element.soort === 'noot' && neemtTijd(element) && element.stem === stem
      && element.notenbalk === notenbalk && element.start === start
  ));
  if (!noot) throw new Error('Er staat geen noot op deze plek.');

  const bestaatAl = maat.elementen.some((element) => (
    element.soort === 'noot' && neemtTijd(element) && element.stem === stem
    && element.notenbalk === notenbalk && element.start === start
    && element.toonhoogte.stap === toonhoogte.stap
    && element.toonhoogte.alter === toonhoogte.alter
    && element.toonhoogte.octaaf === toonhoogte.octaaf
  ));
  if (bestaatAl) throw new Error('Deze toonhoogte staat al in het akkoord.');

  const nieuw = structuredClone(partituur);
  const nieuweMaat = nieuw.partijen
    .find((kandidaat) => kandidaat.id === partijId).maten[maatIndex];
  const nieuweNoot = structuredClone(noot);
  nieuweNoot.toonhoogte = structuredClone(toonhoogte);
  nieuweNoot.akkoord = true;
  nieuweNoot.overbinding = { begin: false, eind: false };
  nieuweMaat.elementen.push(nieuweNoot);
  nieuweMaat.elementen.sort((a, b) => a.start - b.start);
  return nieuw;
}

export function schrijfNootMetOverbinding(
  partituur, partijId, maatIndex, start, duur, toonhoogte, plek = {},
) {
  const { stem = 1, notenbalk = 1 } = plek;
  const partij = partituur.partijen.find((kandidaat) => kandidaat.id === partijId);
  if (!partij?.maten[maatIndex]) {
    return schrijfNoot(partituur, partijId, maatIndex, start, duur, toonhoogte, plek);
  }
  if (start + duur <= lengteVan(partij.maten[maatIndex])) {
    return schrijfNoot(partituur, partijId, maatIndex, start, duur, toonhoogte, plek);
  }

  // De noot in schrijfbare stukken per maat.
  const delen = [];
  let index = maatIndex;
  let positie = start;
  let rest = duur;
  while (rest > 0) {
    const maat = partij.maten[index];
    if (!maat) throw new Error('Geen maat meer om in door te schrijven.');
    const deel = Math.min(rest, lengteVan(maat) - positie);
    if (deel > 0) {
      const lengtes = isSchrijfbaar(deel) ? [deel] : rustDuren(positie, deel);
      if (!lengtes) throw new Error(nietPassend);
      for (const lengte of lengtes) {
        delen.push({ index, start: positie, duur: lengte });
        positie += lengte;
      }
      rest -= deel;
    }
    index += 1;
    positie = 0;
  }

  let nieuw = partituur;
  for (const deel of delen) {
    nieuw = schrijfNoot(nieuw, partijId, deel.index, deel.start, deel.duur, toonhoogte, plek);
  }
  const maten = nieuw.partijen.find((kandidaat) => kandidaat.id === partijId).maten;
  delen.forEach((deel, nummer) => {
    const noot = maten[deel.index].elementen.find((element) => (
      element.soort === 'noot' && neemtTijd(element) && element.stem === stem
        && element.notenbalk === notenbalk && element.start === deel.start
    ));
    if (noot.duur !== deel.duur) throw new Error(foutTriool);
    noot.overbinding = { begin: nummer < delen.length - 1, eind: nummer > 0 };
  });
  return nieuw;
}
