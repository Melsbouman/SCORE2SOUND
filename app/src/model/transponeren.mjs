import { transponeer, naarMidi, vanMidi, naam } from './toonhoogte.mjs';
import { leesId } from './corrigeren.mjs';
import { bindingen } from './ritme.mjs';

// De intervallen om noten mee te verplaatsen. Een halve toon heeft geen vaste toonstap: die volgt uit de toonsoort.
export const INTERVALLEN = [
  { id: 'halve', naam: 'Halve toon', chromatisch: 1, diatonisch: null },
  { id: 'grote-secunde', naam: 'Hele toon', chromatisch: 2, diatonisch: 1 },
  { id: 'kleine-terts', naam: 'Kleine terts', chromatisch: 3, diatonisch: 2 },
  { id: 'grote-terts', naam: 'Grote terts', chromatisch: 4, diatonisch: 2 },
  { id: 'kwart', naam: 'Reine kwart', chromatisch: 5, diatonisch: 3 },
  { id: 'overmatige-kwart', naam: 'Overmatige kwart', chromatisch: 6, diatonisch: 3 },
  { id: 'kwint', naam: 'Reine kwint', chromatisch: 7, diatonisch: 4 },
  { id: 'kleine-sext', naam: 'Kleine sext', chromatisch: 8, diatonisch: 5 },
  { id: 'grote-sext', naam: 'Grote sext', chromatisch: 9, diatonisch: 5 },
  { id: 'klein-septiem', naam: 'Kleine septiem', chromatisch: 10, diatonisch: 6 },
  { id: 'groot-septiem', naam: 'Grote septiem', chromatisch: 11, diatonisch: 6 },
  { id: 'octaaf', naam: 'Octaaf', chromatisch: 12, diatonisch: 7 },
];

const begrensKwinten = (kwinten) => {
  while (kwinten < -7) kwinten += 12;
  while (kwinten > 7) kwinten -= 12;
  return kwinten;
};

export function transponeerPartij(partij, instrument) {
  const nieuwePartij = structuredClone(partij);
  const nieuwId = `${partij.id}-${instrument.id}`;
  const interval = {
    chromatisch: partij.instrument.transpositie.chromatisch - instrument.transpositie.chromatisch,
    diatonisch: partij.instrument.transpositie.diatonisch - instrument.transpositie.diatonisch,
  };
  const meldingen = [];

  nieuwePartij.id = nieuwId;
  nieuwePartij.naam = instrument.naam;
  nieuwePartij.instrument = {
    midiProgramma: instrument.midiProgramma,
    transpositie: structuredClone(instrument.transpositie),
  };

  for (const maat of nieuwePartij.maten) {
    maat.toonsoort.kwinten = begrensKwinten(
      maat.toonsoort.kwinten + 7 * interval.chromatisch - 12 * interval.diatonisch,
    );
    maat.sleutels = [{
      teken: instrument.sleutel.teken,
      lijn: instrument.sleutel.lijn,
      notenbalk: 1,
      octaafVerschuiving: 0,
    }];

    for (const element of maat.elementen) {
      if (element.soort !== 'noot') continue;

      const oudeToonhoogte = element.toonhoogte;
      try {
        element.toonhoogte = transponeer(oudeToonhoogte, interval);
      } catch {
        element.toonhoogte = vanMidi(
          naarMidi(oudeToonhoogte) + interval.chromatisch,
          maat.toonsoort.kwinten < 0 ? 'mol' : 'kruis',
        );
      }

      const klinkend = naarMidi(element.toonhoogte) + instrument.transpositie.chromatisch;
      const richting = klinkend < instrument.bereik.laag
        ? 'te laag'
        : klinkend > instrument.bereik.hoog ? 'te hoog' : null;
      if (richting) {
        meldingen.push({
          soort: 'bereik',
          ernst: 'waarschuwing',
          partij: nieuwId,
          maat: maat.index,
          tekst: `Maat ${maat.nummer}: ${naam(element.toonhoogte)} is ${richting} voor ${instrument.naam}.`,
        });
      }
    }
  }

  return { partij: nieuwePartij, meldingen };
}

const STAPPEN = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const KRUISVOLGORDE = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

// Het voorteken dat de toonsoort aan deze toonstap geeft.
const sleutelAlter = (stap, kwinten) => Math.floor((kwinten - KRUISVOLGORDE.indexOf(stap) + 6) / 7);

