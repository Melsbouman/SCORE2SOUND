import { vingerafdruk } from './vingerafdruk.mjs';
import { wijzigDuur } from './duurwijzigen.mjs';
import {
  BASISDUREN, bindingen, herstelBindingen, isSchrijfbaar, lengteVan, maatEinde, neemtTijd,
  ontMaatrust, rustDuren, rustElement, schoonBindingen,
} from './ritme.mjs';
export function leesId(id) {
  const delen = id.split('-');
  if (delen[0] !== 'n' || delen.length < 4) return null;
  const elementIndex = Number(delen.pop());
  const maatIndex = Number(delen.pop());
  const partijId = delen.slice(1).join('-');
  if (!partijId || !Number.isInteger(maatIndex) || !Number.isInteger(elementIndex)) return null;
  return { partijId, maatIndex, elementIndex };
}

function zoekPlaats(partituur, id) {
  const gelezen = leesId(id);
  if (!gelezen) return null;
  const partij = partituur.partijen.find((kandidaat) => kandidaat.id === gelezen.partijId);
  const maat = partij?.maten[gelezen.maatIndex];
  const element = maat?.elementen[gelezen.elementIndex];
  if (!element) return null;
  return { ...gelezen, maat, element };
}

export function zoekElement(partituur, id) {
  return zoekPlaats(partituur, id)?.element ?? null;
}

export function onzekereElementen(partituur) {
  const ids = [];
  const aantalMaten = Math.max(0, ...partituur.partijen.map((partij) => partij.maten.length));
  for (let maatIndex = 0; maatIndex < aantalMaten; maatIndex += 1) {
    for (const partij of partituur.partijen) {
      const maat = partij.maten[maatIndex];
      // Een verborgen maat (achter een meermaatsrust) staat niet in de weergave; de eerste maat van de rust draagt de twijfel.
      if (!maat || maat.verborgen) continue;
      maat.elementen.forEach((element, elementIndex) => {
        if ((element.soort === 'noot'|| element.soort === 'rust') && element.zekerheid < 0.8) {
          ids.push(`n-${partij.id}-${maatIndex}-${elementIndex}`);
        }
      });
    }
  }
  return ids;
}

const toonafstanden = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function toonnummer(noot) {
  const toonhoogte = noot.toonhoogte;
  if (!toonhoogte || !(toonhoogte.stap in toonafstanden)) return null;
  return (toonhoogte.octaaf + 1) * 12 + toonafstanden[toonhoogte.stap] + toonhoogte.alter;
}

export function verwijderValseTweedeStemmen(partituur) {
  const nieuw = structuredClone(partituur);
  const meldingen = [];

  for (const partij of nieuw.partijen) {
    const noten = partij.maten.flatMap((maat, maatIndex) => maat.elementen
      .filter((element) => element.soort === 'noot')
      .map((noot) => ({ noot, maatIndex })));
    const eersteStem = noten.filter(({ noot }) => noot.stem === 1);
    const extraStemmen = [...new Set(noten.map(({ noot }) => noot.stem).filter((stem) => stem !== 1))];

    for (const stem of extraStemmen) {
      const extraNoten = noten.filter(({ noot }) => noot.stem === stem);
      const bijnaGelijk = extraNoten.length > 0 && extraNoten.every(({ noot, maatIndex }) => {
        const nummer = toonnummer(noot);
        return nummer !== null && eersteStem.some(({ noot: eerste, maatIndex: eersteMaatIndex }) => {
          const eersteNummer = toonnummer(eerste);
          return eersteMaatIndex === maatIndex && eerste.start === noot.start && eerste.notenbalk === noot.notenbalk
            && eersteNummer !== null && Math.abs(eersteNummer - nummer) <= 2;
        });
      });
      if (extraNoten.length <= 2 || bijnaGelijk) {
        for (const maat of partij.maten) {
          maat.elementen = maat.elementen.filter((element) => (
            element.stem !== stem || (element.soort !== 'noot' && element.soort !== 'rust')
          ));
        }
        continue;
      }

      meldingen.push({
        soort: 'herkenning',
        ernst: 'waarschuwing',
        partij: partij.id,
        maat: null,
        tekst: `${partij.naam || partij.id} bevat mogelijk een tweede stem. Controleer of die op het blad staat.`,
      });
    }
  }

  return { partituur: nieuw, meldingen };
}

