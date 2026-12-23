import { leesMusicXML } from '../musicxml/lezen.mjs';
import { kind, kinderen, leesXml, tekst } from '../musicxml/xml.mjs';
import { controleerMaatduur } from '../controle/maatduur.mjs';
import { instrumentBijNaam } from '../model/instrumenten.mjs';
import { partijNaamUitKop } from '../model/partijnaam.mjs';
import { verwijderValseTweedeStemmen } from '../model/corrigeren.mjs';
import { leesZipBrowser } from './zip.mjs';

function vulPartijnamenAan(partituur, xml) {
  const creditWoorden = kinderen(leesXml(xml), 'credit')
    .flatMap((credit) => kinderen(credit, 'credit-words').map((woord) => tekst(woord).trim()));
  for (const partij of partituur.partijen) {
    if (!['', 'Voice', 'MusicXML Part'].includes(partij.naam)) continue;
    const gevonden = creditWoorden.map((waarde) => ({ waarde, instrument: instrumentBijNaam(waarde) }))
      .find(({ instrument }) => instrument);
    if (!gevonden) continue;

    const volgnummer = gevonden.waarde.match(/\s+(\d+)\s*$/)?.[1];
    const instrumentNaam = gevonden.instrument.id === 'bugel' ? 'Flugelhorn' : gevonden.instrument.naam;
    partij.naam = `${instrumentNaam}${volgnummer ? ` ${volgnummer}` : ''}`;
    Object.assign(partij.instrument, {
      midiProgramma: gevonden.instrument.midiProgramma,
      transpositie: gevonden.instrument.transpositie,
    });
  }
}

// MuseScore noemt een blad zonder partijnaam onzichtbaar "Piano": de naam op het blad gaat dan voor.
function vervangVerborgenPiano(partituur, xml) {
  const wortel = leesXml(xml);
  const [deel, ...meer] = kinderen(kind(wortel, 'part-list'), 'score-part');
  const [partij] = partituur.partijen;
  if (meer.length || partij?.naam !== 'Piano' || kind(deel, 'part-name')?.attr['print-object'] !== 'no') return;
  const tweeBalken = kinderen(kind(wortel, 'part'), 'measure').some((maat) =>
    kinderen(maat, 'attributes').some((attributen) => Number(tekst(attributen, 'staves')) > 1));
  if (tweeBalken) return;

  for (const credit of kinderen(wortel, 'credit')) {
    for (const woord of kinderen(credit, 'credit-words')) {
      const naam = partijNaamUitKop(tekst(woord).trim());
      const instrument = naam && naam.split(' ').length <= 3 ? instrumentBijNaam(naam) : null;
      if (!instrument || instrument.id === 'piano') continue;
      partij.naam = naam;
      partij.instrument.midiProgramma = instrument.midiProgramma;
      // Een <transpose> uit het bestand zelf blijft staan.
      if (!partij.instrument.transpositie.chromatisch) partij.instrument.transpositie = instrument.transpositie;
      return;
    }
  }
}

function isAudiveris(xml) {
  const identificatie = kind(leesXml(xml), 'identification');
  const encoding = kind(identificatie, 'encoding');
  return kinderen(encoding, 'software').some((software) => /Audiveris/i.test(tekst(software)));
}

export async function importeerBestand(bytes) {
  let data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  if (!data || data.length === 0) throw new Error('Het bestand is leeg.');

  if (data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b && data[2] === 0x03 && data[3] === 0x04) {
    const bestanden = await leesZipBrowser(data);
    let pad;
    if (bestanden.has('META-INF/container.xml')) {
      const container = new TextDecoder('utf-8').decode(bestanden.get('META-INF/container.xml'));
      pad = container.match(/full-path="([^"]+)"/)?.[1];
    } else {
      pad = [...bestanden.keys()].find((naam) =>
        !naam.startsWith('META-INF/') && (naam.endsWith('.xml') || naam.endsWith('.musicxml')));
    }
    if (!pad || !bestanden.has(pad)) throw new Error('In dit .mxl-bestand staat geen MusicXML.');
    data = bestanden.get(pad);
  }

  const xml = new TextDecoder('utf-8').decode(data).replace(/^﻿/, '');
  let partituur = leesMusicXML(xml);
  vulPartijnamenAan(partituur, xml);
  vervangVerborgenPiano(partituur, xml);
  let meldingen = [];
  if (isAudiveris(xml)) {
    const correctie = verwijderValseTweedeStemmen(partituur);
    partituur = correctie.partituur;
    meldingen = correctie.meldingen;
  }
  meldingen.push(...controleerMaatduur(partituur));
  return { partituur, meldingen };
}
