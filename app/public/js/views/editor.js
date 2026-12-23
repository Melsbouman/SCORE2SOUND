import {
  leesId,
  splitsNoot,
  splitsRust,
  verplaatsNoot,
  zoekElement,
  verschuif,
  verschuifHalvetoon,
  zetAlter,
  zetDuur,
  maakRust,
  nootBijLetter,
  keurGoed,
  keurMaatGoed,
  leegMaten,
  voegAanwijzingToe,
} from '/src/model/corrigeren.mjs';
import { DYNAMIEK_SNELTOETSEN } from '/src/model/dynamiek.mjs';
import { herstelMaatduur, aantalGeraakteNoten } from '/src/model/maatduur.mjs';
import { aantalNietPassend, herverdeelMaten } from '/src/model/herverdelen.mjs';
import {
  zetFermate,
  zetArticulatie,
  zetOverbinding,
  verschuifOctaaf,
  dubbeleTonen,
  zetLegato,
} from '/src/model/noten-bewerken.mjs';
import { maakTriool, maakTriooLos } from '/src/model/triolen.mjs';
import { TUPLETS, maakTuplet } from '/src/model/tuplets.mjs';
import {
  voegMaatToe,
  plakMaten,
  verwijderMaat,
  zetMaatsoort,
  zetHerhaling,
  zetSleutel,
} from '/src/model/maten-bewerken.mjs';
import { voerPaletActieUit } from '/src/model/paletactie.mjs';
import { alterOpPlek } from '/src/model/muisinvoer.mjs';
import { opAlle, verwijderAlle } from '/src/model/meerdere.mjs';
import { INTERVALLEN, transponeerNoten, transponeerHelePartij } from '/src/model/transponeren.mjs';
import { vernieuwMeldingen } from '/src/controle/meldingen.mjs';
import {
  schrijfNoot,
  schrijfNootMetOverbinding,
  voegAkkoordNootToe,
} from '/src/model/invoeren.mjs';

const DUUR = { heel: 1920, half: 960, kwart: 480, achtste: 240, zestiende: 120 };
// De duurcijfers en voortekentoetsen betekenen in de invoerstand en op een gekozen noot hetzelfde.
const DUUR_TOETSEN = { 1: 'zestiende', 2: 'achtste', 3: 'kwart', 4: 'half', 5: 'heel' };
const INVOER_DUUR = { 1: 120, 2: 240, 3: 480, 4: 960, 5: 1920 };
const ALTER_TOETSEN = { '+': 1, '#': 1, '-': -1, '=': 0 };
const ALTER_NAAM = { '-2': 'dubbelmol', '-1': 'mol', 0: 'herstellingsteken', 1: 'kruis', 2: 'dubbelkruis' };
const NOOTWAARDE = { 30: '64e noot', 60: '32e noot', 120: 'zestiende noot', 240: 'achtste noot', 480: 'kwartnoot', 960: 'halve noot', 1920: 'hele noot' };
const DUBBEL_IN_AKKOORD = 'Deze toonhoogte staat al in het akkoord.';
const PUNT_IN_TRIOOL = 'Een gepunteerde noot past niet in een triool.';
const PUNT_SVG = '<svg class="editor__notenicoon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="1.6"><ellipse cx="8" cy="17" rx="4" ry="2.8"/><path d="M12 17V4" fill="none"/><circle cx="18" cy="17" r="2.2" stroke="none"/></svg>';
const LEGATO_SVG = '<svg class="editor__notenicoon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 11C7 3 15 2 19 6" fill="none"/><ellipse cx="5" cy="18" rx="2.8" ry="2.1"/><ellipse cx="19" cy="12" rx="2.8" ry="2.1"/></svg>';
const INVOER_DUUR_NAAM = { 30: '64e', 60: '32e', 120: 'zestiende', 240: 'achtste', 480: 'kwart', 960: 'half', 1920: 'heel' };
const TOONAFSTANDEN = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const GESTIPTE_DUUR = new Map([[45, 30], [90, 60], [180, 120], [360, 240], [720, 480], [1440, 960], [2880, 1920]]);
const PICTOGRAMMEN = {
  hoger: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  lager: '<path d="M12 5v14m-6-6 6 6 6-6"/>',
  kruis: '<path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16"/>',
  mol: '<path d="M7 4v15c0-7 11-7 11 0s-11 7-11-3"/>',
  herstelling: '<path d="M7 4v14l6-3V9l6-3v14"/>',
  dubbelkruis: '<path d="M8 5 6 19m10-14-2 14M4 9h16M3 15h16"/>',
  dubbelmol: '<path d="M5 4v15c0-7 8-7 8 0s-8 7-8-3m8-12v15c0-7 8-7 8 0s-8 7-8-3"/>',
  heel: '<path d="M7 14c1-3 9-5 10-2s-6 7-9 5-1-2-1-3Z"/>',
  half: '<path d="M7 16c1-3 9-5 10-2s-6 7-9 5-1-2-1-3Zm11-2V4"/>',
  kwart: '<path d="M7 16c1-3 9-5 10-2s-6 7-9 5-1-2-1-3Zm11-2V4"/>',
  achtste: '<path d="M7 16c1-3 9-5 10-2s-6 7-9 5-1-2-1-3Zm11-2V4c4 1 5 3 2 5"/>',
  zestiende: '<path d="M7 16c1-3 9-5 10-2s-6 7-9 5-1-2-1-3Zm11-2V4c4 1 5 3 2 5m-2-2c4 1 5 3 2 5"/>',
  punt: '<path d="M5 12h8"/><circle cx="18" cy="12" r="2" fill="currentColor" stroke="none"/>',
  rust: '<path d="m8 4 8 4-6 4 6 4-6 4"/>',
  goedkeuren: '<path d="m4 12 5 5L20 6"/>',
  ongedaan: '<path d="M9 8 4 12l5 4M4 12h10a6 6 0 0 1 6 6"/>',
  opnieuw: '<path d="m15 8 5 4-5 4m5-4H10a6 6 0 0 0-6 6"/>',
  fermate: '<path d="M5 15a7 7 0 0 1 14 0M3 16h18"/><circle cx="12" cy="7" r="1.5" fill="currentColor" stroke="none"/>',
  staccato: '<circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',
  accent: '<path d="m5 7 14 5-14 5"/>',
  tenuto: '<path d="M5 12h14"/>',
  overbinding: '<path d="M5 10c3 7 11 7 14 0"/>',
  verwijderen: '<path d="M5 7h14m-12 0 1 13h8l1-13M9 7V4h6v3m-4 4v5m2-5v5"/>',
};

