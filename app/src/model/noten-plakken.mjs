// Een reeks noten kiezen, kopiëren, knippen en plakken. Op de plakplek wordt dezelfde klinkende duur vervangen,
// zodat de maten precies vol blijven.
import { herstelMaatrust } from './invoeren.mjs';
import {
  bindingen, herstelBindingen, isSchrijfbaar, lengteVan, neemtTijd, ontMaatrust, rustDuren, rustElement,
  schoonBindingen, tijdlijn, tupletGroepen,
} from './ritme.mjs';

const nietPassend = 'De noten passen niet op deze plek. Kies een andere beginnoot.';

function leesId(id) {
  const delen = String(id).split('-');
  const elementIndex = Number(delen.pop());
  const maatIndex = Number(delen.pop());
  return { partijId: delen.slice(1).join('-'), maatIndex, elementIndex };
}

function plaatsVan(partituur, id) {
  const { partijId, maatIndex, elementIndex } = leesId(id);
  const partij = partituur?.partijen.find((kandidaat) => kandidaat.id === partijId);
  const element = partij?.maten[maatIndex]?.elementen[elementIndex];
  return element && neemtTijd(element) ? { partij, partijId, maatIndex, element } : null;
}

const eerder = (a, b) => a.maatIndex - b.maatIndex || a.element.start - b.element.start;

// Van de eerste tot en met de laatste gekozen noot, in de partij, stem en balk van de eerste; een triool telt heel.
function reeks(partituur, ids) {
  const plaatsen = ids.map((id) => plaatsVan(partituur, id)).filter(Boolean);
  if (!plaatsen.length) return null;
  const { partij, partijId, element: { stem, notenbalk } } = plaatsen[0];
  const zelfde = plaatsen.filter((plaats) => plaats.partijId === partijId
    && plaats.element.stem === stem && plaats.element.notenbalk === notenbalk).sort(eerder);
  const eerste = zelfde[0];
  const laatste = zelfde.at(-1);
  const plekken = [];
  for (let maatIndex = eerste.maatIndex; maatIndex <= laatste.maatIndex; maatIndex += 1) {
    const maat = partij.maten[maatIndex];
    const groepen = tupletGroepen(maat, stem);
    const heel = (start) => groepen.find((groep) => start >= groep.start && start < groep.einde);
    let van = maatIndex === eerste.maatIndex ? eerste.element.start : 0;
    let tot = maatIndex === laatste.maatIndex ? laatste.element.start + 1 : Infinity;
    van = heel(van)?.start ?? van;
    tot = heel(tot - 1)?.einde ?? tot;
    for (const plek of tijdlijn(maat, stem)) {
      if (plek.start < van || plek.start >= tot || plek.elementen[0].notenbalk !== notenbalk) continue;
      plekken.push({ maatIndex, ...plek });
    }
  }
  return { partij, partijId, stem, notenbalk, plekken };
}

// De id's van alles van de ankernoot tot en met de andere noot; null als die niet in dezelfde partij en stem staan.
export function bereikIds(partituur, ankerId, id) {
  const anker = plaatsVan(partituur, ankerId);
  const ander = plaatsVan(partituur, id);
  if (!anker || !ander || anker.partijId !== ander.partijId
    || anker.element.stem !== ander.element.stem || anker.element.notenbalk !== ander.element.notenbalk) return null;
  const { partij, partijId, plekken } = reeks(partituur, [ankerId, id]);
  return plekken.flatMap(({ maatIndex, elementen }) => elementen
    .map((element) => `n-${partijId}-${maatIndex}-${partij.maten[maatIndex].elementen.indexOf(element)}`));
}

export function kopieerNoten(partituur, ids) {
  const gekozen = reeks(partituur, ids);
  if (!gekozen) return null;
  const delen = gekozen.plekken.map((plek) => ({
    duur: plek.einde - plek.start,
    elementen: plek.elementen.map((element) => {
      const kopie = structuredClone(element);
      delete kopie.plek;
      delete kopie.balk;
      return kopie;
    }),
  }));
  // Een boog die maar half meekomt, hoort niet op de plakplek.
  let open = 0;
  let half = false;
  for (const element of delen.flatMap((deel) => deel.elementen)) {
    if (element.legato?.begin) open += 1;
    if (element.legato?.eind) open -= 1;
    if (open < 0) half = true;
  }
  if (half || open) {
    for (const deel of delen) for (const element of deel.elementen) {
      if (element.legato) element.legato = { begin: false, eind: false };
    }
  }
  return { delen };
}

// Verdeelt de duren over de maten vanaf de plakplek; een noot over de maatstreep wordt een overgebonden noot.
function verdeel(partij, maatIndex, start, delen) {
  const stukken = [];
  let index = maatIndex;
  let positie = start;
  for (const deel of delen) {
    let rest = deel.duur;
    const lengtes = [];
    while (rest > 0) {
      if (!partij.maten[index]) throw new Error('De noten passen niet meer in het stuk.');
      const ruimte = lengteVan(partij.maten[index]) - positie;
      if (ruimte <= 0) {
        index += 1;
        positie = 0;
        continue;
      }
      const stuk = Math.min(rest, ruimte);
      const triool = deel.elementen[0].tuplet;
      if (triool && stuk < rest) throw new Error(nietPassend);
      const waarden = triool || (stuk === deel.duur && isSchrijfbaar(stuk)) ? [stuk] : rustDuren(positie, stuk);
      if (!waarden) throw new Error(nietPassend);
      for (const duur of waarden) {
        lengtes.push({ maatIndex: index, start: positie, duur });
        positie += duur;
      }
      rest -= stuk;
    }
    lengtes.forEach((lengte, nummer) => stukken.push({
      ...lengte, elementen: deel.elementen, eerste: nummer === 0, laatste: nummer === lengtes.length - 1,
    }));
  }
  return stukken;
}