function kopieMetPlaats(partituur, id) {
  const kopie = structuredClone(partituur);
  return { kopie, plaats: zoekPlaats(kopie, id) };
}

// Overgebonden noten zijn een toon: ze veranderen samen van toonhoogte, zoals in MuseScore.
function zetKetting(partij, noot, toonhoogte) {
  const paren = bindingen(partij, 0, partij.maten.length - 1);
  const keten = new Set([noot]);
  for (const eerste of keten) {
    for (const [a, b] of paren) {
      if (a === eerste) keten.add(b);
      if (b === eerste) keten.add(a);
    }
  }
  for (const lid of keten) lid.toonhoogte = { ...toonhoogte };
}

const partijVan = (partituur, id) => partituur.partijen.find((partij) => id.startsWith(`n-${partij.id}-`));

export function verschuif(partituur, id, stappen) {
  const { kopie, plaats } = kopieMetPlaats(partituur, id);
  if (!plaats || plaats.element.soort !== 'noot') return kopie;
  const letters = 'CDEFGAB';
  let positie = letters.indexOf(plaats.element.toonhoogte.stap);
  let octaaf = plaats.element.toonhoogte.octaaf;
  const richting = Math.sign(stappen);
  for (let stap = 0; stap < Math.abs(stappen); stap += 1) {
    positie += richting;
    if (positie === letters.length) {
      positie = 0;
      octaaf += 1;
    } else if (positie === -1) {
      positie = letters.length - 1;
      octaaf -= 1;
    }
  }
  zetKetting(partijVan(kopie, id), plaats.element, { stap: letters[positie], alter: 0, octaaf });
  plaats.element.zekerheid = 1;
  return kopie;
}

export function zetAlter(partituur, id, alter) {
  const { kopie, plaats } = kopieMetPlaats(partituur, id);
  if (!plaats || plaats.element.soort !== 'noot') return kopie;
  zetKetting(partijVan(kopie, id), plaats.element, { ...plaats.element.toonhoogte, alter });
  plaats.element.zekerheid = 1;
  return kopie;
}

export function zetDuur(partituur, id, duur) {
  const plaats = zoekPlaats(partituur, id);
  return plaats ? wijzigDuur(partituur, plaats, duur) : structuredClone(partituur);
}

// Wat een noot of rust houdt als de een de ander vervangt.
function behoud(element) {
  return {
    ...(element.tuplet ? { tuplet: { ...element.tuplet } } : {}),
    ...(element.fermate ? { fermate: structuredClone(element.fermate) } : {}),
    ...(element.plek ? { plek: element.plek } : {}),
  };
}

// De andere noten van het akkoord; een versieringsnoot hoort daar niet bij.
function akkoordGenoten(maat, noot) {
  return maat.elementen.filter((kandidaat) => kandidaat !== noot && kandidaat.soort === 'noot'
    && !kandidaat.voorslag && kandidaat.start === noot.start && kandidaat.stem === noot.stem);
}

export function maakRust(partituur, id) {
  const { kopie, plaats } = kopieMetPlaats(partituur, id);
  if (!plaats || plaats.element.soort !== 'noot') return kopie;
  const { element, maat, elementIndex, maatIndex } = plaats;
  const partij = kopie.partijen.find((kandidaat) => kandidaat.id === plaats.partijId);
  const paren = bindingen(partij, maatIndex, maatIndex);
  const andereNoten = akkoordGenoten(maat, element);
  if (element.voorslag) {
    maat.elementen.splice(elementIndex, 1);
  } else if (andereNoten.length > 0) {
    maat.elementen.splice(elementIndex, 1);
    if (!andereNoten.some((noot) => noot.akkoord === false)) andereNoten[0].akkoord = false;
  } else {
    maat.elementen[elementIndex] = {
      soort: 'rust', start: element.start, duur: element.duur, stem: element.stem,
      notenbalk: element.notenbalk, heleMaat: false, zekerheid: 1, ...behoud(element),
    };
  }
  herstelBindingen(partij, paren, maatIndex, maatIndex);
  return kopie;
}

