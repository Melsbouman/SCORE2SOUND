import { maatLengte } from './duur.mjs';

function herindexeer(maten) {
  maten.forEach((maat, index) => {
    maat.index = index;
  });
}

function maatnummer(maat) {
  return /^\d+$/.test(maat.nummer) ? Number(maat.nummer) : null;
}

function verwijderPlekken(waarde) {
  if (!waarde || typeof waarde !== 'object') return;
  if (Array.isArray(waarde)) {
    waarde.forEach(verwijderPlekken);
    return;
  }
  delete waarde.plek;
  Object.values(waarde).forEach(verwijderPlekken);
}

// Haalt de overbindingen weg die over de grens tussen twee maten lopen: hun partner is na het plakken een andere noot.
function knipBogen(links, rechts) {
  if (links) {
    const lengte = Math.max(0, ...links.elementen.map((element) => element.start + element.duur));
    for (const element of links.elementen) {
      if (element.overbinding?.begin && element.start + element.duur >= lengte) element.overbinding.begin = false;
    }
  }
  for (const element of rechts?.elementen ?? []) {
    if (element.overbinding?.eind && element.start === 0) element.overbinding.eind = false;
  }
}

const isMeermaatsrust = (maat) => maat.verborgen || maat.maatrust > 1;

// Vervangt de inhoud van de maten vanaf doelIndex door die van vanIndex tot en met totIndex, desnoods in een andere partij.
// Er komen geen maten bij: wat voorbij het eind valt, vervalt. Maatsoort, toonsoort en sleutels van het doel blijven staan.
export function plakMaten(partituur, partijId, vanIndex, totIndex, doelIndex, doelPartijId = partijId, bronPartituur = partituur) {
  // Na knippen staat de inhoud alleen nog in de bewaarde partituur.
  const partij = bronPartituur.partijen.find((item) => item.id === partijId);
  const doel = partituur.partijen.find((item) => item.id === doelPartijId);
  if (!partij || !doel
    || !Number.isInteger(vanIndex) || !Number.isInteger(totIndex) || !Number.isInteger(doelIndex)
    || vanIndex < 0 || vanIndex > totIndex || totIndex >= partij.maten.length
    || doelIndex < 0 || doelIndex >= doel.maten.length) {
    throw new Error('Ongeldig bereik om maten te plakken.');
  }

  const kopie = structuredClone(partituur);
  const doelMaten = kopie.partijen.find((item) => item.id === doelPartijId).maten;
  const bron = partij.maten.slice(vanIndex, totIndex + 1).slice(0, doelMaten.length - doelIndex);
  if (doelMaten.slice(doelIndex, doelIndex + bron.length).some(isMeermaatsrust)) {
    throw new Error('Hier staat een meermaatsrust. Plak op gewone maten.');
  }

  bron.forEach((maat, plek) => {
    const nieuw = doelMaten[doelIndex + plek];
    nieuw.elementen = structuredClone(maat.elementen);
    verwijderPlekken(nieuw.elementen);
    for (const element of nieuw.elementen) {
      if (element.soort === 'rust' && element.heleMaat && nieuw.maatsoort) element.duur = maatLengte(nieuw.maatsoort);
    }
    delete nieuw.maatrust;
  });
  const eind = doelIndex + bron.length - 1;
  knipBogen(doelMaten[doelIndex - 1], doelMaten[doelIndex]);
  knipBogen(doelMaten[eind], doelMaten[eind + 1]);
  return kopie;
}

export function voegMaatToe(partituur, maatIndex) {
  const kopie = structuredClone(partituur);
  if (!Number.isInteger(maatIndex) || maatIndex < 0) return kopie;

  for (const partij of kopie.partijen) {
    const positie = partij.maten.findIndex((maat) => maat.index === maatIndex);
    if (positie === -1) continue;
    const vorige = partij.maten[positie];
    const vorigNummer = maatnummer(vorige);
    const nieuwNummer = vorigNummer === null ? maatIndex + 2 : vorigNummer + 1;
    for (const maat of partij.maten.slice(positie + 1)) {
      const nummer = maatnummer(maat);
      if (nummer !== null && nummer >= nieuwNummer) maat.nummer = String(nummer + 1);
    }

    const voorbeeldElement = vorige.elementen.find((element) => (
      element.soort === 'noot' || element.soort === 'rust'
    ));
    const lengte = maatLengte(vorige.maatsoort);
    const rust = {
      soort: 'rust',
      start: 0,
      duur: lengte,
      stem: voorbeeldElement?.stem ?? 1,
      notenbalk: voorbeeldElement?.notenbalk ?? 1,
      heleMaat: true,
      zekerheid: 1,
    };
    const nieuw = structuredClone(vorige);
    nieuw.nummer = String(nieuwNummer);
    nieuw.index = maatIndex + 1;
    nieuw.opmaat = false;
    nieuw.elementen = [rust];
    if ('regelbegin' in nieuw) nieuw.regelbegin = false;
    if ('paginabegin' in nieuw) nieuw.paginabegin = false;
    if ('tempo' in nieuw) nieuw.tempo = null;
    if ('herhaling' in nieuw) nieuw.herhaling = { begin: false, eind: false, keer: 2 };
    delete nieuw.volta;
    delete nieuw.sprong;
    delete nieuw.maatstreep;
    delete nieuw.maatrust;
    delete nieuw.verborgen;

    partij.maten.splice(positie + 1, 0, nieuw);
    herindexeer(partij.maten);
  }
  return kopie;
}