export function start(app) {
  const vlak = document.getElementById('editor');
  let gekozen = null;
  let gekozenIds = [];
  let gekozenMaat = null;
  let gekozenTot = null;
  // De partij waarin de gekozen maat is aangeklikt: daaruit kopieer je en daarin plak je.
  let gekozenPartijId = null;
  let gekopieerdeReeks = null;
  let statusBalk = null;
  let transponeerOpen = false;
  let transponeerWat = 'noten';
  let transponeerInterval = 'halve';
  let vorigePartituur = app.stand.partituur;
  let vorigProjectId = app.stand.project?.id ?? null;
  let bezigMetGeschiedenis = false;
  let projectWerdNetNull = false;
  let invoermodus = false;
  let invoerPartijId = null;
  let invoerMaat = null;
  let invoerStart = 0;
  let invoerStem = 1;
  let invoerNotenbalk = 1;
  let invoerDuur = 480;
  let invoerGepunteerd = false;
  // null: geen voorteken gekozen; 0 is een herstellingsteken.
  let invoerAlter = null;
  let vorigeInvoerToon = null;
  const ingevoerdeNoten = [];
  // Waar de cursor stond bij elke versie van de partituur, voor ongedaan maken tijdens het invoeren.
  const standBij = new WeakMap();
  const ongedaan = [];
  const opnieuw = [];

  function wisGeschiedenis() {
    ongedaan.length = 0;
    opnieuw.length = 0;
  }

  function idsVoorBewerking() {
    return gekozenIds.length ? gekozenIds : gekozen ? [gekozen] : [];
  }

  function sluitInvoermodus() {
    invoermodus = false;
    invoerPartijId = null;
    invoerMaat = null;
    invoerStart = 0;
    invoerAlter = null;
    vorigeInvoerToon = null;
    ingevoerdeNoten.length = 0;
    teken();
  }

  // Toontoetsen voor een aanraakscherm, waar A tot G niet getypt kan worden (zichtbaar via editor.css).
  function maakToontoetsen() {
    const rij = document.createElement('div');
    rij.className = 'editor__toontoetsen';
    rij.setAttribute('role', 'group');
    rij.setAttribute('aria-label', 'Noot invoeren');
    const toets = (tekst, naam, actie) => {
      const knop = document.createElement('button');
      knop.type = 'button';
      knop.textContent = tekst;
      knop.setAttribute('aria-label', naam);
      knop.addEventListener('click', actie);
      rij.append(knop);
    };
    for (const stap of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) toets(stap, `Noot ${stap}`, () => voerNootIn(stap));
    toets('Octaaf lager', 'Laatste noot een octaaf lager', () => verschuifLaatsteInvoerOctaaf(-1));
    toets('Octaaf hoger', 'Laatste noot een octaaf hoger', () => verschuifLaatsteInvoerOctaaf(1));
    toets('Wissen', 'Laatst ingevoerde noot wissen', verwijderLaatsteInvoer);
    return rij;
  }

  function openInvoermodus() {
    const partituur = app.stand.partituur;
    if (invoermodus) {
      sluitInvoermodus();
      return;
    }
    // Is er alleen een noot of rust gekozen, dan begint de invoer daar (zoals in MuseScore).
    const plek = gekozen?.match(/^n-(.+)-(\d+)-\d+$/);
    const element = gekozenMaat === null && plek && partituur ? zoekElement(partituur, gekozen) : null;
    if (!partituur || (gekozenMaat === null && !element)) {
      if (statusBalk) statusBalk.textContent = 'Kies eerst een maat of noot.';
      return;
    }
    const partij = element
      ? partituur.partijen.find((item) => item.id === plek[1])
      : partituur.partijen.find((item) => item.maten[gekozenMaat]);
    if (!partij) return;
    if (element) {
      gekozenMaat = Number(plek[2]);
      gekozenTot = null;
    }
    invoermodus = true;
    invoerPartijId = partij.id;
    invoerMaat = gekozenMaat;
    invoerStart = element?.start ?? 0;
    invoerStem = element?.stem ?? 1;
    invoerNotenbalk = element?.notenbalk ?? 1;
    invoerDuur = 480;
    invoerGepunteerd = false;
    invoerAlter = null;
    vorigeInvoerToon = null;
    ingevoerdeNoten.length = 0;
    // De noot waar je begon blijft niet oplichten terwijl de cursor verder loopt.
    if (element) app.meld('kies-noot', { id: null });
    teken();
  }

  function startInvoermodus(partijId, maat) {
    const partij = app.stand.partituur?.partijen.find((item) => item.id === partijId);
    if (!partij?.maten[maat]) return;
    gekozenMaat = maat;
    gekozenTot = null;
    invoermodus = true;
    invoerPartijId = partijId;
    invoerMaat = maat;
    invoerStart = 0;
    invoerStem = 1;
    invoerNotenbalk = 1;
    invoerDuur = 480;
    invoerGepunteerd = false;
    invoerAlter = null;
    vorigeInvoerToon = null;
    ingevoerdeNoten.length = 0;
    teken();
  }

  function geldendeSleutel(partij, maatIndex, notenbalk = 1) {
    for (let index = maatIndex; index >= 0; index -= 1) {
      const sleutel = partij.maten[index]?.sleutels?.find((item) => (item.notenbalk ?? 1) === notenbalk);
      if (sleutel) return sleutel;
    }
    return null;
  }

  // Zonder gekozen voorteken volgt de noot de toonsoort en wat eerder in de maat staat, zoals bij invoeren met de muis.
  function toonhoogteVoor(stap, maatIndex = invoerMaat, start = invoerStart) {
    const partij = app.stand.partituur.partijen.find((item) => item.id === invoerPartijId);
    const metVoorteken = (octaaf) => ({
      stap, alter: invoerAlter ?? alterOpPlek(partij?.maten[maatIndex], stap, octaaf, start, invoerNotenbalk), octaaf,
    });
    const alter = invoerAlter ?? 0;
    if (!vorigeInvoerToon) {
      const sleutel = geldendeSleutel(partij, invoerMaat, invoerNotenbalk);
      return metVoorteken(sleutel?.teken === 'F' ? 4 : 5);
    }
    const vorigeMidi = (vorigeInvoerToon.octaaf + 1) * 12
      + TOONAFSTANDEN[vorigeInvoerToon.stap] + vorigeInvoerToon.alter;
    const kandidaten = [vorigeInvoerToon.octaaf - 1, vorigeInvoerToon.octaaf, vorigeInvoerToon.octaaf + 1];
    const octaaf = kandidaten.reduce((beste, kandidaat) => {
      const afstand = Math.abs((kandidaat + 1) * 12 + TOONAFSTANDEN[stap] + alter - vorigeMidi);
      const besteAfstand = Math.abs((beste + 1) * 12 + TOONAFSTANDEN[stap] + alter - vorigeMidi);
      return afstand < besteAfstand ? kandidaat : beste;
    });
    return metVoorteken(octaaf);
  }

  function maatduur(partij, maatIndex) {
    const maat = partij.maten[maatIndex];
    return maat.maatsoort.teller * 1920 / maat.maatsoort.noemer;
  }

  function inInvoerStem(element) {
    return (element.stem ?? 1) === invoerStem && (element.notenbalk ?? 1) === invoerNotenbalk;
  }

  // De cursor neemt stem en balk over van het element waar hij op komt.
  function volgStem(element) {
    const notenbalk = element.notenbalk ?? 1;
    if (notenbalk !== invoerNotenbalk) vorigeInvoerToon = null;
    invoerStem = element.stem ?? 1;
    invoerNotenbalk = notenbalk;
  }

  function zetCursorOp(plaats, element) {
    invoerPartijId = plaats.partijId;
    invoerMaat = plaats.maatIndex;
    invoerStart = element.start;
    volgStem(element);
    gekozenMaat = invoerMaat;
  }

  // Waar de cursor langs loopt: de tellen van zijn stem; heeft een maat die niet, dan die van de eerste stem.
  function invoerElementen(partij) {
    return partij.maten.flatMap((maat, maatIndex) => {
      const tellen = maat.elementen
        .map((element, elementIndex) => ({ element, maatIndex, elementIndex }))
        .filter(({ element }) => (element.soort === 'noot' || element.soort === 'rust')
          && !element.voorslag && !element.akkoord);
      const eigen = tellen.filter(({ element }) => inInvoerStem(element));
      return eigen.length ? eigen : tellen.filter(({ element }) => (
        (element.stem ?? 1) === 1 && (element.notenbalk ?? 1) === 1
      ));
    });
  }

  function invoercursorId(gebruikLaatste = false) {
    const partij = app.stand.partituur?.partijen.find((item) => item.id === invoerPartijId);
    if (!partij) return null;
    const elementen = invoerElementen(partij);
    const huidig = elementen.find(({ element, maatIndex }) => (
      maatIndex === invoerMaat && element.start === invoerStart
    ));
    const zichtbaar = huidig ?? (gebruikLaatste
      ? [...elementen].reverse().find(({ maatIndex }) => maatIndex <= invoerMaat)
      : null);
    return zichtbaar ? `n-${partij.id}-${zichtbaar.maatIndex}-${zichtbaar.elementIndex}` : null;
  }

  function verplaatsInvoercursor(richting) {
    const partij = app.stand.partituur.partijen.find((item) => item.id === invoerPartijId);
    const elementen = invoerElementen(partij);
    const huidigeIndex = elementen.findIndex(({ element, maatIndex }) => (
      maatIndex === invoerMaat && element.start === invoerStart
    ));
    let doel;
    if (richting < 0) {
      doel = huidigeIndex >= 0
        ? elementen[huidigeIndex - 1]
        : [...elementen].reverse().find(({ element, maatIndex }) => (
          maatIndex < invoerMaat || (maatIndex === invoerMaat && element.start < invoerStart)
        ));
    } else if (huidigeIndex >= 0 && huidigeIndex < elementen.length - 1) {
      doel = elementen[huidigeIndex + 1];
    } else if (huidigeIndex < 0) {
      doel = elementen.find(({ element, maatIndex }) => (
        maatIndex > invoerMaat || (maatIndex === invoerMaat && element.start > invoerStart)
      ));
    }
    if (doel) {
      invoerMaat = doel.maatIndex;
      invoerStart = doel.element.start;
      volgStem(doel.element);
    } else if (richting > 0) {
      invoerMaat = partij.maten.length - 1;
      invoerStart = maatduur(partij, invoerMaat);
    }
    gekozenMaat = invoerMaat;
    teken();
  }

  function verplaatsInvoercursorNaarPartij(richting) {
    const partijen = app.stand.partituur.partijen;
    const huidigeIndex = partijen.findIndex((partij) => partij.id === invoerPartijId);
    const huidigePartij = partijen[huidigeIndex];
    const partij = partijen[huidigeIndex + richting];
    if (!partij?.maten[invoerMaat]) return;
    const stondAanEinde = invoerStart === maatduur(huidigePartij, invoerMaat);
    invoerPartijId = partij.id;
    invoerStem = 1;
    invoerNotenbalk = 1;
    const elementen = invoerElementen(partij).filter(({ maatIndex }) => maatIndex === invoerMaat);
    const doel = elementen.find(({ element }) => element.start >= invoerStart) ?? elementen.at(-1);
    invoerStart = stondAanEinde
      ? maatduur(partij, invoerMaat)
      : doel?.element.start ?? Math.min(invoerStart, maatduur(partij, invoerMaat));
    teken();
  }

  function openNootOnderInvoercursor() {
    const id = invoercursorId();
    if (!id) return;
    const element = zoekElement(app.stand.partituur, id);
    if (element?.soort !== 'noot') return;
    invoermodus = false;
    invoerPartijId = null;
    invoerMaat = null;
    invoerStart = 0;
    ingevoerdeNoten.length = 0;
    app.meld('kies-noot', { id });
  }

  // De tel telt in de noemer van de maatsoort: in 6/8 zijn dat achtsten.
  function telInMaat(maat, start) {
    const tel = 1 + start / (1920 / (maat?.maatsoort?.noemer ?? 4));
    return String(Math.round(tel * 100) / 100).replace('.', ',');
  }

  function nootwaardeNaam() {
    const basis = NOOTWAARDE[invoerDuur / (invoerGepunteerd ? 1.5 : 1)] ?? 'noot';
    return invoerGepunteerd ? `${basis} met punt` : basis;
  }

  function schuifInvoercursorVooruit(stapDuur) {
    const partij = app.stand.partituur.partijen.find((item) => item.id === invoerPartijId);
    let start = invoerStart + stapDuur;
    let maat = invoerMaat;
    // Een overgebonden noot loopt door: de cursor komt achter het laatste stuk.
    while (maat < partij.maten.length - 1 && start >= maatduur(partij, maat)) {
      start -= maatduur(partij, maat);
      maat += 1;
    }
    invoerStart = Math.min(start, maatduur(partij, maat));
    if (maat !== invoerMaat) {
      invoerMaat = maat;
      app.meld('kies-maat', { maat: invoerMaat });
    }
  }

  function momentopname() {
    return {
      partijId: invoerPartijId,
      maat: invoerMaat,
      start: invoerStart,
      stem: invoerStem,
      notenbalk: invoerNotenbalk,
      toon: vorigeInvoerToon,
      noten: ingevoerdeNoten.map((item) => ({ ...item })),
    };
  }

  // Onthoudt de cursor bij de partituur van voor en na een invoerstap.
  function invoerStap(bewerking) {
    standBij.set(app.stand.partituur, momentopname());
    bewerking();
    standBij.set(app.stand.partituur, momentopname());
  }

  function herstelInvoerStand() {
    const stand = standBij.get(app.stand.partituur);
    ingevoerdeNoten.length = 0;
    if (stand) {
      invoerPartijId = stand.partijId;
      invoerMaat = stand.maat;
      invoerStart = stand.start;
      invoerStem = stand.stem;
      invoerNotenbalk = stand.notenbalk;
      vorigeInvoerToon = stand.toon;
      ingevoerdeNoten.push(...stand.noten.map((item) => ({ ...item })));
    } else {
      // Een versie van voor deze invoer: de cursor blijft staan, binnen wat er nu is.
      vorigeInvoerToon = null;
      const partij = app.stand.partituur.partijen.find((item) => item.id === invoerPartijId);
      if (!partij?.maten.length) {
        sluitInvoermodus();
        return;
      }
      invoerMaat = Math.min(invoerMaat, partij.maten.length - 1);
      invoerStart = Math.min(invoerStart, maatduur(partij, invoerMaat));
    }
    gekozenMaat = invoerMaat;
    teken();
  }

  function ongedaanInInvoer() {
    if (ongedaan.length === 0) return;
    ongedaanMaken();
    herstelInvoerStand();
  }

  function opnieuwInInvoer() {
    if (opnieuw.length === 0) return;
    opnieuwMaken();
    herstelInvoerStand();
  }

  // Wat op de tel van de cursor in zijn stem staat.
  function geschrevenElement(partituur, maatIndex, start) {
    const maat = partituur.partijen.find((item) => item.id === invoerPartijId).maten[maatIndex];
    const elementIndex = maat.elementen.findIndex((item) => (
      (item.soort === 'noot' || item.soort === 'rust') && !item.voorslag
      && item.start === start && inInvoerStem(item)
    ));
    return { element: maat.elementen[elementIndex], elementIndex };
  }

  function voerNootIn(stap, rust = false) {
    const toonhoogte = toonhoogteVoor(stap);
    const plek = { stem: invoerStem, notenbalk: invoerNotenbalk };
    invoerStap(() => {
      try {
        let nieuw = (rust ? schrijfNoot : schrijfNootMetOverbinding)(
          app.stand.partituur, invoerPartijId, invoerMaat, invoerStart, invoerDuur, toonhoogte, plek,
        );
        if (rust) {
          const { elementIndex } = geschrevenElement(nieuw, invoerMaat, invoerStart);
          nieuw = maakRust(nieuw, `n-${invoerPartijId}-${invoerMaat}-${elementIndex}`);
        } else {
          vorigeInvoerToon = toonhoogte;
        }
        // In een triool klinkt de noot korter dan de gekozen waarde.
        const { element: geschreven } = geschrevenElement(nieuw, invoerMaat, invoerStart);
        const stapDuur = geschreven?.tuplet ? geschreven.duur : invoerDuur;
        ingevoerdeNoten.push({ maat: invoerMaat, start: invoerStart, ...plek, toonhoogte: rust ? null : toonhoogte });
        const partij = nieuw.partijen.find((item) => item.id === invoerPartijId);
        if (invoerMaat === partij.maten.length - 1
          && invoerStart + stapDuur >= maatduur(partij, invoerMaat)) {
          nieuw = voegMaatToe(nieuw, invoerMaat);
        }
        pas(nieuw);
        schuifInvoercursorVooruit(stapDuur);
        if (!rust) invoerAlter = null;
        teken();
      } catch (fout) {
        if (!(fout instanceof Error)) throw fout;
        statusBalk.textContent = fout.message;
      }
    });
  }

  function voerRustIn() {
    voerNootIn(vorigeInvoerToon?.stap ?? 'C', true);
  }

  function voerAkkoordNootIn(stap) {
    const laatste = ingevoerdeNoten.at(-1);
    if (!laatste || !laatste.toonhoogte) return;
    const toonhoogte = toonhoogteVoor(stap, laatste.maat, laatste.start);
    invoerStap(() => {
      try {
        const nieuw = voegAkkoordNootToe(
          app.stand.partituur, invoerPartijId, laatste.maat, laatste.start, toonhoogte, laatste,
        );
        vorigeInvoerToon = toonhoogte;
        ingevoerdeNoten.push({ ...laatste, toonhoogte });
        pas(nieuw);
        invoerAlter = null;
        teken();
      } catch (fout) {
        if (!(fout instanceof Error)) throw fout;
        statusBalk.textContent = fout.message;
      }
    });
  }

  // Backspace: terug tot voor de laatst ingevoerde noot, met wat er daarna nog bij kwam.
  function verwijderLaatsteInvoer() {
    const aantal = ingevoerdeNoten.length;
    if (!aantal) return;
    do {
      ongedaanInInvoer();
    } while (ingevoerdeNoten.length >= aantal && ongedaan.length);
  }

  function zetDynamiekBijLaatsteInvoer(waarde) {
    const laatsteNoot = [...ingevoerdeNoten].reverse().find((item) => item.toonhoogte);
    if (!laatsteNoot) return;
    invoerStap(() => pas(voegAanwijzingToe(
      app.stand.partituur,
      invoerPartijId,
      laatsteNoot.maat,
      laatsteNoot.start,
      'dynamiek',
      waarde,
    )));
  }

  function laatsteInvoerNoot() {
    const noot = [...ingevoerdeNoten].reverse().find((item) => item.toonhoogte);
    if (!noot) return null;
    const partij = app.stand.partituur.partijen.find((item) => item.id === invoerPartijId);
    const elementIndex = partij?.maten[noot.maat]?.elementen.findIndex((item) => (
      item.soort === 'noot' && item.start === noot.start
      && item.stem === noot.stem && item.notenbalk === noot.notenbalk
      && item.toonhoogte.stap === noot.toonhoogte.stap
      && item.toonhoogte.alter === noot.toonhoogte.alter
      && item.toonhoogte.octaaf === noot.toonhoogte.octaaf
    ));
    if (elementIndex === undefined || elementIndex < 0) return null;
    return { noot, id: `n-${invoerPartijId}-${noot.maat}-${elementIndex}` };
  }

  // Weigert een wijziging die een akkoord twee gelijke noten geeft.
  function pasZonderDubbele(nieuw) {
    if (dubbeleTonen(nieuw) > dubbeleTonen(app.stand.partituur)) {
      statusBalk.textContent = DUBBEL_IN_AKKOORD;
      return false;
    }
    pas(nieuw);
    return true;
  }

  function verschuifLaatsteInvoerOctaaf(richting) {
    const laatste = laatsteInvoerNoot();
    if (!laatste) return;
    invoerStap(() => {
      const nieuw = verschuifOctaaf(app.stand.partituur, laatste.id, richting);
      if (!pasZonderDubbele(nieuw)) return;
      laatste.noot.toonhoogte = { ...zoekElement(nieuw, laatste.id).toonhoogte };
      vorigeInvoerToon = laatste.noot.toonhoogte;
    });
  }

  // Met maar één partij valt er niets te wisselen: de pijl verandert dan de laatst ingevoerde noot.
  function verschuifLaatsteInvoerHalvetoon(richting) {
    const laatste = laatsteInvoerNoot();
    if (!laatste) return;
    invoerStap(() => {
      const nieuw = verschuifHalvetoon(app.stand.partituur, laatste.id, richting);
      if (!pasZonderDubbele(nieuw)) return;
      laatste.noot.toonhoogte = { ...zoekElement(nieuw, laatste.id).toonhoogte };
      vorigeInvoerToon = laatste.noot.toonhoogte;
    });
  }

  function zetStaccatoBijLaatsteInvoer() {
    const laatste = laatsteInvoerNoot();
    if (!laatste) return;
    invoerStap(() => pas(zetArticulatie(app.stand.partituur, laatste.id, 'staccato')));
  }

  // De laatste noot wordt een triool; de cursor gaat naar de tweede noot daarvan.
  function maakTrioolVanLaatsteInvoer() {
    const laatste = laatsteInvoerNoot();
    if (!laatste) return;
    const noot = zoekElement(app.stand.partituur, laatste.id);
    if (noot.tuplet) return;
    if (GESTIPTE_DUUR.has(noot.duur)) {
      statusBalk.textContent = PUNT_IN_TRIOOL;
      return;
    }
    const akkoord = ingevoerdeNoten.filter((item) => item.toonhoogte
      && item.maat === laatste.noot.maat && item.start === laatste.noot.start);
    if (akkoord.length > 1) {
      statusBalk.textContent = 'Maak eerst de triool en voer daarna het akkoord in.';
      return;
    }
    invoerStap(() => {
      const nieuw = maakTriool(app.stand.partituur, laatste.id);
      if (!zoekElement(nieuw, laatste.id).tuplet) return;
      pas(nieuw);
      invoerMaat = laatste.noot.maat;
      invoerStart = noot.start + noot.duur / 3;
      invoerDuur = noot.duur / 2;
      invoerGepunteerd = false;
      gekozenMaat = invoerMaat;
      teken();
    });
  }

  function cursorInTriool() {
    const partij = app.stand.partituur.partijen.find((item) => item.id === invoerPartijId);
    return Boolean(partij?.maten[invoerMaat]?.elementen.some((item) => (
      item.tuplet && inInvoerStem(item) && item.start <= invoerStart && invoerStart < item.start + item.duur
    )));
  }

  function zetInvoerDuur(duur) {
    invoerDuur = duur;
    invoerGepunteerd = false;
    teken();
  }

  function wisselInvoerPunt() {
    if (!invoerGepunteerd && cursorInTriool()) {
      statusBalk.textContent = PUNT_IN_TRIOOL;
      return;
    }
    invoerDuur = invoerGepunteerd ? invoerDuur / 1.5 : invoerDuur * 1.5;
    invoerGepunteerd = !invoerGepunteerd;
    teken();
  }

  // Nog eens hetzelfde voorteken haalt de keuze weg.
  function kiesInvoerAlter(alter) {
    invoerAlter = invoerAlter === alter ? null : alter;
    teken();
  }

  function puntBijGekozen() {
    if (idsVoorBewerking().some((id) => zoekElement(app.stand.partituur, id)?.tuplet)) {
      statusBalk.textContent = PUNT_IN_TRIOOL;
      return;
    }
    pasAlle((huidigePartituur, id) => {
      const gekozenElement = zoekElement(huidigePartituur, id);
      const nieuweDuur = GESTIPTE_DUUR.get(gekozenElement.duur) ?? Math.round(gekozenElement.duur * 1.5);
      return zetDuur(huidigePartituur, id, nieuweDuur);
    });
  }

  function legatoBijGekozen() {
    let nieuw;
    try {
      nieuw = zetLegato(app.stand.partituur, idsVoorBewerking());
    } catch (fout) {
      if (!(fout instanceof Error)) throw fout;
      statusBalk.textContent = fout.message;
      return;
    }
    pas(nieuw);
  }

  // Van achter naar voren: een weggehaalde akkoordnoot verschuift de plekken erna.
  function aflopend(ids) {
    return [...ids].sort((eersteId, tweedeId) => {
      const eerste = leesId(eersteId);
      const tweede = leesId(tweedeId);
      if (!eerste || !tweede) return 0;
      return eerste.partijId.localeCompare(tweede.partijId)
        || eerste.maatIndex - tweede.maatIndex
        || tweede.elementIndex - eerste.elementIndex;
    });
  }

  function verwijderGekozen() {
    pas(verwijderAlle(app.stand.partituur, aflopend(idsVoorBewerking())));
  }

  function pasAlle(bewerking) {
    pasZonderDubbele(opAlle(app.stand.partituur, idsVoorBewerking(), bewerking));
  }

  function partijVanKeuze() {
    const partijen = app.stand.partituur.partijen;
    const id = invoermodus ? invoerPartijId : gekozenPartijId;
    const maat = maatKeuze()?.van;
    return partijen.find((item) => item.id === id && item.maten[maat])
      ?? partijen.find((item) => item.maten[maat]);
  }

  // De maatknoppen werken op de gekozen maten, of anders op de maat(en) van de gekozen noten.
  function maatKeuze() {
    if (gekozenMaat !== null) return { van: gekozenMaat, tot: gekozenTot };
    if (invoermodus) return null;
    const nummers = gekozenIds.map((id) => leesId(id)?.maatIndex).filter(Number.isInteger);
    if (!nummers.length) return null;
    const van = Math.min(...nummers);
    const tot = Math.max(...nummers);
    return { van, tot: tot === van ? null : tot };
  }

  // Een maatknop bij een gekozen noot kiest eerst de maat van die noot.
  function naarMaat() {
    if (gekozenMaat !== null) return;
    const keuze = maatKeuze();
    if (!keuze) return;
    const partijId = gekozenPartijId;
    app.meld('kies-noot', { id: null });
    app.meld('kies-maat', { maat: keuze.van, tot: keuze.tot, partijId });
  }

  function onthoudGekozenMaten() {
    const partij = partijVanKeuze();
    if (!partij) return;
    gekopieerdeReeks = {
      partijId: partij.id,
      van: gekozenMaat,
      tot: gekozenTot ?? gekozenMaat,
      // Een momentopname: plakken blijft werken na knippen, wijzigen of een maat invoegen.
      bron: app.stand.partituur,
    };
    // Het laatst gekopieerde wint: een eerder gekopieerde notenreeks vervalt.
    app.meld('maten-gekopieerd');
    teken();
  }

  function knipGekozenMaten() {
    const partij = partijVanKeuze();
    if (!partij) return;
    const van = gekozenMaat;
    const tot = gekozenTot ?? gekozenMaat;
    onthoudGekozenMaten();
    pas(leegMaten(app.stand.partituur, van, tot, partij.id));
    statusBalk.textContent = van === tot ? `Maat ${van + 1} geknipt.` : `Maat ${van + 1} tot ${tot + 1} geknipt.`;
  }

  function plakGekopieerdeReeks() {
    let nieuw;
    try {
      nieuw = plakMaten(
        app.stand.partituur,
        gekopieerdeReeks.partijId,
        gekopieerdeReeks.van,
        gekopieerdeReeks.tot,
        gekozenMaat,
        partijVanKeuze()?.id,
        gekopieerdeReeks.bron,
      );
    } catch (fout) {
      if (!(fout instanceof Error)) throw fout;
      statusBalk.textContent = fout.message;
      return;
    }
    pas(nieuw);
  }

  function maakRustAlle(partituur, ids) {
    const verwijderd = new Set();
    const resultaat = opAlle(partituur, aflopend(ids), (huidigePartituur, id) => {
      const plaats = leesId(id);
      const element = zoekElement(huidigePartituur, id);
      const partij = huidigePartituur.partijen.find((item) => item.id === plaats.partijId);
      const maat = partij.maten[plaats.maatIndex];
      if (maat.elementen.some((item, index) => (
        index !== plaats.elementIndex && item.soort === 'noot'
        && item.start === element.start && item.stem === element.stem
      ))) verwijderd.add(id);
      return maakRust(huidigePartituur, id);
    });

    const idsNaBewerking = ids.filter((id) => !verwijderd.has(id)).map((id) => {
      const plaats = leesId(id);
      const verschoven = [...verwijderd].filter((verwijderdId) => {
        const verwijderdePlaats = leesId(verwijderdId);
        return verwijderdePlaats.partijId === plaats.partijId
          && verwijderdePlaats.maatIndex === plaats.maatIndex
          && verwijderdePlaats.elementIndex < plaats.elementIndex;
      }).length;
      return `n-${plaats.partijId}-${plaats.maatIndex}-${plaats.elementIndex - verschoven}`;
    });
    return { partituur: resultaat, ids: idsNaBewerking };
  }

  function pasMaakRustAlle() {
    const { partituur, ids } = maakRustAlle(app.stand.partituur, idsVoorBewerking());
    gekozenIds = ids;
    if (!gekozenIds.includes(gekozen)) gekozen = gekozenIds.at(-1) ?? null;
    pas(partituur);
  }

  function pasTriool() {
    if (!gekozen) return;
    const element = zoekElement(app.stand.partituur, gekozen);
    if (element?.soort !== 'noot' && element?.soort !== 'rust') return;
    gekozenIds = [gekozen];
    pas(element.tuplet
      ? maakTriooLos(app.stand.partituur, gekozen)
      : maakTriool(app.stand.partituur, gekozen));
  }

  function markeerSelectie() {
    for (const element of document.querySelectorAll('g.note.gekozen, g.rest.gekozen, g.mRest.gekozen')) {
      element.classList.remove('gekozen');
    }
    for (const element of document.querySelectorAll('g.invoercursor')) {
      element.classList.remove('invoercursor');
      element.removeAttribute('aria-current');
    }
    for (const id of gekozenIds) {
      document.getElementById(id)?.classList.add('gekozen');
    }
    if (invoermodus) {
      const cursor = document.getElementById(invoercursorId(true));
      cursor?.classList.add('invoercursor');
      cursor?.setAttribute('aria-current', 'true');
    }
  }

  // Het paneel onder de knoppenbalk: wat er verschuift, hoe ver en welke kant op.
  function maakTransponeerPaneel(heeftNoot) {
    const paneel = document.createElement('div');
    paneel.className = 'editor__transponeer';
    paneel.setAttribute('role', 'group');
    paneel.setAttribute('aria-label', 'Transponeren');

    function keuzelijst(naam, opties, waarde, kies) {
      const label = document.createElement('label');
      label.textContent = naam;
      const lijst = document.createElement('select');
      lijst.className = 'knop';
      for (const [optieWaarde, tekst] of opties) {
        const optie = document.createElement('option');
        optie.value = optieWaarde;
        optie.textContent = tekst;
        lijst.append(optie);
      }
      lijst.value = waarde;
      lijst.addEventListener('change', () => kies(lijst.value));
      label.append(lijst);
      paneel.append(label);
      return lijst;
    }

    const doelen = app.stand.partituur.partijen.map((partij) => [`partij:${partij.id}`, `Hele partij: ${partij.naam}`]);
    if (heeftNoot) doelen.unshift(['noten', 'Gekozen noten']);
    const eigenPartij = leesId(gekozen ?? '')?.partijId ?? gekozenPartijId;
    const standaard = heeftNoot ? 'noten'
      : (doelen.find(([waarde]) => waarde === `partij:${eigenPartij}`) ?? doelen[0])?.[0];
    const doel = keuzelijst('Wat', doelen,
      doelen.some(([waarde]) => waarde === transponeerWat) ? transponeerWat : standaard,
      (waarde) => { transponeerWat = waarde; });
    keuzelijst('Hoe ver', INTERVALLEN.map((item) => [item.id, item.naam]), transponeerInterval,
      (waarde) => { transponeerInterval = waarde; });

    function knop(naam, actie) {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'knop';
      element.textContent = naam;
      element.addEventListener('click', actie);
      paneel.append(element);
    }

    for (const [naam, richting] of [['Omhoog', 1], ['Omlaag', -1]]) {
      knop(naam, () => {
        let nieuw;
        try {
          nieuw = doel.value === 'noten'
            ? transponeerNoten(app.stand.partituur, idsVoorBewerking(), transponeerInterval, richting)
            : transponeerHelePartij(app.stand.partituur, doel.value.slice('partij:'.length), transponeerInterval, richting);
        } catch (fout) {
          if (!(fout instanceof Error)) throw fout;
          statusBalk.textContent = fout.message;
          return;
        }
        // In een keer, zodat een keer ongedaan maken alles terugzet.
        pas(nieuw);
      });
    }
    knop('Sluiten', () => {
      transponeerOpen = false;
      teken();
    });
    return paneel;
  }

  function teken() {
    const partituur = app.stand.partituur;
    if (!partituur) {
      vlak.replaceChildren();
      return;
    }

    const element = gekozen ? zoekElement(partituur, gekozen) : null;
    const elementen = idsVoorBewerking().map((id) => zoekElement(partituur, id)).filter(Boolean);
    const heeftNoot = elementen.some((item) => item.soort === 'noot');
    const balk = document.createElement('div');
    balk.className = 'editor__balk';
    balk.setAttribute('role', 'toolbar');
    balk.setAttribute('aria-label', 'Noot aanpassen');
    balk.dataset.invoer = String(invoermodus);

    function maakKnop(naam, pictogram, actie, uitgeschakeld = false, ingedrukt = null) {
      const knop = document.createElement('button');
      knop.type = 'button';
      knop.className = 'knop editor__knop';
      knop.title = naam;
      knop.setAttribute('aria-label', naam);
      if (ingedrukt !== null) knop.setAttribute('aria-pressed', String(ingedrukt));
      knop.disabled = uitgeschakeld;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = pictogram;
      if (['heel', 'half', 'kwart', 'achtste', 'zestiende'].includes(naam.toLowerCase())) {
        const nootkop = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
        nootkop.setAttribute('cx', '8.5');
        nootkop.setAttribute('cy', '17');
        nootkop.setAttribute('rx', '3.2');
        nootkop.setAttribute('ry', '2');
        if (naam !== 'Heel' && naam !== 'Half') nootkop.setAttribute('fill', 'currentColor');
        svg.append(nootkop);
      }
      knop.append(svg);
      knop.addEventListener('click', actie);
      return knop;
    }

    function maakTekstKnop(naam, actie, uitgeschakeld = false) {
      const knop = document.createElement('button');
      knop.type = 'button';
      knop.className = 'knop editor__knop';
      knop.textContent = naam;
      knop.setAttribute('aria-label', naam);
      knop.disabled = uitgeschakeld;
      knop.addEventListener('click', actie);
      return knop;
    }

    function groep(knoppen) {
      const rij = document.createElement('div');
      rij.className = 'editor__groep';
      for (const knop of knoppen) rij.append(knop);
      balk.append(rij);
    }

    function maakInvoerbalk({ elementen: gekozenElementen, element: eersteElement, isNoot: metNoot, heeftKeuze: metKeuze }) {
      const invoerbalk = document.createElement('div');
      invoerbalk.className = 'editor__invoerbalk';
      invoerbalk.setAttribute('role', 'group');
      invoerbalk.setAttribute('aria-label', 'Noten en tekens');
      const SVG_PAD = {
        potlood: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
        rust: '<path d="M8 4h8l-5 6 5 5c-3 0-5 1-5 4"/>',
      };

      function basisKnop(naam, inhoud, actie, uitgeschakeld = false, ingedrukt = null) {
        const knop = document.createElement('button');
        knop.type = 'button';
        knop.className = 'editor__invoerknop';
        knop.title = naam;
        knop.setAttribute('aria-label', naam);
        if (ingedrukt !== null) knop.setAttribute('aria-pressed', String(ingedrukt));
        knop.disabled = uitgeschakeld;
        knop.append(inhoud);
        knop.addEventListener('click', actie);
        return knop;
      }

      function svgInhoud(pad) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '20');
        svg.setAttribute('height', '20');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = pad;
        return svg;
      }

      function glyphInhoud(teken) {
        const span = document.createElement('span');
        span.className = 'muzieksymbool';
        span.setAttribute('aria-hidden', 'true');
        if (teken.startsWith('<')) span.innerHTML = teken;
        else span.textContent = teken;
        return span;
      }

      function nieuweGroep(knoppen) {
        const rij = document.createElement('div');
        rij.className = 'editor__invoergroep';
        rij.append(...knoppen);
        invoerbalk.append(rij);
      }

      // In de invoerstand gelden deze knoppen voor de volgende noot.
      const duurKnop = (naam, teken, duur) => {
        const inhoud = glyphInhoud(teken);
        // De stok steekt ver boven de regel uit: kleiner en lager, zodat hij in de knop past.
        inhoud.classList.add('muzieksymbool--noot');
        return basisKnop(
          naam,
          inhoud,
          () => {
            if (invoermodus) zetInvoerDuur(duur);
            else pasAlle((partituur, id) => zetDuur(partituur, id, duur));
          },
          !invoermodus && !metKeuze,
          invoermodus ? invoerDuur / (invoerGepunteerd ? 1.5 : 1) === duur : null,
        );
      };
      const alterKnop = (naam, symbool, alter) => basisKnop(
        naam,
        glyphInhoud(SYMBOOL[symbool]),
        () => {
          if (invoermodus) kiesInvoerAlter(alter);
          else pasAlle((partituur, id) => zetAlter(partituur, id, alter));
        },
        !invoermodus && !metNoot,
        invoermodus ? invoerAlter === alter : null,
      );

      nieuweGroep([
        basisKnop('Noten invoeren (N)', svgInhoud(SVG_PAD.potlood), openInvoermodus, false, invoermodus),
        basisKnop('Rust (R)', svgInhoud(SVG_PAD.rust), () => {
          if (invoermodus) voerRustIn();
          else pasMaakRustAlle();
        }, !invoermodus && !metNoot),
      ]);
      nieuweGroep([
        duurKnop('64e noot', SYMBOOL.vierenzestigste, 30),
        duurKnop('32e noot', SYMBOOL.tweeendertigste, 60),
        duurKnop('Zestiende noot (1)', SYMBOOL.zestiende, DUUR.zestiende),
        duurKnop('Achtste noot (2)', SYMBOOL.achtste, DUUR.achtste),
        duurKnop('Kwartnoot (3)', SYMBOOL.kwart, DUUR.kwart),
        duurKnop('Halve noot (4)', SYMBOOL.half, DUUR.half),
        duurKnop('Hele noot (5)', SYMBOOL.heel, DUUR.heel),
      ]);
      nieuweGroep([basisKnop(
        'Punt (.)',
        glyphInhoud(PUNT_SVG),
        () => {
          if (invoermodus) wisselInvoerPunt();
          else puntBijGekozen();
        },
        !invoermodus && !metKeuze,
        invoermodus ? invoerGepunteerd
          : gekozenElementen.length > 0 && gekozenElementen.every((item) => GESTIPTE_DUUR.has(item.duur)),
      )]);
      nieuweGroep([
        alterKnop('Dubbelmol', 'dubbelmol', -2),
        alterKnop('Mol (-)', 'mol', -1),
        alterKnop('Herstellingsteken (=)', 'herstellingsteken', 0),
        alterKnop('Kruis (+)', 'kruis', 1),
        alterKnop('Dubbelkruis', 'dubbelkruis', 2),
      ]);
      nieuweGroep([basisKnop(
        'Overbinding',
        glyphInhoud(SYMBOOL.overbinding),
        () => {
          let nieuwePartituur;
          try {
            nieuwePartituur = opAlle(app.stand.partituur, idsVoorBewerking(), (partituur, id) => (
              zetOverbinding(partituur, id, !zoekElement(partituur, id).overbinding.begin)
            ));
          } catch (fout) {
            if (!(fout instanceof Error)) throw fout;
            statusBalk.textContent = fout.message;
            return;
          }
          pas(nieuwePartituur);
        },
        !metNoot,
        Boolean(eersteElement?.overbinding?.begin),
      ), basisKnop(
        invoermodus ? 'Legatoboog' : 'Legatoboog (L)',
        glyphInhoud(LEGATO_SVG),
        legatoBijGekozen,
        !metNoot,
        Boolean(eersteElement?.legato?.begin),
      )]);

      // Tuplet-knop met uitklaplijst.
      const tupletMogelijk = gekozenElementen.length === 1
        && ['noot', 'rust'].includes(eersteElement?.soort);
      const tupletWrap = document.createElement('div');
      tupletWrap.className = 'editor__tupletwrap';
      const tupletKnop = basisKnop('Tuplet', glyphInhoud(SYMBOOL.triool), () => {}, !tupletMogelijk, false);
      tupletKnop.classList.add('editor__invoerknop--breed');
      tupletKnop.setAttribute('aria-haspopup', 'true');
      tupletKnop.setAttribute('aria-expanded', 'false');
      const pijl = document.createElement('span');
      pijl.className = 'editor__pijl';
      pijl.setAttribute('aria-hidden', 'true');
      pijl.textContent = '▾';
      tupletKnop.append(pijl);
      const lijst = document.createElement('ul');
      lijst.className = 'editor__tupletlijst';
      lijst.setAttribute('role', 'menu');
      lijst.hidden = true;
      const tupletNamen = {
        duool: 'Duool', triool: 'Triool', kwartool: 'Kwartool', kwintool: 'Kwintool',
        sextool: 'Sextool', zeventool: 'Zeventool', achttool: 'Achttool', negentool: 'Negentool',
      };
      function sluitLijst() {
        lijst.hidden = true;
        tupletKnop.setAttribute('aria-expanded', 'false');
        document.removeEventListener('keydown', opToets, true);
        document.removeEventListener('click', opKlik, true);
      }
      function opToets(gebeurtenis) {
        if (!tupletWrap.isConnected) { sluitLijst(); return; }
        if (gebeurtenis.key === 'Escape') {
          gebeurtenis.stopPropagation();
          sluitLijst();
          tupletKnop.focus();
        }
      }
      function opKlik(gebeurtenis) {
        if (!tupletWrap.isConnected || !tupletWrap.contains(gebeurtenis.target)) sluitLijst();
      }
      for (const tuplet of TUPLETS) {
        const item = document.createElement('li');
        item.setAttribute('role', 'none');
        const keuze = document.createElement('button');
        keuze.type = 'button';
        keuze.setAttribute('role', 'menuitem');
        keuze.textContent = `${tupletNamen[tuplet.id]} (${tuplet.aantal}:${tuplet.normaal})`;
        keuze.addEventListener('click', () => {
          sluitLijst();
          if (!gekozen) return;
          try {
            gekozenIds = [gekozen];
            pas(maakTuplet(app.stand.partituur, gekozen, tuplet.id));
          } catch (fout) {
            if (!(fout instanceof Error)) throw fout;
            statusBalk.textContent = fout.message;
          }
        });
        item.append(keuze);
        lijst.append(item);
      }
      tupletKnop.addEventListener('click', () => {
        if (!lijst.hidden) { sluitLijst(); return; }
        lijst.hidden = false;
        tupletKnop.setAttribute('aria-expanded', 'true');
        document.addEventListener('keydown', opToets, true);
        document.addEventListener('click', opKlik, true);
      });
      tupletWrap.append(tupletKnop, lijst);
      nieuweGroep([tupletWrap]);
      return invoerbalk;
    }

    const isNoot = heeftNoot;
    const heeftKeuze = elementen.length > 0;
    function transponeerKnop() {
      const knop = maakTekstKnop('Transponeren', () => {
        transponeerOpen = !transponeerOpen;
        teken();
      }, invoermodus);
      knop.setAttribute('aria-pressed', String(transponeerOpen && !invoermodus));
      return knop;
    }
    groep([
      maakKnop('Halve toon hoger', PICTOGRAMMEN.hoger, () => pasAlle((partituur, id) => verschuifHalvetoon(partituur, id, 1)), !isNoot),
      maakKnop('Halve toon lager', PICTOGRAMMEN.lager, () => pasAlle((partituur, id) => verschuifHalvetoon(partituur, id, -1)), !isNoot),
      transponeerKnop(),
    ]);
    const invoerbalk = maakInvoerbalk({ elementen, element, isNoot, heeftKeuze });
    groep([
      maakKnop('Goedkeuren', PICTOGRAMMEN.goedkeuren, () => pasAlle((partituur, id) => keurGoed(partituur, id)), !heeftKeuze),
    ]);
    const maatNr = maatKeuze()?.van ?? null;
    if (maatNr !== null) {
      const knop = document.createElement('button');
      knop.type = 'button';
      knop.className = 'knop editor__knop';
      knop.textContent = 'Maat klopt';
      knop.setAttribute('aria-label', 'Keur alle noten in de gekozen maat goed');
      knop.addEventListener('click', () => {
        let nieuw = app.stand.partituur;
        for (const partij of app.stand.partituur.partijen) {
          nieuw = keurMaatGoed(nieuw, partij.id, gekozenMaat);
        }
        pas(nieuw);
      });
      const kopieerKnop = maakTekstKnop('Kopieer maat', onthoudGekozenMaten);
      kopieerKnop.setAttribute('aria-label', 'Onthoud de gekozen maten om te plakken');
      const knipKnop = maakTekstKnop('Knip maat', knipGekozenMaten);
      knipKnop.setAttribute('aria-label', 'Knip de gekozen maten');
      const leegmaakKnop = maakTekstKnop('Maten leegmaken', () => {
        pas(leegMaten(app.stand.partituur, gekozenMaat, gekozenTot ?? gekozenMaat));
      });
      const herstelKnop = document.createElement('button');
      herstelKnop.type = 'button';
      herstelKnop.className = 'knop editor__knop';
      herstelKnop.textContent = 'Maatduur herstellen';
      herstelKnop.setAttribute('aria-label', 'Herstel de duur van de gekozen maat in alle partijen');
      herstelKnop.addEventListener('click', () => {
        let nieuw = app.stand.partituur;
        for (const partij of app.stand.partituur.partijen) {
          nieuw = herstelMaatduur(nieuw, partij.id, gekozenMaat);
        }
        const geraakt = aantalGeraakteNoten(app.stand.partituur, nieuw);
        if (geraakt && !window.confirm(`Maatduur herstellen haalt ${geraakt === 1 ? '1 noot weg of kort die in' : `${geraakt} noten weg of kort ze in`}. Doorgaan? Ongedaan maken kan.`)) return;
        pas(nieuw);
      });
      const maatGroep = [knop, kopieerKnop, knipKnop, leegmaakKnop, herstelKnop];
      if (gekopieerdeReeks !== null) {
        const plakKnop = maakTekstKnop('Plak op deze maat', plakGekopieerdeReeks);
        plakKnop.setAttribute('aria-label', 'Plak de gekopieerde maten op de gekozen maat');
        maatGroep.push(plakKnop);
      }
      const bronMaat = partijVanKeuze()?.maten[maatNr];
      const maatsoortMenu = document.createElement('select');
      maatsoortMenu.className = 'knop editor__knop';
      maatsoortMenu.setAttribute('aria-label', 'Maatsoort vanaf de gekozen maat');
      const maatsoorten = [
        ['2/4', '2/4'],
        ['3/4', '3/4'],
        ['4/4', '4/4'],
        ['6/8', '6/8'],
      ];
      for (const [waarde, label] of maatsoorten) {
        const optie = document.createElement('option');
        optie.value = waarde;
        optie.textContent = label;
        maatsoortMenu.append(optie);
      }
      const eigenOptie = document.createElement('option');
      eigenOptie.value = 'eigen';
      eigenOptie.textContent = 'Eigen waarde…';
      maatsoortMenu.append(eigenOptie);
      const huidigeMaatsoort = bronMaat?.maatsoort;
      const huidigeWaarde = huidigeMaatsoort
        ? `${huidigeMaatsoort.teller}/${huidigeMaatsoort.noemer}`
        : '4/4';
      if (!maatsoorten.some(([waarde]) => waarde === huidigeWaarde)) {
        const optie = document.createElement('option');
        optie.value = huidigeWaarde;
        optie.textContent = huidigeWaarde;
        maatsoortMenu.insertBefore(optie, eigenOptie);
      }
      maatsoortMenu.value = huidigeWaarde;
      maatsoortMenu.addEventListener('change', () => {
        let waarde = maatsoortMenu.value;
        if (waarde === 'eigen') {
          const tellerTekst = window.prompt('Teller van de maatsoort', String(huidigeMaatsoort?.teller ?? 4));
          if (tellerTekst === null) {
            maatsoortMenu.value = huidigeWaarde;
            return;
          }
          const teller = Number(tellerTekst);
          if (!Number.isInteger(teller) || teller <= 0) {
            maatsoortMenu.value = huidigeWaarde;
            statusBalk.textContent = 'Vul een positieve teller in.';
            return;
          }
          const noemerTekst = window.prompt('Noemer van de maatsoort', String(huidigeMaatsoort?.noemer ?? 4));
          if (noemerTekst === null) {
            maatsoortMenu.value = huidigeWaarde;
            return;
          }
          const noemer = Number(noemerTekst);
          if (!Number.isInteger(noemer) || noemer <= 0) {
            maatsoortMenu.value = huidigeWaarde;
            statusBalk.textContent = 'Vul een positieve noemer in.';
            return;
          }
          if (!Number.isInteger(teller * 1920 / noemer)) {
            maatsoortMenu.value = huidigeWaarde;
            statusBalk.textContent = 'Deze maatsoort past niet in een geheel aantal tikken.';
            return;
          }
          waarde = `${teller}/${noemer}`;
        }
        const [teller, noemer] = waarde.split('/').map(Number);
        pas(zetMaatsoort(app.stand.partituur, gekozenMaat, teller, noemer));
        const aantal = aantalNietPassend(app.stand.partituur, gekozenMaat);
        if (aantal) {
          statusBalk.textContent = `${aantal === 1 ? '1 maat past' : `${aantal} maten passen`} niet in ${waarde}. `
            + 'Er is geen noot verwijderd; "Noten herverdelen" schuift ze over de maatstrepen.';
        }
      });
      maatGroep.push(maatsoortMenu);
      if (aantalNietPassend(app.stand.partituur, maatNr)) {
        const herverdeelKnop = maakTekstKnop('Noten herverdelen', () => {
          try {
            pas(herverdeelMaten(app.stand.partituur, gekozenMaat));
          } catch (fout) {
            statusBalk.textContent = `Herverdelen kan niet: ${fout.message}`;
          }
        });
        herverdeelKnop.title = 'Noten herverdelen: verdeel ze tot de volgende wissel over de maten';
        maatGroep.push(herverdeelKnop);
      }
      const sleutelMenu = document.createElement('select');
      sleutelMenu.className = 'knop editor__knop';
      sleutelMenu.setAttribute('aria-label', 'Sleutel vanaf de gekozen maat');
      const sleutels = [
        ['G/2', 'Viool G2'],
        ['F/4', 'Bas F4'],
        ['C/3', 'Alt C3'],
        ['C/4', 'Tenor C4'],
      ];
      for (const [waarde, label] of sleutels) {
        const optie = document.createElement('option');
        optie.value = waarde;
        optie.textContent = label;
        sleutelMenu.append(optie);
      }
      const bronPartij = partijVanKeuze();
      const huidigeSleutel = bronPartij ? geldendeSleutel(bronPartij, maatNr) : null;
      sleutelMenu.value = `${huidigeSleutel?.teken ?? 'G'}/${huidigeSleutel?.lijn ?? 2}`;
      sleutelMenu.disabled = !bronPartij;
      sleutelMenu.addEventListener('change', () => {
        const [teken, lijn] = sleutelMenu.value.split('/');
        pas(zetSleutel(app.stand.partituur, bronPartij.id, gekozenMaat, teken, Number(lijn)));
      });
      maatGroep.push(sleutelMenu);
      const toonsoortMenu = document.createElement('select');
      toonsoortMenu.className = 'knop editor__knop';
      toonsoortMenu.setAttribute('aria-label', 'Toonsoort vanaf de gekozen maat');
      const toonsoorten = [
        [0, 'C'],
        [1, 'G'],
        [2, 'D'],
        [3, 'A'],
        [4, 'E'],
        [5, 'B'],
        [6, 'F#'],
        [7, 'C#'],
        [-1, 'F'],
        [-2, 'Bb'],
        [-3, 'Eb'],
        [-4, 'Ab'],
        [-5, 'Db'],
        [-6, 'Gb'],
        [-7, 'Cb'],
      ];
      for (const [kwinten, naam] of toonsoorten) {
        const optie = document.createElement('option');
        optie.value = String(kwinten);
        optie.textContent = naam;
        toonsoortMenu.append(optie);
      }
      toonsoortMenu.value = String(bronMaat?.toonsoort?.kwinten ?? 0);
      toonsoortMenu.addEventListener('change', () => {
        // Als bij de paletten: de noten houden hun klank en andere partijen krijgen dezelfde klinkende toonsoort.
        pas(voerPaletActieUit(
          app.stand.partituur,
          { soort: 'toonsoort', waarde: { kwinten: Number(toonsoortMenu.value) } },
          { partijId: partijVanKeuze()?.id, maatIndex: gekozenMaat },
        ));
      });
      maatGroep.push(toonsoortMenu);
      const herhaling = bronMaat?.herhaling;
      const voltaNummers = bronMaat?.volta?.nummers ?? [];
      maatGroep.push(maakTekstKnop('Herhaling begin', () => {
        pas(zetHerhaling(app.stand.partituur, gekozenMaat, 'begin', !herhaling?.begin));
      }));
      maatGroep.at(-1).setAttribute('aria-pressed', String(Boolean(herhaling?.begin)));
      maatGroep.push(maakTekstKnop('Herhaling eind', () => {
        pas(zetHerhaling(app.stand.partituur, gekozenMaat, 'eind', !herhaling?.eind));
      }));
      maatGroep.at(-1).setAttribute('aria-pressed', String(Boolean(herhaling?.eind)));
      maatGroep.push(maakTekstKnop('Hokje 1', () => {
        pas(zetHerhaling(app.stand.partituur, gekozenMaat, 'volta1', !voltaNummers.includes(1)));
      }));
      maatGroep.at(-1).setAttribute('aria-pressed', String(voltaNummers.includes(1)));
      maatGroep.push(maakTekstKnop('Hokje 2', () => {
        pas(zetHerhaling(app.stand.partituur, gekozenMaat, 'volta2', !voltaNummers.includes(2)));
      }));
      maatGroep.at(-1).setAttribute('aria-pressed', String(voltaNummers.includes(2)));
      maatGroep.push(maakTekstKnop('Maat invoegen', () => {
        pas(voegMaatToe(app.stand.partituur, gekozenMaat));
        app.meld('kies-maat', { maat: gekozenMaat + 1 });
      }));
      maatGroep.push(maakTekstKnop('Maat verwijderen', () => {
        const nieuw = verwijderMaat(app.stand.partituur, gekozenMaat);
        const aantalMaten = Math.max(0, ...nieuw.partijen.map((partij) => partij.maten.length));
        const volgendeMaat = aantalMaten === 0 ? null : Math.min(gekozenMaat, aantalMaten - 1);
        gekozen = null;
        gekozenIds = [];
        pas(nieuw);
        app.meld('kies-maat', { maat: volgendeMaat });
      }, !app.stand.partituur.partijen.some((partij) => partij.maten.some((maat) => maat.index === maatNr))));
      // Bij een gekozen noot kiest een maatknop eerst de maat (capture: vóór de actie zelf).
      for (const onderdeel of gekozenMaat === null ? maatGroep : []) {
        onderdeel.addEventListener(onderdeel.tagName === 'SELECT' ? 'change' : 'click', naarMaat, true);
      }
      groep(maatGroep);
    }
    groep([
      maakKnop(
        'Fermate',
        PICTOGRAMMEN.fermate,
        () => pasAlle((partituur, id) => zetFermate(partituur, id, !zoekElement(partituur, id).fermate)),
        !heeftKeuze,
        elementen.length > 0 && elementen.every((item) => Boolean(item.fermate)),
      ),
      maakKnop(
        'Staccato',
        PICTOGRAMMEN.staccato,
        () => pasAlle((partituur, id) => zetArticulatie(partituur, id, 'staccato')),
        !isNoot,
        elementen.length > 0 && elementen.every((item) => item.articulaties?.includes('staccato')),
      ),
      maakKnop(
        'Accent',
        PICTOGRAMMEN.accent,
        () => pasAlle((partituur, id) => zetArticulatie(partituur, id, 'accent')),
        !isNoot,
        elementen.length > 0 && elementen.every((item) => item.articulaties?.includes('accent')),
      ),
      maakKnop(
        'Tenuto',
        PICTOGRAMMEN.tenuto,
        () => pasAlle((partituur, id) => zetArticulatie(partituur, id, 'tenuto')),
        !isNoot,
        elementen.length > 0 && elementen.every((item) => item.articulaties?.includes('tenuto')),
      ),
      maakKnop(
        'Verwijderen',
        PICTOGRAMMEN.verwijderen,
        verwijderGekozen,
        !isNoot,
      ),
    ]);
    groep([
      maakKnop('Ongedaan maken', PICTOGRAMMEN.ongedaan, invoermodus ? ongedaanInInvoer : ongedaanMaken, ongedaan.length === 0),
      maakKnop('Opnieuw', PICTOGRAMMEN.opnieuw, invoermodus ? opnieuwInInvoer : opnieuwMaken, opnieuw.length === 0),
    ]);

    const status = document.createElement('span');
    const aantalGekozen = gekozenIds.length;
    status.className = `editor__status${aantalGekozen || invoermodus ? ' editor__status--gekozen' : ''}`;
    const invoerPartij = partituur.partijen.find((partij) => partij.id === invoerPartijId);
    status.textContent = invoermodus
      ? `${invoerPartij?.naam ?? 'Partij'}, maat ${invoerMaat + 1}, tel ${telInMaat(invoerPartij?.maten[invoerMaat], invoerStart)}, ${nootwaardeNaam()}${invoerAlter === null ? '' : `, ${ALTER_NAAM[invoerAlter]}`}`
      : aantalGekozen > 1
      ? `${aantalGekozen} noten gekozen`
      : aantalGekozen === 1 ? 'Noot gekozen' : 'Geen noot gekozen';
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('role', 'status');
    statusBalk = status;
    balk.append(status);
    const selectieStatus = document.createElement('span');
    selectieStatus.className = 'editor__selectie';
    selectieStatus.setAttribute('role', 'status');
    selectieStatus.textContent = gekozenMaat === null ? '' : gekozenTot === null
      ? `Maat ${gekozenMaat + 1} gekozen`
      : `Maat ${gekozenMaat + 1} tot ${gekozenTot + 1} gekozen`;
    const partijen = app.stand.partituur?.partijen ?? [];
    if (gekozenMaat !== null && partijen.length > 1) {
      selectieStatus.textContent += ` in ${partijVanKeuze()?.naam}`;
    }
    selectieStatus.hidden = gekozenMaat === null || invoermodus;
    balk.append(selectieStatus);
    if (invoermodus) {
      const hint = document.createElement('p');
      hint.className = 'editor__invoerhint';
      hint.textContent = 'A tot G: noot. 1 tot 5: duur. Spatie: rust. Esc: klaar.';
      const invoerStatus = document.createElement('div');
      invoerStatus.className = 'editor__invoerstatus';
      const invoerDuurNaam = INVOER_DUUR_NAAM[invoerDuur / (invoerGepunteerd ? 1.5 : 1)];
      invoerStatus.textContent = `Duur: ${invoerDuurNaam}${invoerGepunteerd ? ' met punt' : ''}, maat ${invoerMaat + 1}`
        + `${invoerNotenbalk > 1 ? ', onderste balk' : ''}${invoerStem > 1 && invoerNotenbalk === 1 ? ', tweede stem' : ''}`;
      // Niet in beeld: muisinvoer.js leest hier de gekozen duur uit.
      invoerStatus.hidden = true;
      vlak.replaceChildren(invoerbalk, maakToontoetsen(), balk, hint, invoerStatus);
    } else {
      vlak.replaceChildren(invoerbalk, balk, ...(transponeerOpen ? [maakTransponeerPaneel(heeftNoot)] : []));
    }
    markeerSelectie();
  }

  function pas(nieuwePartituur) {
    app.zet({
      partituur: nieuwePartituur,
      meldingen: vernieuwMeldingen(app.stand.meldingen, nieuwePartituur, app.stand.partituur),
    });
    app.meld('kies-noot', { id: gekozen, ids: gekozenIds });
  }

  function ongedaanMaken() {
    if (ongedaan.length === 0) return;
    const huidige = app.stand.partituur;
    const vorige = ongedaan.pop();
    opnieuw.push(huidige);
    bezigMetGeschiedenis = true;
    app.zet({ partituur: vorige, meldingen: vernieuwMeldingen(app.stand.meldingen, vorige, huidige) });
    bezigMetGeschiedenis = false;
    app.meld('kies-noot', { id: gekozen, ids: gekozenIds });
    teken();
  }

  function opnieuwMaken() {
    if (opnieuw.length === 0) return;
    const huidige = app.stand.partituur;
    const volgende = opnieuw.pop();
    ongedaan.push(huidige);
    bezigMetGeschiedenis = true;
    app.zet({ partituur: volgende, meldingen: vernieuwMeldingen(app.stand.meldingen, volgende, huidige) });
    bezigMetGeschiedenis = false;
    app.meld('kies-noot', { id: gekozen, ids: gekozenIds });
    teken();
  }

  app.op('partituur', (partituur) => {
    const vorige = vorigePartituur;
    const bronGewijzigd = vorige
      && partituur
      && JSON.stringify(vorige.bron ?? null) !== JSON.stringify(partituur.bron ?? null);
    const projectReset = projectWerdNetNull;
    projectWerdNetNull = false;
    // app.zet heeft het project al gezet: een ander id betekent dat er een ander bewaard stuk is geopend.
    // Zonder wissen zet ongedaan maken het vorige stuk onder dit project terug.
    const projectId = app.stand.project?.id ?? null;
    const anderProject = projectId !== null && projectId !== vorigProjectId;
    vorigProjectId = projectId;
    if (bronGewijzigd || anderProject || projectReset || !partituur) {
      wisGeschiedenis();
      transponeerOpen = false;
      if (bronGewijzigd || anderProject) {
        gekozen = null;
        gekozenIds = [];
        app.meld('kies-noot', { id: null });
        // Een gekozen maat hoort bij het vorige stuk.
        gekozenMaat = null;
        gekozenTot = null;
        gekozenPartijId = null;
        app.meld('kies-maat', { maat: null });
      }
    } else if (!bezigMetGeschiedenis && vorige) {
      ongedaan.push(vorige);
      if (ongedaan.length > 100) ongedaan.shift();
      opnieuw.length = 0;
    }
    vorigePartituur = partituur;
    teken();
  });
  app.op('project', (project) => {
    vorigProjectId = project?.id ?? null;
    if (project === null) {
      wisGeschiedenis();
      projectWerdNetNull = true;
      queueMicrotask(() => {
        projectWerdNetNull = false;
      });
      teken();
    }
  });
  app.op('kies-noot', ({ id, ids, shiftKey }) => {
    if (shiftKey && id) {
      if (gekozenIds.includes(id)) {
        gekozenIds = gekozenIds.filter((gekozenId) => gekozenId !== id);
        gekozen = gekozenIds.at(-1) ?? null;
      } else {
        gekozenIds = [...gekozenIds, id];
        gekozen = id;
      }
    } else {
      gekozen = id;
      gekozenIds = Array.isArray(ids) ? ids : id ? [id] : [];
    }
    if (id) {
      gekozenMaat = null;
      gekozenPartijId = leesId(id)?.partijId ?? gekozenPartijId;
    }
    // In de invoerstand verplaatst een klik op een noot de cursor daarheen.
    if (invoermodus && id && !ids && !shiftKey) {
      const element = zoekElement(app.stand.partituur, id);
      if (element?.soort === 'noot' || element?.soort === 'rust') zetCursorOp(leesId(id), element);
    }
    teken();
  });
  app.op('klik-noot', ({ id, shiftKey }) => {
    if (!invoermodus) {
      app.meld('kies-noot', { id, shiftKey });
      return;
    }
    const plaats = leesId(id);
    const element = plaats && zoekElement(app.stand.partituur, id);
    if (!plaats || (element?.soort !== 'noot' && element?.soort !== 'rust')) return;
    zetCursorOp(plaats, element);
    teken();
  });
  app.op('kies-maat', ({ maat, tot, partijId }) => {
    if (invoermodus && maat !== invoerMaat) sluitInvoermodus();
    if (partijId) gekozenPartijId = partijId;
    gekozenMaat = maat;
    gekozenTot = tot ?? null;
    teken();
  });
  app.op('start-invoermodus', ({ partijId, maat }) => {
    startInvoermodus(partijId, maat);
  });
  document.addEventListener('keydown', (gebeurtenis) => {
    if (gebeurtenis.target?.closest?.('input, select, textarea, [contenteditable="true"]')) return;
    if (gebeurtenis.key === 'Enter' && gebeurtenis.target?.closest?.('button')) return;
    const partituur = app.stand.partituur;
    const element = gekozen && partituur ? zoekElement(partituur, gekozen) : null;
    const toets = gebeurtenis.key;
    if (invoermodus) {
      let afgehandeld = true;
      if (toets === 'Escape') {
        app.meld('speel-vanaf-maat', { maat: null });
        sluitInvoermodus();
      } else if (toets.toLowerCase() === 'p' && !gebeurtenis.ctrlKey && !gebeurtenis.metaKey && !gebeurtenis.altKey) {
        app.meld('speel-vanaf-maat', { maat: invoerMaat });
      } else if ((gebeurtenis.ctrlKey || gebeurtenis.metaKey) && toets.toLowerCase() === 'z'
        && !gebeurtenis.shiftKey) ongedaanInInvoer();
      else if ((gebeurtenis.ctrlKey || gebeurtenis.metaKey)
        && (toets.toLowerCase() === 'y'
          || (toets.toLowerCase() === 'z' && gebeurtenis.shiftKey))) opnieuwInInvoer();
      else if (gebeurtenis.ctrlKey && DYNAMIEK_SNELTOETSEN[toets]) {
        zetDynamiekBijLaatsteInvoer(DYNAMIEK_SNELTOETSEN[toets]);
      } else if (gebeurtenis.ctrlKey && toets === 'ArrowUp') {
        verschuifLaatsteInvoerOctaaf(1);
      } else if (gebeurtenis.ctrlKey && toets === 'ArrowDown') {
        verschuifLaatsteInvoerOctaaf(-1);
      } else if (gebeurtenis.ctrlKey || gebeurtenis.metaKey) {
        afgehandeld = false;
      } else if (INVOER_DUUR[toets]) zetInvoerDuur(INVOER_DUUR[toets]);
      else if (toets === '.') wisselInvoerPunt();
      else if (ALTER_TOETSEN[toets] !== undefined) kiesInvoerAlter(ALTER_TOETSEN[toets]);
      else if (toets === ' ' || toets.toLowerCase() === 'r') voerRustIn();
      else if (toets.toLowerCase() === 's') zetStaccatoBijLaatsteInvoer();
      else if (toets.toLowerCase() === 't') maakTrioolVanLaatsteInvoer();
      else if (toets === 'Backspace' || toets === 'Delete') verwijderLaatsteInvoer();
      else if (toets === 'ArrowLeft') verplaatsInvoercursor(-1);
      else if (toets === 'ArrowRight') verplaatsInvoercursor(1);
      else if (toets === 'ArrowUp' || toets === 'ArrowDown') {
        const richting = toets === 'ArrowUp' ? 1 : -1;
        if (app.stand.partituur.partijen.length === 1) verschuifLaatsteInvoerHalvetoon(richting);
        else verplaatsInvoercursorNaarPartij(-richting);
      }
      else if (toets === 'Enter') openNootOnderInvoercursor();
      else if (['a', 'b', 'c', 'd', 'e', 'f', 'g'].includes(toets.toLowerCase())) {
        if (gebeurtenis.shiftKey) voerAkkoordNootIn(toets.toUpperCase());
        else voerNootIn(toets.toUpperCase());
      } else afgehandeld = false;
      if (afgehandeld) {
        gebeurtenis.preventDefault();
        gebeurtenis.stopImmediatePropagation();
        return;
      }
    }
    if (toets.toLowerCase() === 'n' && !gebeurtenis.ctrlKey && !gebeurtenis.metaKey && !gebeurtenis.altKey) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      openInvoermodus();
      return;
    }
    if (toets === 'Escape') {
      if (gebeurtenis.ctrlKey || gebeurtenis.metaKey) return;
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      app.meld('kies-noot', { id: null });
      app.meld('kies-maat', { maat: null });
      return;
    }
    if ((gebeurtenis.ctrlKey || gebeurtenis.metaKey) && toets.toLowerCase() === 'c' && gekozenMaat !== null) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      onthoudGekozenMaten();
      return;
    }
    if ((gebeurtenis.ctrlKey || gebeurtenis.metaKey) && toets.toLowerCase() === 'x' && gekozenMaat !== null) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      knipGekozenMaten();
      return;
    }
    if ((gebeurtenis.ctrlKey || gebeurtenis.metaKey) && toets.toLowerCase() === 'v'
      && gekozenMaat !== null && gekopieerdeReeks !== null) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      plakGekopieerdeReeks();
      return;
    }
    // Na maten kopiëren plakt Ctrl+V ook op een gekozen rust of noot, in de maat daarvan.
    if ((gebeurtenis.ctrlKey || gebeurtenis.metaKey) && toets.toLowerCase() === 'v'
      && gekozenMaat === null && gekopieerdeReeks !== null && gekozenIds.length > 0) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      naarMaat();
      plakGekopieerdeReeks();
      return;
    }
    if (toets === 'S' && gebeurtenis.shiftKey && !gebeurtenis.ctrlKey && !gebeurtenis.metaKey && !gebeurtenis.altKey && gekozen !== null && gekozenIds.length === 1 && element) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      pas(element.soort === 'noot' ? splitsNoot(app.stand.partituur, gekozen) : splitsRust(app.stand.partituur, gekozen));
      return;
    }
    if (toets === 'Delete' || toets === 'Backspace') {
      if (gekozenIds.length === 0) {
        if (gekozenMaat === null) return;
        gebeurtenis.preventDefault();
        gebeurtenis.stopImmediatePropagation();
        pas(leegMaten(app.stand.partituur, gekozenMaat, gekozenTot ?? gekozenMaat));
        return;
      }
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      verwijderGekozen();
      return;
    }
    if ((toets === 'ArrowRight' || toets === 'ArrowLeft') && gebeurtenis.altKey && !gebeurtenis.ctrlKey && !gebeurtenis.metaKey && !gebeurtenis.shiftKey && gekozen !== null && gekozenIds.length === 1) {
      const { partijId, maatIndex, elementIndex } = leesId(gekozen);
      const noot = zoekElement(app.stand.partituur, gekozen);
      const richting = toets === 'ArrowRight' ? 1 : -1;
      const maten = app.stand.partituur.partijen.find((p) => p.id === partijId).maten;
      let doelMaatIndex = maatIndex;
      let doelElementIndex = elementIndex + richting;
      let doel = null;
      while (doelMaatIndex >= 0 && doelMaatIndex < maten.length && doel === null) {
        const elementen = maten[doelMaatIndex].elementen;
        while (doelElementIndex >= 0 && doelElementIndex < elementen.length) {
          const element = elementen[doelElementIndex];
          if (element.soort === 'rust' && element.duur === noot.duur) {
            doel = { maatIndex: doelMaatIndex, elementIndex: doelElementIndex };
            break;
          }
          doelElementIndex += richting;
        }
        if (doel === null) {
          doelMaatIndex += richting;
          doelElementIndex = richting === 1 ? 0 : maten[doelMaatIndex]?.elementen.length - 1;
        }
      }
      if (doel !== null) {
        const doelId = 'n-' + partijId + '-' + doel.maatIndex + '-' + doel.elementIndex;
        pas(verplaatsNoot(app.stand.partituur, gekozen, doelId));
        gekozen = doelId;
        gekozenIds = [doelId];
        app.meld('kies-noot', { id: doelId });
      }
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      return;
    }

    if ((toets === 'ArrowLeft' || toets === 'ArrowRight') && !gebeurtenis.altKey) {
      if (gebeurtenis.ctrlKey || gebeurtenis.metaKey || (element?.soort !== 'noot' && element?.soort !== 'rust')) return;
      const gelezen = leesId(gekozen);
      const partij = gelezen && partituur?.partijen.find((kandidaat) => kandidaat.id === gelezen.partijId);
      if (!partij) return;
      const elementen = partij.maten.flatMap((maat, maatIndex) => (
        maat.elementen.map((item, elementIndex) => ({ item, maatIndex, elementIndex }))
      ));
      const huidigeIndex = elementen.findIndex(({ maatIndex, elementIndex }) => (
        maatIndex === gelezen.maatIndex && elementIndex === gelezen.elementIndex
      ));
      const richting = toets === 'ArrowLeft' ? -1 : 1;
      for (let index = huidigeIndex + richting; index >= 0 && index < elementen.length; index += richting) {
        const volgende = elementen[index];
        if (volgende.item.soort !== 'noot' && volgende.item.soort !== 'rust') continue;
        gebeurtenis.preventDefault();
        gebeurtenis.stopImmediatePropagation();
        app.meld('kies-noot', { id: `n-${partij.id}-${volgende.maatIndex}-${volgende.elementIndex}` });
        return;
      }
      return;
    }
    if ((gebeurtenis.ctrlKey || gebeurtenis.metaKey) && toets.toLowerCase() === 'a' && partituur) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      const aantalMaten = Math.max(...partituur.partijen.map((partij) => partij.maten.length));
      app.meld('kies-noot', { id: null });
      app.meld('kies-maat', aantalMaten > 1 ? { maat: 0, tot: aantalMaten - 1 } : { maat: 0 });
      return;
    }
    // Ongedaan maken werkt ook zonder gekozen noot, bijvoorbeeld na een maat invoegen of wissen.
    if (partituur && (gebeurtenis.ctrlKey || gebeurtenis.metaKey) && ['z', 'y'].includes(toets.toLowerCase())) {
      gebeurtenis.preventDefault();
      gebeurtenis.stopImmediatePropagation();
      if (toets.toLowerCase() === 'y' || gebeurtenis.shiftKey) opnieuwMaken();
      else ongedaanMaken();
      return;
    }
    if (gekozenIds.length === 0 || gebeurtenis.ctrlKey || gebeurtenis.metaKey) return;

    let actie = null;
    if (toets === 'ArrowUp') {
      actie = () => pasAlle((partituur, id) => gebeurtenis.shiftKey ? verschuif(partituur, id, 7) : verschuifHalvetoon(partituur, id, 1));
    } else if (toets === 'ArrowDown') {
      actie = () => pasAlle((partituur, id) => gebeurtenis.shiftKey ? verschuif(partituur, id, -7) : verschuifHalvetoon(partituur, id, -1));
    } else if (ALTER_TOETSEN[toets] !== undefined) {
      actie = () => pasAlle((partituur, id) => zetAlter(partituur, id, ALTER_TOETSEN[toets]));
    } else if (DUUR_TOETSEN[toets]) {
      const duur = DUUR[DUUR_TOETSEN[toets]];
      actie = () => pasAlle((partituur, id) => zetDuur(partituur, id, duur));
    } else if (toets === '.') {
      actie = puntBijGekozen;
    } else if (toets.toLowerCase() === 'l') {
      actie = legatoBijGekozen;
    } else if (['a', 'b', 'c', 'd', 'e', 'f', 'g'].includes(toets)
      && !gebeurtenis.ctrlKey && !gebeurtenis.metaKey && !gebeurtenis.altKey
      && !gebeurtenis.shiftKey) {
      actie = () => pasAlle((partituur, id) => nootBijLetter(partituur, id, toets.toUpperCase()));
    } else if (toets.toLowerCase() === 'r') {
      actie = pasMaakRustAlle;
    } else if (toets.toLowerCase() === 's') {
      actie = () => pasAlle((partituur, id) => zetArticulatie(partituur, id, 'staccato'));
    } else if (toets.toLowerCase() === 'a' && gebeurtenis.shiftKey) {
      actie = () => pasAlle((partituur, id) => zetArticulatie(partituur, id, 'accent'));
    } else if (toets.toLowerCase() === 't') {
      actie = pasTriool;
    } else if (toets.toLowerCase() === 'f' && gebeurtenis.shiftKey) {
      actie = () => pasAlle((partituur, id) => zetFermate(partituur, id, !zoekElement(partituur, id).fermate));
    } else if (toets === '~') {
      actie = () => {
        let nieuwePartituur;
        try {
          nieuwePartituur = zetOverbinding(app.stand.partituur, gekozen, !element.overbinding.begin);
        } catch (fout) {
          if (!(fout instanceof Error)) throw fout;
          statusBalk.textContent = fout.message;
          return;
        }
        pas(nieuwePartituur);
      };
    } else if (toets === 'Enter') {
      actie = () => pasAlle((partituur, id) => keurGoed(partituur, id));
    }
    if (!actie) return;
    gebeurtenis.preventDefault();
    gebeurtenis.stopImmediatePropagation();
    actie();
  });
  document.addEventListener('click', (gebeurtenis) => {
    if (!gebeurtenis.shiftKey || gebeurtenis.button !== 0) return;
    const noot = gebeurtenis.target.closest?.('g.note[id^="n-"]');
    if (!noot) return;
    gebeurtenis.preventDefault();
    gebeurtenis.stopImmediatePropagation();
    app.meld('kies-noot', { id: noot.id, shiftKey: true });
  }, true);
  const selectieObserver = new MutationObserver(markeerSelectie);
  selectieObserver.observe(document.body, { childList: true, subtree: true });
  teken();
}
import { SYMBOOL } from "./muzieksymbolen.js";
import { iconSvg } from "../iconen.js";