export function maakNoot(partituur, id, toonhoogte) {
  const { kopie, plaats } = kopieMetPlaats(partituur, id);
  if (!plaats || plaats.element.soort !== 'rust') return kopie;
  const { element } = plaats;
  ontMaatrust(kopie.partijen.find((kandidaat) => kandidaat.id === plaats.partijId), plaats.maatIndex);
  plaats.maat.elementen[plaats.elementIndex] = {
    soort: 'noot', start: element.start, duur: element.duur, stem: element.stem,
    notenbalk: element.notenbalk, toonhoogte, akkoord: false,
    overbinding: { begin: false, eind: false }, articulaties: [],
    legato: { begin: false, eind: false }, versiering: null, zekerheid: 1,
    ...behoud(element),
  };
  return kopie;
}

export function keurGoed(partituur, id) {
  const { kopie, plaats } = kopieMetPlaats(partituur, id);
  if (plaats) plaats.element.zekerheid = 1;
  return kopie;
}
export function keurMaatGoed(partituur, partijId, maatIndex) {
  const kopie = structuredClone(partituur);
  const partij = kopie.partijen.find((item) => item.id === partijId);
  const maat = partij?.maten.find((item) => item.index === maatIndex);

  if (maat) {
    for (const element of maat.elementen) {
      if (element.soort === 'noot' || element.soort === 'rust') element.zekerheid = 1;
    }
    // Onthoud wat is goedgekeurd: verandert de maat later, dan telt de controle hem weer mee (controle/twijfelmaten.mjs).
    maat.goedgekeurd = vingerafdruk(maat);
  }

  return kopie;
}

// Zet de inhoud van een maat over. In een andere maatsoort kan alleen een lege maat.
function plakMaat(partij, naarIndex, bron) {
  const maat = partij.maten[naarIndex];
  const elementen = structuredClone(bron.elementen);
  const leeg = elementen.length === 1 && elementen[0].soort === 'rust' && elementen[0].heleMaat;
  if (lengteVan(maat) !== lengteVan(bron)) {
    if (!leeg) return false;
    elementen[0].duur = lengteVan(maat);
  }
  if (!leeg) ontMaatrust(partij, naarIndex);
  maat.elementen = elementen;
  return true;
}

export function kopieerMaat(partituur, partijId, vanIndex, naarIndex) {
  const partij = partituur.partijen.find((kandidaat) => kandidaat.id === partijId);
  const vanMaat = partij?.maten[vanIndex];
  if (!vanMaat || !partij.maten[naarIndex]) return partituur;

  const nieuw = structuredClone(partituur);
  const doel = nieuw.partijen.find((kandidaat) => kandidaat.id === partijId);
  const paren = bindingen(doel, naarIndex, naarIndex);
  if (!plakMaat(doel, naarIndex, vanMaat)) return partituur;
  herstelBindingen(doel, paren, naarIndex, naarIndex);
  schoonBindingen(doel, naarIndex, naarIndex);
  return nieuw;
}

export function suggestieToonhoogte(partituur, id) {
  if (!leesId(id)) return null;

  const partij = partituur.partijen.find((kandidaat) => id.startsWith(`n-${kandidaat.id}-`));
  if (!partij) return null;

  const plaats = id.slice(`n-${partij.id}-`.length).match(/^(\d+)-(\d+)$/);
  if (!plaats) return null;

  const maatIndex = Number(plaats[1]);
  const elementIndex = Number(plaats[2]);
  const doel = partij.maten[maatIndex]?.elementen[elementIndex];
  if (doel?.soort !== 'noot') return null;

  const noten = partij.maten.flatMap((maat) => maat.elementen.filter((element) => element.soort === 'noot'));
  const index = noten.indexOf(doel);
  if (index < 0) return null;

  for (let i = index - 1; i >= 0; i -= 1) {
    if (noten[i].zekerheid >= 0.8) return structuredClone(noten[i].toonhoogte);
  }
  for (let i = index + 1; i < noten.length; i += 1) {
    if (noten[i].zekerheid >= 0.8) return structuredClone(noten[i].toonhoogte);
  }
  return null;
}

