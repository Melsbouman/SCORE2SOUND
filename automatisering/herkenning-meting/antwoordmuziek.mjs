// Hulp bij antwoordbladen.mjs: zelf gegenereerde muziek met een vast zaad (als MusicXML), en de vergelijking van een herkende
// partituur met het antwoord, noot voor noot. Alleen rekenwerk, zonder bestanden of andere programma's.

const KWART = 480;
const STAPPEN = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const KRUIZEN = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

// De stukken: samen vier voortekeningen en vier maatsoorten.
export const STUKKEN = [
  { naam: 'c-vierkwarts', kwinten: 0, teller: 4, noemer: 4, symbool: 'common', zaad: 11 },
  { naam: 'd-driekwarts', kwinten: 2, teller: 3, noemer: 4, zaad: 22 },
  { naam: 'es-tweekwarts', kwinten: -3, teller: 2, noemer: 4, zaad: 33 },
  { naam: 'f-zesachtste', kwinten: -1, teller: 6, noemer: 8, zaad: 44 },
];

// Mulberry32: klein en bij hetzelfde zaad altijd dezelfde reeks.
function toeval(zaad) {
  let a = zaad >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function voortekeningAlter(stap, kwinten) {
  if (kwinten > 0 && KRUIZEN.slice(0, kwinten).includes(stap)) return 1;
  if (kwinten < 0 && KRUIZEN.slice(kwinten).includes(stap)) return -1;
  return 0;
}

const TYPEN = { 1920: ['whole', 0], 1440: ['half', 1], 960: ['half', 0], 720: ['quarter', 1], 480: ['quarter', 0], 240: ['eighth', 0], 120: ['16th', 0] };
// Een cel is een rijtje duren; negatief is een rust. `op` zegt op welke plek in de maat (in tikken) de cel mag beginnen.
const ENKEL = [
  { duren: [480], kans: 5 }, { duren: [240, 240], kans: 4 }, { duren: [120, 120, 120, 120], kans: 1.5 }, { duren: [240, 120, 120], kans: 1 },
  { duren: [-240, 240], kans: 1 }, { duren: [-480], kans: 1.2 },
  { duren: [960], kans: 1.5, op: (t) => t % 960 === 0 }, { duren: [720, 240], kans: 1, op: (t) => t % 960 === 0 },
  { duren: [1440], kans: 0.6, op: (t) => t === 0 }, { duren: [1920], kans: 0.4, op: (t) => t === 0 },
  { duren: [-960], kans: 0.6, op: (t, lengte) => t % 960 === 0 && lengte === 1920 },
];
const SAMENGESTELD = [
  { duren: [720], kans: 3 }, { duren: [240, 240, 240], kans: 4 }, { duren: [480, 240], kans: 3 }, { duren: [240, -240, 240], kans: 1 },
  { duren: [-720], kans: 0.8 }, { duren: [1440], kans: 0.5, op: (t) => t === 0 },
];

function vulMaat(kans, lengte, noemer) {
  const uit = [];
  for (let t = 0; t < lengte;) {
    const passend = (noemer === 8 ? SAMENGESTELD : ENKEL).filter((cel) => {
      const duur = cel.duren.reduce((som, d) => som + Math.abs(d), 0);
      return t + duur <= lengte && (!cel.op || cel.op(t, lengte));
    });
    let lot = kans() * passend.reduce((som, cel) => som + cel.kans, 0);
    const cel = passend.find((c) => (lot -= c.kans) < 0) ?? passend[0];
    uit.push(cel.duren);
    t += cel.duren.reduce((som, d) => som + Math.abs(d), 0);
  }
  return uit;
}

// De balken van een cel: noten korter dan een kwart die naast elkaar staan.
function balken(duren, grens) {
  const uit = duren.map(() => []);
  for (const [niveau, hoogste] of [[1, grens], [2, 120]]) {
    let groep = [];
    const sluit = () => {
      if (groep.length > 1) {
        groep.forEach((i, j) => uit[i].push(`<beam number="${niveau}">${j === 0 ? 'begin' : j === groep.length - 1 ? 'end' : 'continue'}</beam>`));
      }
      groep = [];
    };
    duren.forEach((d, i) => { if (d > 0 && d <= hoogste) groep.push(i); else sluit(); });
    sluit();
  }
  return uit;
}

// Een stuk van één partij in de vioolsleutel als MusicXML. Hetzelfde stuk geeft altijd dezelfde tekst.
export function maakMusicXML({ kwinten, teller, noemer, symbool, zaad }, aantalMaten = 28) {
  const kans = toeval(zaad);
  const lengte = (teller * 4 * KWART) / noemer;
  let trede = 4 * 7 + 6; // B4, als octaaf * 7 + stap
  const maten = [];
  for (let m = 0; m < aantalMaten; m += 1) {
    const kop = m === 0
      ? `<attributes><divisions>${KWART}</divisions><key><fifths>${kwinten}</fifths></key><time${symbool ? ` symbol="${symbool}"` : ''}><beats>${teller}</beats><beat-type>${noemer}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`
      : '';
    if (m > 0 && kans() < 0.07) {
      maten.push(`<measure number="${m + 1}"><note><rest measure="yes"/><duration>${lengte}</duration><voice>1</voice></note></measure>`);
      continue;
    }
    const gezet = new Map(); // voortekens die al in deze maat staan
    const noten = [];
    for (const cel of vulMaat(kans, lengte, noemer)) {
      const balk = balken(cel, 240);
      cel.forEach((d, i) => {
        const duur = Math.abs(d);
        const [type, punt] = TYPEN[duur];
        const staart = `<duration>${duur}</duration><voice>1</voice><type>${type}</type>${punt ? '<dot/>' : ''}`;
        if (d < 0) { noten.push(`<note><rest/>${staart}</note>`); return; }
        // Een wandeling met kleine sprongen tussen C4 en A5.
        trede += Math.round((kans() - 0.5) * 6);
        if (trede < 28) trede = 28 + Math.floor(kans() * 4);
        if (trede > 40) trede = 40 - Math.floor(kans() * 4);
        const stap = STAPPEN[trede % 7];
        const octaaf = Math.floor(trede / 7);
        const plek = `${stap}${octaaf}`;
        const geldt = gezet.get(plek) ?? voortekeningAlter(stap, kwinten);
        let alter = geldt;
        if (kans() < 0.1) alter = geldt === 0 ? (kans() < 0.5 ? 1 : -1) : 0;
        const teken = alter === geldt ? '' : `<accidental>${{ '-1': 'flat', 0: 'natural', 1: 'sharp' }[alter]}</accidental>`;
        gezet.set(plek, alter);
        noten.push(`<note><pitch><step>${stap}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octaaf}</octave></pitch>${staart}${teken}${balk[i].join('')}</note>`);
      });
    }
    maten.push(`<measure number="${m + 1}">${kop}${noten.join('')}</measure>`);
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><part-list><score-part id="P1"><part-name></part-name></score-part></part-list>'
    + `<part id="P1">\n${maten.join('\n')}\n</part></score-partwise>\n`;
}

// Alle noten en rusten van de eerste partij op een rij. `teken` zegt of er voor de noot een voorteken staat in een gewone
// notatie: de verhoging wijkt af van wat op die plek al gold.
export function gebeurtenissen(partituur) {
  const uit = [];
  for (const maat of partituur.partijen[0]?.maten ?? []) {
    const gezet = new Map();
    const elementen = maat.elementen.filter((e) => e.soort === 'noot' || e.soort === 'rust')
      .sort((a, b) => a.start - b.start || hoogte(a) - hoogte(b));
    for (const e of elementen) {
      if (e.soort === 'rust') { uit.push({ soort: 'rust', duur: e.heleMaat ? 'maat' : e.duur }); continue; }
      const { stap, alter = 0, octaaf } = e.toonhoogte;
      const plek = `${stap}${octaaf}`;
      const geldt = gezet.get(plek) ?? voortekeningAlter(stap, maat.toonsoort?.kwinten ?? 0);
      gezet.set(plek, alter);
      uit.push({ soort: 'noot', duur: e.duur, stap, alter, octaaf, teken: alter !== geldt });
    }
  }
  return uit;
}

function hoogte(e) {
  return e.toonhoogte ? e.toonhoogte.octaaf * 7 + STAPPEN.indexOf(e.toonhoogte.stap) : 0;
}

// De twee rijen naast elkaar leggen met zo min mogelijk verschil (Needleman-Wunsch), los van de maatstrepen: zo kost een
// gemiste maatstreep niet ook alle noten erna. Geeft paren [antwoord, herkend]; null aan een kant is gemist of extra.
export function lijnUit(antwoord, herkend) {
  // Gehele getallen: de weg terug vergelijkt de kosten precies.
  const GAT = 12;
  const prijs = (a, b) => {
    if (a.soort !== b.soort) return Infinity;
    const duur = a.duur === b.duur ? 0 : 8;
    if (a.soort === 'rust') return duur;
    return duur + (a.stap === b.stap && a.octaaf === b.octaaf ? (a.alter === b.alter ? 0 : 5) : 10);
  };
  const n = antwoord.length;
  const m = herkend.length;
  const kost = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (__, j) => (i === 0 ? j * GAT : j === 0 ? i * GAT : 0)));
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      kost[i][j] = Math.min(kost[i - 1][j - 1] + prijs(antwoord[i - 1], herkend[j - 1]), kost[i - 1][j] + GAT, kost[i][j - 1] + GAT);
    }
  }
  const paren = [];
  for (let i = n, j = m; i > 0 || j > 0;) {
    if (i > 0 && j > 0 && kost[i][j] === kost[i - 1][j - 1] + prijs(antwoord[i - 1], herkend[j - 1])) paren.push([antwoord[--i], herkend[--j]]);
    else if (i > 0 && kost[i][j] === kost[i - 1][j] + GAT) paren.push([antwoord[--i], null]);
    else paren.push([null, herkend[--j]]);
  }
  return paren.reverse();
}