const KNOPPENBALK_GROEPEN = [
  ["Noot", ["noten invoeren", "heel", "half", "kwart", "achtste", "zestiende", "rust", "punt", "triool"]],
  ["Voortekens", ["kruis", "mol", "herstelling", "dubbelkruis", "dubbelmol"]],
  ["Toonhoogte", ["hoger", "lager", "transponeren"]],
  ["Spelwijze", ["fermate", "staccato", "accent", "tenuto", "overbinding"]],
  ["Maat", ["maat klopt", "maatduur herstellen", "maat verwijderen", "kopieer maat", "knip maat", "maten leegmaken", "maat invoegen", "noten herverdelen", "plak de gekopieerde"]],
  ["Herhaling", ["herhaling begin", "herhaling eind", "hokje 1", "hokje 2"]],
  ["Bewerken", ["ongedaan", "opnieuw", "goedkeuren"]],
];

// Korte label (en eventueel pictogram) per knop in de balk.
const KNOP_LABEL = {
  "noten invoeren": ["Invoeren", "music"],
  heel: ["Heel"], half: ["Half"], kwart: ["Kwart"], achtste: ["Achtste"], zestiende: ["Zestiende"],
  rust: ["Rust"], punt: ["Punt"], triool: ["Triool"],
  kruis: ["Kruis"], mol: ["Mol"], herstelling: ["Herstel"], dubbelkruis: ["Dubbelkruis"], dubbelmol: ["Dubbelmol"],
  hoger: ["Omhoog", "arrow-up"], lager: ["Omlaag", "arrow-down"], transponeren: ["Transpon.", "music"],
  fermate: ["Fermate"], staccato: ["Staccato"], accent: ["Accent"], tenuto: ["Tenuto"], overbinding: ["Overbinding"],
  "maat klopt": ["Maat klopt", "check"],
  "maatduur herstellen": ["Maatduur", "rotate-ccw"],
  "maat verwijderen": ["Maat wissen", "trash-2"],
  "kopieer maat": ["Kopieer", "copy"],
  "knip maat": ["Knip", "scissors"],
  "maten leegmaken": ["Leegmaken", "eraser"],
  "herhaling begin": ["Begin", "repeat"],
  "herhaling eind": ["Eind", "repeat"],
  "maat invoegen": ["Invoegen", "plus"],
  "noten herverdelen": ["Herverdelen", "music"],
  "plak de gekopieerde": ["Plak", "clipboard-paste"],
  "hokje 1": ["1."], "hokje 2": ["2."],
  ongedaan: ["Ongedaan", "undo-2"],
  opnieuw: ["Opnieuw", "redo-2"],
  goedkeuren: ["Goedkeuren", "check-check"],
};