export function zetToonhoogte(partituur, id, toonhoogte) {
  const { kopie } = kopieMetPlaats(partituur, id);
  const element = zoekElement(kopie, id);
  if (element?.soort === 'noot') {
    zetKetting(partijVan(kopie, id), element, toonhoogte);
    element.zekerheid = 1;
  }
  return kopie;
}
export function verschuifHalvetoon(partituur, id, richting) {
  const { kopie } = kopieMetPlaats(partituur, id);
  const element = zoekElement(kopie, id);
  if (!element || element.soort !== 'noot') return kopie;

  const tonen = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const { stap, alter, octaaf: oudOctaaf } = element.toonhoogte;
  const midi = (oudOctaaf + 1) * 12 + tonen[stap] + alter;
  const nieuw = midi + richting;
  const pc = ((nieuw % 12) + 12) % 12;
  const octaaf = Math.floor(nieuw / 12) - 1;
  const namen = richting === 1
    ? [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]]
    : [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
  const [nieuweStap, nieuweAlter] = namen[pc];
  zetKetting(partijVan(kopie, id), element, { stap: nieuweStap, alter: nieuweAlter, octaaf });
  return kopie;
}
export function nootBijLetter(partituur, id, letter) {
  const kopie = structuredClone(partituur);
  const stap = typeof letter === 'string' ? letter.toUpperCase() : '';
  const tonen = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  if (!(stap in tonen)) return kopie;

  const delen = id.match(/^n-(.+)-(\d+)-(\d+)$/);
  if (!delen) return kopie;
  const partijIndex = kopie.partijen.findIndex((partij) => partij.id === delen[1]);
  const maatIndex = Number(delen[2]);
  const elementIndex = Number(delen[3]);
  const partij = kopie.partijen[partijIndex];
  const element = partij?.maten[maatIndex]?.elementen[elementIndex];
  if (!element || (element.soort !== 'noot' && element.soort !== 'rust')) return kopie;

  let referentieMidi = 72;
  let referentieOctaaf = 5;
  let heeftReferentie = false;
  if (element.soort === 'noot') {
    heeftReferentie = true;
    referentieOctaaf = element.toonhoogte.octaaf;
    referentieMidi = (referentieOctaaf + 1) * 12 + tonen[element.toonhoogte.stap] + element.toonhoogte.alter;
  } else {
    let vorigeNoot = null;
    for (let vorigeMaat = maatIndex; vorigeMaat >= 0 && !vorigeNoot; vorigeMaat -= 1) {
      const elementen = partij.maten[vorigeMaat].elementen;
      const begin = vorigeMaat === maatIndex ? elementIndex - 1 : elementen.length - 1;
      for (let vorigElement = begin; vorigElement >= 0; vorigElement -= 1) {
        if (elementen[vorigElement].soort === 'noot') {
          vorigeNoot = elementen[vorigElement];
          break;
        }
      }
    }
    if (vorigeNoot) {
      heeftReferentie = true;
      referentieOctaaf = vorigeNoot.toonhoogte.octaaf;
      referentieMidi = (referentieOctaaf + 1) * 12 + tonen[vorigeNoot.toonhoogte.stap] + vorigeNoot.toonhoogte.alter;
    }
  }

  const octaaf = heeftReferentie
    ? [referentieOctaaf - 1, referentieOctaaf, referentieOctaaf + 1].reduce((beste, kandidaat) => {
      const afstand = Math.abs((kandidaat + 1) * 12 + tonen[stap] - referentieMidi);
      const besteAfstand = Math.abs((beste + 1) * 12 + tonen[stap] - referentieMidi);
      return afstand < besteAfstand ? kandidaat : beste;
    })
    : 5;
  const toonhoogte = { stap, alter: 0, octaaf };

  if (element.soort === 'rust') ontMaatrust(partij, maatIndex);
  if (element.soort === 'noot') {
    zetKetting(partij, element, toonhoogte);
    element.zekerheid = 1;
    return kopie;
  }
  partij.maten[maatIndex].elementen[elementIndex] = {
    soort: 'noot', start: element.start, duur: element.duur, stem: element.stem, notenbalk: element.notenbalk,
    ...behoud(element),
    toonhoogte, akkoord: false,
    overbinding: { begin: false, eind: false }, articulaties: [],
    legato: { begin: false, eind: false }, versiering: null, zekerheid: 1,
  };
  return kopie;
}