// Voegt een meermaatsrust van `aantal` maten in vóór de maat met maatIndex (alleen in die partij).
export function voegMeermaatsrustIn(partituur, partijId, maatIndex, aantal) {
  const kopie = structuredClone(partituur);
  const partij = kopie.partijen.find((item) => item.id === partijId);
  const positie = partij ? partij.maten.findIndex((maat) => maat.index === maatIndex) : -1;
  if (!partij || positie === -1 || typeof aantal !== 'number' || !Number.isInteger(aantal) || aantal < 1 || aantal > 999) {
    throw new Error('Ongeldige meermaatsrust.');
  }
  const maat = partij.maten[positie];
  const nummer = maatnummer(maat);
  const nieuweMaten = Array.from({ length: aantal }, () => {
    const nieuw = structuredClone(maat);
    nieuw.elementen = [{ soort: 'rust', start: 0, duur: maatLengte(maat.maatsoort), stem: 1, notenbalk: 1, heleMaat: true, zekerheid: 1 }];
    nieuw.ingevoegd = true;
    nieuw.opmaat = false;
    if ('tempo' in nieuw) nieuw.tempo = null;
    if ('herhaling' in nieuw) nieuw.herhaling = { begin: false, eind: false, keer: 2 };
    for (const veld of ['vak', 'volta', 'sprong', 'maatrust', 'verborgen', 'verlorenRust', 'gedruktNummer', 'maatstreep']) delete nieuw[veld];
    if ('regelbegin' in nieuw) nieuw.regelbegin = false;
    if ('paginabegin' in nieuw) nieuw.paginabegin = false;
    return nieuw;
  });
  const [eerste, ...rest] = nieuweMaten;
  if (aantal >= 2) eerste.maatrust = aantal;
  if ('regelbegin' in maat) {
    eerste.regelbegin = maat.regelbegin;
    maat.regelbegin = false;
  }
  if ('paginabegin' in maat) {
    eerste.paginabegin = maat.paginabegin;
    maat.paginabegin = false;
  }
  rest.forEach((verborgen) => {
    verborgen.verborgen = true;
  });
  if (nummer !== null) {
    nieuweMaten.forEach((nieuw, plek) => {
      nieuw.nummer = String(nummer + plek);
    });
    for (const volgende of partij.maten.slice(positie)) {
      const volgendNummer = maatnummer(volgende);
      if (volgendNummer !== null) volgende.nummer = String(volgendNummer + aantal);
    }
  } else {
    nieuweMaten.forEach((nieuw, plek) => {
      nieuw.nummer = String(positie + plek + 1);
    });
  }
  partij.maten.splice(positie, 0, ...nieuweMaten);
  herindexeer(partij.maten);
  return kopie;
}

export function verwijderMaat(partituur, maatIndex) {
  const kopie = structuredClone(partituur);
  if (!Number.isInteger(maatIndex) || maatIndex < 0) return kopie;

  for (const partij of kopie.partijen) {
    const positie = partij.maten.findIndex((maat) => maat.index === maatIndex);
    if (positie === -1) continue;
    const verwijderdNummer = maatnummer(partij.maten[positie]);
    partij.maten.splice(positie, 1);
    if (verwijderdNummer !== null) {
      for (const maat of partij.maten.slice(positie)) {
        const nummer = maatnummer(maat);
        if (nummer !== null && nummer > verwijderdNummer) maat.nummer = String(nummer - 1);
      }
    }
    herindexeer(partij.maten);
  }
  return kopie;
}