const KNOP_INFO = {
  heel: ["Hele noot", "5", "heel"],
  half: ["Halve noot", "4", "half"],
  kwart: ["Kwartnoot", "3", "kwart"],
  achtste: ["Achtste noot", "2", "achtste"],
  zestiende: ["Zestiende noot", "1", "zestiende"],
  rust: ["Kwartrust", "R", "rustkwart"],
  punt: ["Punt", ".", "punt"],
  kruis: ["Kruis", "+", "kruis"],
  mol: ["Mol", "-", "mol"],
  herstelling: ["Herstellingsteken", "=", "herstellingsteken"],
  dubbelkruis: ["Dubbelkruis", null, "dubbelkruis"],
  dubbelmol: ["Dubbelmol", null, "dubbelmol"],
  fermate: ["Fermate", "Shift + F", "fermate"],
  staccato: ["Staccato", "S", "staccato"],
  accent: ["Accent", "Shift + A", "accent"],
  tenuto: ["Tenuto", null, "tenuto"],
  overbinding: ["Overbinding", null, "overbinding"],
  triool: ["Triool", "T", "triool"],
};

function knopNaam(knop) {
  return `${knop.dataset.actie || ""} ${knop.getAttribute("aria-label") || ""} ${knop.title || ""} ${knop.textContent || ""}`.toLocaleLowerCase("nl");
}