export function kopieerMaten(partituur, vanBegin, vanEinde, naarBegin) {
  const aantalMaten = Math.max(0, ...partituur.partijen.map((partij) => partij.maten.length));
  if (vanBegin < 0 || vanBegin > vanEinde || vanEinde >= aantalMaten || naarBegin < 0 || naarBegin >= aantalMaten) {
    return partituur;
  }

  const resultaat = structuredClone(partituur);
  const naarEinde = naarBegin + vanEinde - vanBegin;
  resultaat.partijen.forEach((partij, partijIndex) => {
    const paren = bindingen(partij, naarBegin, naarEinde);
    for (let i = 0; i <= vanEinde - vanBegin; i += 1) {
      const bron = partituur.partijen[partijIndex].maten[vanBegin + i];
      if (!partij.maten[naarBegin + i]) break;
      if (bron) plakMaat(partij, naarBegin + i, bron);
    }
    herstelBindingen(partij, paren, naarBegin, naarEinde);
    schoonBindingen(partij, naarBegin, naarEinde);
  });
  return resultaat;
}

export function voegAanwijzingToe(partituur, partijId, maatIndex, start, type, waarde) {
  const partij = partituur.partijen.find((kandidaat) => kandidaat.id === partijId);
  const maat = partij?.maten[maatIndex];
  if (!maat) return partituur;

  const nieuw = structuredClone(partituur);
  const elementen = nieuw.partijen.find((kandidaat) => kandidaat.id === partijId).maten[maatIndex].elementen;
  const index = elementen.findIndex((element) => element.start >= start);
  elementen.splice(index < 0 ? elementen.length : index, 0, {
    soort: 'aanwijzing', start, type, waarde, zekerheid: 1,
  });
  return nieuw;
}

export function verwijderAanwijzing(partituur, id) {
  const plaats = zoekPlaats(partituur, id);
  if (!plaats || plaats.element.soort !== 'aanwijzing') return partituur;

  const nieuw = structuredClone(partituur);
  nieuw.partijen.find((partij) => partij.id === plaats.partijId)
    .maten[plaats.maatIndex].elementen.splice(plaats.elementIndex, 1);
  return nieuw;
}

export function voegHaakToe(partituur, partijId, vanMaat, vanStart, totMaat, totStart, soort) {
  if (soort !== 'crescendo' && soort !== 'decrescendo') return partituur;
  const partij = partituur.partijen.find((p) => p.id === partijId);
  if (!partij || !partij.maten[vanMaat] || !partij.maten[totMaat]) return partituur;
  if (totMaat < vanMaat || (totMaat === vanMaat && totStart < vanStart)) return partituur;
  const metBegin = voegAanwijzingToe(partituur, partijId, vanMaat, vanStart, soort, 'begin');
  return voegAanwijzingToe(metBegin, partijId, totMaat, totStart, soort, 'eind');
}