function maakElement(bron, stuk, stem, notenbalk) {
  const element = structuredClone(bron);
  Object.assign(element, { start: stuk.start, duur: stuk.duur, stem, notenbalk, zekerheid: 1 });
  if (element.soort === 'rust') element.heleMaat = false;
  else if (!stuk.eerste || !stuk.laatste) {
    element.overbinding = {
      begin: stuk.laatste ? Boolean(bron.overbinding?.begin) : true,
      eind: stuk.eerste ? Boolean(bron.overbinding?.eind) : true,
    };
    // Versiering en aanzet horen bij het eerste stuk, niet bij de overgebonden rest.
    if (!stuk.eerste) Object.assign(element, { articulaties: [], versiering: null });
  }
  return element;
}

function rusten(van, tot, stem, notenbalk) {
  const delen = rustDuren(van, tot - van);
  if (!delen) throw new Error(nietPassend);
  let start = van;
  return delen.map((duur) => {
    const rust = rustElement(start, duur, stem, notenbalk);
    start += duur;
    return rust;
  });
}

function vervang(partituur, partijId, maatIndex, start, stem, notenbalk, delen) {
  const nieuw = structuredClone(partituur);
  const partij = nieuw.partijen.find((kandidaat) => kandidaat.id === partijId);
  const stukken = verdeel(partij, maatIndex, start, delen);
  const laatsteMaat = stukken.at(-1).maatIndex;
  const paren = bindingen(partij, maatIndex, laatsteMaat);
  for (let index = maatIndex; index <= laatsteMaat; index += 1) {
    const hier = stukken.filter((stuk) => stuk.maatIndex === index);
    if (!hier.length) continue;
    const maat = partij.maten[index];
    const van = hier[0].start;
    const tot = hier.at(-1).start + hier.at(-1).duur;
    let links = van;
    let rechts = tot;
    for (const groep of tupletGroepen(maat, stem)) {
      if (groep.start < tot && groep.einde > van) {
        links = Math.min(links, groep.start);
        rechts = Math.max(rechts, groep.einde);
      }
    }
    const raakt = tijdlijn(maat, stem).filter((plek) => plek.elementen[0].notenbalk === notenbalk
      && plek.start < rechts && plek.einde > links);
    links = Math.min(links, ...raakt.map((plek) => plek.start));
    rechts = Math.max(rechts, ...raakt.map((plek) => plek.einde));
    const weg = new Set(raakt.flatMap((plek) => plek.elementen));
    const geplakt = hier.flatMap((stuk) => stuk.elementen
      .filter((element) => stuk.eerste || !element.voorslag)
      .map((element) => maakElement(element, stuk, stem, notenbalk)));
    maat.elementen = maat.elementen
      .filter((element) => !weg.has(element) && !(element.voorslag && element.stem === stem
        && element.notenbalk === notenbalk && element.start >= links && element.start < rechts))
      .concat(rusten(links, van, stem, notenbalk), geplakt, rusten(tot, rechts, stem, notenbalk))
      .sort((a, b) => a.start - b.start || a.stem - b.stem);
    ontMaatrust(partij, index);
  }
  herstelBindingen(partij, paren, maatIndex, laatsteMaat);
  schoonBindingen(partij, maatIndex, laatsteMaat);
  return nieuw;
}

// Plakt vanaf de plek van de doelnoot; geeft de nieuwe partituur.
export function plakNoten(partituur, doelId, klembord) {
  const doel = plaatsVan(partituur, doelId);
  if (!doel || !klembord?.delen.length) return partituur;
  const { partijId, maatIndex, element: { start, stem, notenbalk } } = doel;
  return vervang(partituur, partijId, maatIndex, start, stem, notenbalk, klembord.delen);
}

// Kopieert de reeks en zet er rusten voor in de plaats.
export function knipNoten(partituur, ids) {
  const gekozen = reeks(partituur, ids);
  if (!gekozen) return null;
  const klembord = kopieerNoten(partituur, ids);
  const { partij, partijId, stem, notenbalk, plekken } = gekozen;
  let nieuw = partituur;
  for (const maatIndex of new Set(plekken.map((plek) => plek.maatIndex))) {
    const hier = plekken.filter((plek) => plek.maatIndex === maatIndex);
    const van = hier[0].start;
    const tot = Math.min(hier.at(-1).einde, lengteVan(partij.maten[maatIndex]));
    const stil = rusten(van, tot, stem, notenbalk)
      .map((rust) => ({ duur: rust.duur, elementen: [rust] }));
    nieuw = vervang(nieuw, partijId, maatIndex, van, stem, notenbalk, stil);
    if (stem === 1 && notenbalk === 1) nieuw = herstelMaatrust(nieuw, partijId, maatIndex);
  }
  return { partituur: nieuw, klembord };
}