export const VELDEN = ['noten', 'goed', 'hoogte', 'voorteken', 'duur', 'gemist', 'extra', 'rusten', 'rustGoed', 'rustDuur', 'rustGemist', 'rustExtra',
  'tekens', 'tekensGoed', 'maten', 'matenGelezen', 'maatsoortFout', 'toonsoortFout'];

const duurNaam = (duur) => (duur === 'maat' ? 'hele maat' : { 1920: '1/1', 1440: '1/2.', 960: '1/2', 720: '1/4.', 480: '1/4', 360: '1/8.', 240: '1/8', 120: '1/16', 60: '1/32' }[duur] ?? `${duur} tikken`);
const TEKEN = { '-2': 'dubbelmol', '-1': 'mol', 0: 'herstel', 1: 'kruis', 2: 'dubbelkruis' };

// Tellingen van herkend tegen antwoord, en per fout een korte omschrijving met hoe vaak die voorkomt.
export function vergelijkPartituren(antwoord, herkend) {
  const telling = Object.fromEntries(VELDEN.map((veld) => [veld, 0]));
  const fouten = {};
  const fout = (tekst) => { fouten[tekst] = (fouten[tekst] ?? 0) + 1; };
  for (const [a, b] of lijnUit(gebeurtenissen(antwoord), gebeurtenissen(herkend))) {
    if (a) {
      telling[a.soort === 'noot' ? 'noten' : 'rusten'] += 1;
      if (a.teken) telling.tekens += 1;
    }
    if (!b) {
      telling[a.soort === 'noot' ? 'gemist' : 'rustGemist'] += 1;
      fout(`gemist: ${a.soort} ${duurNaam(a.duur)}`);
    } else if (!a) {
      telling[b.soort === 'noot' ? 'extra' : 'rustExtra'] += 1;
      fout(`extra: ${b.soort} ${duurNaam(b.duur)}`);
    } else if (a.soort === 'rust') {
      if (a.duur === b.duur) telling.rustGoed += 1;
      else { telling.rustDuur += 1; fout(`rustduur: ${duurNaam(a.duur)} gelezen als ${duurNaam(b.duur)}`); }
    } else {
      const trede = (e) => e.octaaf * 7 + STAPPEN.indexOf(e.stap);
      const verschil = trede(b) - trede(a);
      if (verschil) {
        telling.hoogte += 1;
        fout(`toonhoogte: ${Math.abs(verschil)} ${Math.abs(verschil) === 1 ? 'trede' : 'treden'} te ${verschil > 0 ? 'hoog' : 'laag'}`);
      } else if (a.alter !== b.alter) {
        telling.voorteken += 1;
        fout(`voorteken: ${TEKEN[a.alter]}${a.teken ? ' (teken bij de noot)' : ''} gelezen als ${TEKEN[b.alter]}`);
      }
      if (a.duur !== b.duur) { telling.duur += 1; fout(`duur: ${duurNaam(a.duur)} gelezen als ${duurNaam(b.duur)}`); }
      if (!verschil && a.alter === b.alter) {
        if (a.teken) telling.tekensGoed += 1;
        if (a.duur === b.duur) telling.goed += 1;
      }
    }
  }
  const soll = antwoord.partijen[0].maten[0];
  const maten = herkend.partijen[0]?.maten ?? [];
  telling.maten = antwoord.partijen[0].maten.length;
  telling.matenGelezen = maten.length;
  for (const maat of maten) {
    const { teller, noemer } = maat.maatsoort ?? {};
    if (teller !== soll.maatsoort.teller || noemer !== soll.maatsoort.noemer) {
      telling.maatsoortFout += 1;
      fout(`maatsoort (per maat): ${soll.maatsoort.teller}/${soll.maatsoort.noemer} gelezen als ${teller}/${noemer}`);
    }
    if ((maat.toonsoort?.kwinten ?? 0) !== soll.toonsoort.kwinten) {
      telling.toonsoortFout += 1;
      fout(`voortekening (per maat): ${soll.toonsoort.kwinten} gelezen als ${maat.toonsoort?.kwinten ?? 0}`);
    }
  }
  return { telling, fouten };
}