export function leegMaten(partituur, van, tot, partijId = null) {
  const aantalMaten = Math.max(0, ...partituur.partijen.map((partij) => partij.maten.length));
  if (van < 0 || van > tot || tot >= aantalMaten) return partituur;

  const nieuw = structuredClone(partituur);
  for (const partij of nieuw.partijen) {
    if (partijId !== null && partij.id !== partijId) continue;
    const paren = bindingen(partij, van, tot);
    for (let index = van; index <= tot; index += 1) {
      const maat = partij.maten[index];
      if (!maat) continue;
      const lengte = Math.round(lengteVan(maat));
      // Een opmaat houdt zijn eigen lengte.
      const einde = maatEinde(maat);
      const duur = maat.opmaat && einde > 0 && einde < lengte ? einde : lengte;
      maat.elementen = [{
        soort: 'rust', start: 0, duur,
        stem: 1, notenbalk: 1, heleMaat: true, zekerheid: 1,
      }];
    }
    herstelBindingen(partij, paren, van, tot);
  }
  return nieuw;
}

export function verplaatsNoot(partituur, id, doelId) {
  if (id === doelId) return partituur;

  const plaats = leesId(id);
  const doelPlaats = leesId(doelId);
  if (!plaats || !doelPlaats || plaats.partijId !== doelPlaats.partijId) return partituur;

  const nieuw = structuredClone(partituur);
  const partij = nieuw.partijen.find((kandidaat) => kandidaat.id === plaats.partijId);
  const bron = partij?.maten[plaats.maatIndex];
  const doel = partij?.maten[doelPlaats.maatIndex];
  const noot = bron?.elementen[plaats.elementIndex];
  const rust = doel?.elementen[doelPlaats.elementIndex];
  if (!noot || !rust) return partituur;
  if (noot.soort !== 'noot' || rust.soort !== 'rust' || noot.duur !== rust.duur) return partituur;

  const paren = bindingen(partij, Math.min(plaats.maatIndex, doelPlaats.maatIndex),
    Math.max(plaats.maatIndex, doelPlaats.maatIndex));
  const genoten = akkoordGenoten(bron, noot);
  const verplaatst = {
    ...structuredClone(noot),
    start: rust.start, stem: rust.stem, notenbalk: rust.notenbalk,
    akkoord: false, overbinding: { begin: false, eind: false },
  };
  delete verplaatst.tuplet;
  if (rust.tuplet) verplaatst.tuplet = { ...rust.tuplet };
  ontMaatrust(partij, doelPlaats.maatIndex);
  doel.elementen[doelPlaats.elementIndex] = verplaatst;

  if (genoten.length > 0) {
    bron.elementen.splice(bron.elementen.indexOf(noot), 1);
    if (!genoten.some((ander) => ander.akkoord === false)) genoten[0].akkoord = false;
  } else {
    bron.elementen[plaats.elementIndex] = {
      soort: 'rust',
      start: noot.start,
      duur: noot.duur,
      stem: noot.stem,
      notenbalk: noot.notenbalk,
      heleMaat: false,
      zekerheid: 1,
      ...(noot.tuplet ? { tuplet: { ...noot.tuplet } } : {}),
    };
  }
  herstelBindingen(partij, paren, Math.min(plaats.maatIndex, doelPlaats.maatIndex),
    Math.max(plaats.maatIndex, doelPlaats.maatIndex));
  return nieuw;
}

// Kan een element doormidden? In een triool telt de genoteerde waarde.
function halveerbaar(element) {
  if (element.duur < 2 || element.duur % 2 !== 0) return false;
  const half = element.duur / 2;
  if (element.tuplet) return BASISDUREN.includes(half * element.tuplet.aantal / element.tuplet.normaal);
  return isSchrijfbaar(half);
}

// Houdt begin van een triool op de eerste helft en eind op de tweede.
function splitsTuplet(eerste, tweede) {
  if (!eerste.tuplet) return;
  eerste.tuplet = { ...eerste.tuplet, eind: false };
  tweede.tuplet = { ...tweede.tuplet, begin: false };
}