// Een halve toon hoger of lager: eerst een toon uit de toonsoort, anders een stamtoon, anders in de richting mee.
function halveToon(toonhoogte, richting, kwinten) {
  const midi = naarMidi(toonhoogte) + richting;
  for (const alterVan of [(stap) => sleutelAlter(stap, kwinten), () => 0]) {
    for (const stap of STAPPEN) {
      const alter = alterVan(stap);
      const rest = midi - naarMidi({ stap, alter, octaaf: 0 });
      if (rest % 12 === 0) return { stap, alter, octaaf: rest / 12 };
    }
  }
  return vanMidi(midi, richting > 0 ? 'kruis' : 'mol');
}

function nieuweToon(toonhoogte, { chromatisch, diatonisch }, kwinten) {
  const midi = naarMidi(toonhoogte) + chromatisch;
  if (midi < 12 || midi > 120) throw new Error('Zo ver kan niet: de noot valt buiten het bereik.');
  if (diatonisch === null) return halveToon(toonhoogte, chromatisch, kwinten);
  try {
    return transponeer(toonhoogte, { chromatisch, diatonisch });
  } catch {
    // Meer dan een dubbelkruis of dubbelmol bestaat niet: dan de gewone naam van dezelfde toon.
    return vanMidi(midi, chromatisch > 0 ? 'kruis' : 'mol');
  }
}

function metRichting(intervalId, richting) {
  const interval = INTERVALLEN.find((item) => item.id === intervalId);
  if (!interval) throw new Error(`Onbekend interval: ${intervalId}.`);
  return {
    chromatisch: interval.chromatisch * richting,
    diatonisch: interval.diatonisch === null ? null : interval.diatonisch * richting,
  };
}

// Transponeert de noten met deze ids (richting 1 omhoog, -1 omlaag). Overgebonden noten gaan samen mee.
export function transponeerNoten(partituur, ids, intervalId, richting) {
  const interval = metRichting(intervalId, richting);
  const nieuw = structuredClone(partituur);
  for (const partij of nieuw.partijen) {
    const gekozen = new Set();
    for (const plaats of ids.map(leesId)) {
      if (plaats?.partijId !== partij.id) continue;
      const element = partij.maten[plaats.maatIndex]?.elementen[plaats.elementIndex];
      if (element?.soort === 'noot' && element.toonhoogte) gekozen.add(element);
    }
    if (!gekozen.size) continue;
    const paren = bindingen(partij, 0, partij.maten.length - 1);
    for (const noot of gekozen) {
      for (const [a, b] of paren) {
        if (a === noot) gekozen.add(b);
        if (b === noot) gekozen.add(a);
      }
    }
    for (const maat of partij.maten) {
      for (const element of maat.elementen) {
        if (gekozen.has(element)) element.toonhoogte = nieuweToon(element.toonhoogte, interval, maat.toonsoort.kwinten);
      }
    }
  }
  return nieuw;
}

// Transponeert een hele partij, met de toonsoort mee. Bij een halve toon krijgt de eerste toonsoort de minste voortekens.
export function transponeerHelePartij(partituur, partijId, intervalId, richting) {
  const interval = metRichting(intervalId, richting);
  const nieuw = structuredClone(partituur);
  const partij = nieuw.partijen.find((item) => item.id === partijId);
  if (!partij?.maten.length) return nieuw;
  const { chromatisch } = interval;
  let { diatonisch } = interval;
  if (diatonisch === null) {
    const voortekens = (stappen) => Math.abs(partij.maten[0].toonsoort.kwinten + 7 * chromatisch - 12 * stappen);
    diatonisch = voortekens(richting) < voortekens(0) ? richting : 0;
  }
  for (const maat of partij.maten) {
    let kwinten = maat.toonsoort.kwinten + 7 * chromatisch - 12 * diatonisch;
    let stappen = diatonisch;
    // Meer dan zeven voortekens bestaat niet: dan de enharmonische toonsoort, en de noten mee.
    for (; kwinten > 7; kwinten -= 12) stappen += 1;
    for (; kwinten < -7; kwinten += 12) stappen -= 1;
    maat.toonsoort.kwinten = kwinten;
    for (const element of maat.elementen) {
      if (element.soort !== 'noot' || !element.toonhoogte) continue;
      element.toonhoogte = nieuweToon(element.toonhoogte, { chromatisch, diatonisch: stappen }, kwinten);
    }
  }
  return nieuw;
}
