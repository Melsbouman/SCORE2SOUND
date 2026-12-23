import { leesId, zoekElement, maakNoot, maakRust } from './corrigeren.mjs';
import { herstelMaatrust } from './invoeren.mjs';

const articulatiesToegestaan = ['staccato', 'accent', 'tenuto', 'marcato', 'staccatissimo'];

function kopieMetElement(partituur, id) {
  const kopie = structuredClone(partituur);
  const gelezen = leesId(id);
  if (!gelezen) {
    return { kopie, element: null, maat: null, partij: null, maatIndex: -1, elementIndex: -1 };
  }
  const partij = kopie.partijen.find((kandidaat) => kandidaat.id === gelezen.partijId);
  const maat = partij?.maten[gelezen.maatIndex];
  const element = zoekElement(kopie, id);
  return {
    kopie, element, maat, partij, maatIndex: gelezen.maatIndex, elementIndex: gelezen.elementIndex,
  };
}

function gelijkeToonhoogte(eerste, tweede) {
  return eerste.stap === tweede.stap
    && eerste.alter === tweede.alter
    && eerste.octaaf === tweede.octaaf;
}

function volgendeGelijkeNoot(partij, maatIndex, elementIndex, noot) {
  for (let index = elementIndex + 1; index < partij.maten[maatIndex].elementen.length; index += 1) {
    const kandidaat = partij.maten[maatIndex].elementen[index];
    if (kandidaat.soort === 'noot' && kandidaat.stem === noot.stem
      && gelijkeToonhoogte(kandidaat.toonhoogte, noot.toonhoogte)) return kandidaat;
  }
  const volgendeMaat = partij.maten[maatIndex + 1];
  if (!volgendeMaat) return null;
  return volgendeMaat.elementen.find((kandidaat) => (
    kandidaat.soort === 'noot' && kandidaat.stem === noot.stem
    && gelijkeToonhoogte(kandidaat.toonhoogte, noot.toonhoogte)
  )) ?? null;
}

// Hoe vaak een akkoord dezelfde toonhoogte twee keer heeft. Een wijziging die dit verhoogt wordt geweigerd.
export function dubbeleTonen(partituur) {
  let aantal = 0;
  for (const partij of partituur.partijen) {
    for (const maat of partij.maten) {
      const tonen = maat.elementen.filter((item) => item.soort === 'noot' && !item.voorslag)
        .map((item) => `${item.start} ${item.stem} ${item.notenbalk} ${item.toonhoogte.stap} ${item.toonhoogte.alter} ${item.toonhoogte.octaaf}`);
      aantal += tonen.length - new Set(tonen).size;
    }
  }
  return aantal;
}

export function zetFermate(partituur, id, aan) {
  const { kopie, element } = kopieMetElement(partituur, id);
  if (element?.soort !== 'noot' && element?.soort !== 'rust') return kopie;
  element.fermate = Boolean(aan);
  element.zekerheid = 1;
  return kopie;
}

export function zetArticulatie(partituur, id, naam) {
  if (!articulatiesToegestaan.includes(naam)) throw new Error('Onbekende articulatie.');
  const { kopie, element } = kopieMetElement(partituur, id);
  if (element?.soort !== 'noot') return kopie;
  const index = element.articulaties.indexOf(naam);
  if (index === -1) element.articulaties.push(naam);
  else element.articulaties.splice(index, 1);
  element.zekerheid = 1;
  return kopie;
}

export function verschuifOctaaf(partituur, id, richting) {
  const { kopie, element } = kopieMetElement(partituur, id);
  if (element?.soort !== 'noot') return kopie;
  element.toonhoogte.octaaf = Math.max(0, Math.min(8, element.toonhoogte.octaaf + richting));
  element.zekerheid = 1;
  return kopie;
}