export function splitsRust(partituur, id) {
  const plek = leesId(id);
  if (!plek) return partituur;
  const partijIndex = partituur.partijen.findIndex((partij) => partij.id === plek.partijId);
  if (partijIndex < 0) return partituur;
  const rust = partituur.partijen[partijIndex].maten[plek.maatIndex]?.elementen[plek.elementIndex];
  if (!rust) return partituur;
  const heleRust = rust.heleMaat && rust.duur % 2 === 0 && isSchrijfbaar(rust.duur / 2);
  if (rust.soort !== 'rust' || !(halveerbaar(rust) || heleRust)) return partituur;
  const kopie = structuredClone(partituur);
  const maat = kopie.partijen[partijIndex].maten[plek.maatIndex];
  const duur = rust.duur;
  const eerste = { ...structuredClone(rust), duur: duur / 2, heleMaat: false };
  const tweede = { ...structuredClone(rust), start: rust.start + duur / 2, duur: duur / 2, heleMaat: false };
  delete tweede.fermate;
  splitsTuplet(eerste, tweede);
  maat.elementen.splice(plek.elementIndex, 1, eerste, tweede);
  delete maat.maatrust;
  return kopie;
}
export function splitsNoot(partituur, id) {
  const delen = id.match(/^n-(.+)-(\d+)-(\d+)$/);
  if (!delen) return partituur;

  const partijIndex = partituur.partijen.findIndex((partij) => partij.id === delen[1]);
  const maatIndex = Number(delen[2]);
  const elementIndex = Number(delen[3]);
  const noot = partituur.partijen[partijIndex]?.maten[maatIndex]?.elementen[elementIndex];
  if (noot?.soort !== 'noot' || noot.voorslag || !halveerbaar(noot)) return partituur;

  const kopie = structuredClone(partituur);
  const maat = kopie.partijen[partijIndex].maten[maatIndex];
  const gekozen = maat.elementen[elementIndex];
  // Een akkoord splitst in zijn geheel.
  const akkoord = maat.elementen.filter((ander) => ander === gekozen
    || akkoordGenoten(maat, gekozen).includes(ander));
  if (akkoord.some((ander) => ander.duur !== gekozen.duur)) return partituur;

  const halveDuur = noot.duur / 2;
  const tweedes = [];
  const eerstes = akkoord.map((ander) => {
    const eerste = {
      ...structuredClone(ander),
      duur: halveDuur,
      overbinding: { begin: true, eind: ander.overbinding?.eind ?? false },
    };
    const tweede = {
      ...structuredClone(ander),
      start: ander.start + halveDuur,
      duur: halveDuur,
      overbinding: { begin: ander.overbinding?.begin ?? false, eind: true },
      versiering: null,
    };
    delete tweede.teksten;
    delete tweede.fermate;
    splitsTuplet(eerste, tweede);
    tweedes.push(tweede);
    return eerste;
  });
  const plek = maat.elementen.indexOf(akkoord[0]);
  maat.elementen = maat.elementen.filter((ander) => !akkoord.includes(ander));
  maat.elementen.splice(plek, 0, ...eerstes, ...tweedes);
  return kopie;
}
export function vulMaatAan(partituur, partijId, maatIndex) {
  const partij = partituur.partijen.find((kandidaat) => kandidaat.id === partijId);
  const maat = partij?.maten[maatIndex];
  if (!maat) return partituur;

  const maatlengte = lengteVan(maat);
  const gebeurtenissen = maat.elementen.filter((element) => neemtTijd(element) && element.stem === 1);
  const bezet = gebeurtenissen.reduce(
    (grootste, element) => Math.max(grootste, element.start + element.duur),
    0,
  );
  if (bezet >= maatlengte) return partituur;
  const delen = gebeurtenissen.length === 0 ? [maatlengte] : rustDuren(bezet, maatlengte - bezet);
  if (!delen) return partituur;

  const nieuw = structuredClone(partituur);
  const elementen = nieuw.partijen.find((kandidaat) => kandidaat.id === partijId).maten[maatIndex].elementen;
  let start = bezet;
  for (const duur of delen) {
    elementen.push({ ...rustElement(start, duur), heleMaat: gebeurtenissen.length === 0 });
    start += duur;
  }
  return nieuw;
}