export function zetSleutel(partituur, partijId, maatIndex, teken, lijn) {
  const kopie = structuredClone(partituur);
  const partij = kopie.partijen.find((item) => item.id === partijId);
  if (!partij) throw new Error('Onbekende partij.');
  if (!['G', 'F', 'C'].includes(teken)) throw new Error('Onbekend sleutel-teken.');

  const positie = partij.maten.findIndex((maat) => maat.index === maatIndex);
  if (positie === -1) return kopie;
  for (const maat of partij.maten.slice(positie)) {
    maat.sleutels ??= [];
    maat.sleutels[0] = { teken, lijn, notenbalk: 1, octaafVerschuiving: 0 };
  }
  return kopie;
}

// De maatsoort tot de volgende wissel, in alle partijen. Er verdwijnt nooit een noot: wat niet past blijft staan
// (de maatduurcontrole meldt het, herverdelen.mjs kan het verdelen). Alleen een rust over de hele maat krijgt de nieuwe lengte.
export function zetMaatsoort(partituur, maatIndex, teller, noemer, symbool) {
  const kopie = structuredClone(partituur);
  if (!Number.isInteger(maatIndex) || maatIndex < 0
    || !Number.isInteger(teller) || teller <= 0
    || !Number.isInteger(noemer) || noemer <= 0
    || !Number.isInteger(teller * 1920 / noemer)) {
    return kopie;
  }
  const maatsoort = { teller, noemer, ...(symbool ? { symbool } : {}) };
  for (const partij of kopie.partijen) {
    if (!partij.maten[maatIndex]) continue;
    const tot = totDeVolgendeWissel(partij.maten, maatIndex, 'maatsoort');
    for (const maat of partij.maten.slice(maatIndex, tot + 1)) {
      maat.maatsoort = { ...maatsoort };
      const delen = maat.elementen.filter((element) => element.soort === 'noot' || element.soort === 'rust');
      for (const stem of new Set(delen.map((element) => element.stem ?? 1))) {
        const inStem = delen.filter((element) => (element.stem ?? 1) === stem);
        if (inStem.length === 1 && inStem[0].soort === 'rust' && inStem[0].heleMaat) inStem[0].duur = maatLengte(maatsoort);
      }
    }
  }
  return kopie;
}

// De laatste positie vanaf `van` waar dit veld van de maat nog hetzelfde is.
export function totDeVolgendeWissel(maten, van, veld) {
  const oud = JSON.stringify(maten[van]?.[veld] ?? null);
  let tot = van;
  while (tot + 1 < maten.length && JSON.stringify(maten[tot + 1][veld] ?? null) === oud) tot += 1;
  return tot;
}

export function zetHerhaling(partituur, maatIndex, soort, aan) {
  const kopie = structuredClone(partituur);
  if (!['begin', 'eind', 'volta1', 'volta2'].includes(soort)) return kopie;

  for (const partij of kopie.partijen) {
    const maat = partij.maten.find((item) => item.index === maatIndex);
    if (!maat) continue;
    if (soort === 'begin' || soort === 'eind') {
      maat.herhaling ??= { begin: false, eind: false, keer: 2 };
      maat.herhaling[soort] = aan;
      maat.herhaling.keer = 2;
    } else if (aan) {
      maat.volta = { nummers: [soort === 'volta1' ? 1 : 2], begin: true, eind: false };
    } else {
      delete maat.volta;
    }
  }
  return kopie;
}

export function zetToonsoort(partituur, maatIndex, kwinten, modus = 'majeur') {
  if (!Number.isInteger(kwinten) || kwinten < -7 || kwinten > 7) {
    throw new Error('Het aantal kwinten moet tussen -7 en 7 liggen.');
  }
  const kopie = structuredClone(partituur);
  for (let partijIndex = 0; partijIndex < partituur.partijen.length; partijIndex += 1) {
    const origineleMaten = partituur.partijen[partijIndex].maten;
    const nieuweMaten = kopie.partijen[partijIndex].maten;
    let begonnen = false;
    for (let positie = 0; positie < origineleMaten.length; positie += 1) {
      const maat = origineleMaten[positie];
      if (!begonnen) {
        if (maat.index !== maatIndex) continue;
        begonnen = true;
      } else if (JSON.stringify(maat.toonsoort) !== JSON.stringify(origineleMaten[positie - 1].toonsoort)) {
        break;
      }
      nieuweMaten[positie].toonsoort = { kwinten, modus };
    }
  }
  return kopie;
}