function zoekActie(knop, acties) {
  const naam = knopNaam(knop);
  return acties.find((actie) => naam.includes(actie)) || null;
}

function groepeerEditorKnoppenbalk() {
  const editor = document.querySelector("#editor");
  if (!editor) return;
  let balk = editor.querySelector('[role="toolbar"], .editor-toolbar, .editor-knoppenbalk');
  if (!balk) {
    balk = [...editor.querySelectorAll("div, nav")].find((element) => element.querySelectorAll(":scope > button").length >= 6);
  }
  if (!balk || balk.dataset.gegroepeerd === "true") return;

  const knoppen = [...balk.querySelectorAll("button")];
  const gebruikt = new Set();
  const fragment = document.createDocumentFragment();
  for (const [kop, acties] of KNOPPENBALK_GROEPEN) {
    const groepKnoppen = knoppen.filter((knop) => {
      if (gebruikt.has(knop)) return false;
      const actie = zoekActie(knop, acties);
      if (!actie) return false;
      gebruikt.add(knop);
      const info = KNOP_INFO[actie];
      const [labelTekst, icoon] = KNOP_LABEL[actie] || [null, null];
      let volledig = knop.getAttribute("aria-label") || knop.title || knop.textContent.trim();
      if (actie === "goedkeuren" && !info) volledig = "Alles goedkeuren";
      let voorkant = null;
      if (info) {
        const [naam, sneltoets, symbool] = info;
        // Shift met een letter voert in de invoerstand een akkoordnoot in.
        const werkt = sneltoets && !(balk.dataset.invoer === "true" && sneltoets.startsWith("Shift"));
        volledig = werkt ? `${naam} (${sneltoets})` : naam;
        const waarde = SYMBOOL[symbool];
        voorkant = document.createElement("span");
        voorkant.className = "muzieksymbool";
        if (symbool === "overbinding" || symbool === "triool") voorkant.innerHTML = waarde;
        else voorkant.textContent = waarde;
      } else if (icoon) {
        voorkant = document.createElement("span");
        voorkant.className = "editor-knop__icoon";
        voorkant.innerHTML = iconSvg(icoon, 20);
      }
      knop.title = volledig;
      knop.setAttribute("aria-label", volledig);
      if (labelTekst) {
        const tekst = document.createElement("span");
        tekst.className = "editor-knop__label";
        tekst.textContent = labelTekst;
        knop.replaceChildren(...(voorkant ? [voorkant, tekst] : [tekst]));
        knop.classList.add("editor-knop--kolom");
      } else if (voorkant) {
        knop.replaceChildren(voorkant);
      }
      return true;
    });
    if (!groepKnoppen.length) continue;
    const groep = document.createElement("div");
    groep.className = "editor-knoppengroep";
    const rij = document.createElement("div");
    rij.className = "editor-knoppengroep__knoppen";
    rij.append(...groepKnoppen);
    const label = document.createElement("div");
    label.className = "editor-knoppengroep__kop";
    label.textContent = kop;
    groep.append(rij, label);
    fragment.append(groep);
  }
  if (!gebruikt.size) return;
  const overig = knoppen.filter((knop) => !gebruikt.has(knop));
  // Keuzelijsten (maatsoort, sleutel, toonsoort) en meldregels zijn geen knoppen, maar horen er wel bij:
  // zonder de meldregel ziet de gebruiker niet waarom een bewerking niet lukt.
  const velden = [...balk.querySelectorAll('select, [role="status"]')];
  balk.replaceChildren(fragment, ...overig, ...velden);
  balk.classList.add("editor-knoppenbalk");
  balk.dataset.gegroepeerd = "true";
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", groepeerEditorKnoppenbalk);
  new MutationObserver(groepeerEditorKnoppenbalk).observe(document.documentElement, { childList: true, subtree: true });
}