export function zetOverbinding(partituur, id, aan) {
  const { kopie, element, partij, maatIndex, elementIndex } = kopieMetElement(partituur, id);
  if (element?.soort !== 'noot') return kopie;
  const volgende = volgendeGelijkeNoot(partij, maatIndex, elementIndex, element);
  if (aan && !volgende) {
    throw new Error('Er is geen noot met dezelfde toonhoogte om mee te verbinden.');
  }
  element.overbinding.begin = Boolean(aan);
  element.zekerheid = 1;
  if (volgende) {
    volgende.overbinding.eind = Boolean(aan);
    volgende.zekerheid = 1;
  }
  return kopie;
}

export function voegNootToe(partituur, id, toonhoogte) {
  return maakNoot(partituur, id, toonhoogte);
}

// Een akkoordnoot verdwijnt; een losse noot wordt een rust die triool, fermate en plek houdt.
export function verwijderElement(partituur, id) {
  if (zoekElement(partituur, id)?.soort !== 'noot') return structuredClone(partituur);
  const { partijId, maatIndex } = leesId(id);
  const kopie = maakRust(partituur, id);
  const maat = kopie.partijen.find((partij) => partij.id === partijId).maten[maatIndex];
  // Een maat met een triool mag niet tot een hele rust samenvallen.
  if (maat.elementen.some((element) => element.tuplet)) return kopie;
  return herstelMaatrust(kopie, partijId, maatIndex);
}

// De legatobogen van een stem als paren [begin, eind] van plekken in de tijdlijn.
function legatoParen(noten) {
  const paren = [];
  let begin = null;
  noten.forEach((noot, plek) => {
    if (noot.legato?.eind && begin !== null) {
      paren.push([begin, plek]);
      begin = null;
    }
    if (noot.legato?.begin) begin = plek;
  });
  return paren;
}

// Legatoboog over de gekozen noten, of van een gekozen noot naar de volgende. Nog eens haalt hem weg.
export function zetLegato(partituur, ids) {
  const kopie = structuredClone(partituur);
  const gekozen = ids.map((id) => ({ gelezen: leesId(id), element: zoekElement(kopie, id) }))
    .filter(({ element }) => element?.soort === 'noot' && !element.voorslag);
  if (gekozen.length === 0) return kopie;
  const { partijId } = gekozen[0].gelezen;
  const { stem } = gekozen[0].element;
  if (gekozen.some((item) => item.gelezen.partijId !== partijId || item.element.stem !== stem)) {
    throw new Error('Een legatoboog blijft binnen één partij en één stem.');
  }
  // Per tijdstip draagt de eerste noot van het akkoord de boog.
  const noten = [];
  const plekVan = new Map();
  for (const maat of kopie.partijen.find((partij) => partij.id === partijId).maten) {
    let vorigeStart = null;
    for (const element of [...maat.elementen].sort((a, b) => a.start - b.start)) {
      if (element.soort !== 'noot' || element.voorslag || element.stem !== stem) continue;
      if (element.start !== vorigeStart) noten.push(element);
      vorigeStart = element.start;
      plekVan.set(element, noten.length - 1);
    }
  }
  const plekken = gekozen.map(({ element }) => plekVan.get(element));
  const van = Math.min(...plekken);
  let tot = Math.max(...plekken);
  const paren = legatoParen(noten);
  const bestaand = van === tot
    ? paren.find(([begin]) => begin === van)
    : paren.find(([begin, eind]) => begin === van && eind === tot);
  if (van === tot && !bestaand) {
    tot += 1;
    if (!noten[tot]) throw new Error('Er is geen volgende noot om de boog naartoe te trekken.');
  }
  // Weg moet de gevraagde boog, of elke boog die de nieuwe zou kruisen.
  const weg = bestaand ? [bestaand] : paren.filter(([begin, eind]) => begin < tot && eind > van);
  for (const [begin, eind] of weg) {
    noten[begin].legato.begin = false;
    noten[eind].legato.eind = false;
    noten[begin].zekerheid = 1;
    noten[eind].zekerheid = 1;
  }
  if (!bestaand) {
    noten[van].legato = { begin: true, eind: Boolean(noten[van].legato?.eind) };
    noten[tot].legato = { begin: Boolean(noten[tot].legato?.begin), eind: true };
    noten[van].zekerheid = 1;
    noten[tot].zekerheid = 1;
  }
  return kopie;
}
