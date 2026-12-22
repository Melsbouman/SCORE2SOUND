// Een eigen decoder voor JBIG2 (ITU-T T.88) zoals het in pdf's zit (/JBIG2Decode, met of zonder /JBIG2Globals), zonder
// bibliotheken: draait in de browser en in Node. De uitkomst is een beeld met 1 voor zwart en 0 voor wit.
// Wat hij kan: generieke gebieden (rekenkundig en MMR), symboolwoordenboeken en tekstgebieden (rekenkundig gecodeerd, ook met
// verfijning van symbolen). Wat niet: Huffmancodering, halftoongebieden en losse verfijningsgebieden; dan geeft hij een fout.
import { decodeerG4 } from './ccitt.mjs';

const MAX_PIXELS = 100e6;
const nietOndersteund = (wat) => new Error(`JBIG2: ${wat} lezen we nog niet`);

function maakBeeld(breedte, hoogte, standaard = 0) {
  if (!(breedte >= 0 && hoogte >= 0 && breedte * hoogte <= MAX_PIXELS)) throw new Error('JBIG2: onmogelijke afmetingen');
  const pixels = new Uint8Array(breedte * hoogte);
  if (standaard) pixels.fill(1);
  return { breedte, hoogte, pixels };
}

// Combinatieoperatoren: 0 = of, 1 = en, 2 = xof, 3 = xnof, 4 = vervangen.
function combineer(doel, bron, x0, y0, operator) {
  const vanY = Math.max(0, -y0);
  const totY = Math.min(bron.hoogte, doel.hoogte - y0);
  const vanX = Math.max(0, -x0);
  const totX = Math.min(bron.breedte, doel.breedte - x0);
  for (let y = vanY; y < totY; y += 1) {
    const bronRij = y * bron.breedte;
    const doelRij = (y + y0) * doel.breedte + x0;
    for (let x = vanX; x < totX; x += 1) {
      const s = bron.pixels[bronRij + x];
      const i = doelRij + x;
      if (operator === 0) doel.pixels[i] |= s;
      else if (operator === 1) doel.pixels[i] &= s;
      else if (operator === 2) doel.pixels[i] ^= s;
      else if (operator === 3) doel.pixels[i] = 1 ^ doel.pixels[i] ^ s;
      else doel.pixels[i] = s;
    }
  }
}

// ---- De rekenkundige decoder (MQ, bijlage E) ----

// Tabel E.1: Qe, volgende toestand na het waarschijnlijke en na het onwaarschijnlijke symbool, en of de betekenis wisselt.
const QE = [
  0x5601, 0x3401, 0x1801, 0x0ac1, 0x0521, 0x0221, 0x5601, 0x5401, 0x4801, 0x3801, 0x3001, 0x2401, 0x1c01, 0x1601, 0x5601, 0x5401,
  0x5101, 0x4801, 0x3801, 0x3401, 0x3001, 0x2801, 0x2401, 0x2201, 0x1c01, 0x1801, 0x1601, 0x1401, 0x1201, 0x1101, 0x0ac1, 0x09c1,
  0x08a1, 0x0521, 0x0441, 0x02a1, 0x0221, 0x0141, 0x0111, 0x0085, 0x0049, 0x0025, 0x0015, 0x0009, 0x0005, 0x0001, 0x5601,
];
const NMPS = [
  1, 2, 3, 4, 5, 38, 7, 8, 9, 10, 11, 12, 13, 29, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33,
  34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 45, 46,
];
const NLPS = [
  1, 6, 9, 12, 29, 33, 6, 14, 14, 14, 17, 18, 20, 21, 14, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
  31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 46,
];
const WISSEL = new Set([0, 6, 14]);

// Een context is één byte: de toestand (bits 1 t/m 6) en het waarschijnlijke symbool (bit 0).
export function maakMq(data) {
  let plek = 0;
  let c = (data.length ? data[0] : 0xff) << 16;
  let ct = 0;
  let a = 0x8000;
  const byteIn = () => {
    const b = plek < data.length ? data[plek] : 0xff;
    const volgende = plek + 1 < data.length ? data[plek + 1] : 0xff;
    if (b === 0xff) {
      if (volgende > 0x8f) {
        c = (c + 0xff00) >>> 0;
        ct = 8;
      } else {
        plek += 1;
        c = (c + (volgende << 9)) >>> 0;
        ct = 7;
      }
    } else {
      plek += 1;
      c = (c + (volgende << 8)) >>> 0;
      ct = 8;
    }
  };
  byteIn();
  c = (c << 7) >>> 0;
  ct -= 7;
  return function decodeer(contexten, index) {
    const toestand = contexten[index] >> 1;
    let mps = contexten[index] & 1;
    const qe = QE[toestand];
    a -= qe;
    let onder = false;
    if ((c >>> 16) < qe) onder = true;
    else {
      c = (c - (qe << 16)) >>> 0;
      if (a & 0x8000) return mps;
    }
    let bit;
    // Het kleinste deelinterval hoort normaal bij het onwaarschijnlijke symbool; is a kleiner dan qe, dan andersom.
    if ((a < qe) !== onder) {
      bit = 1 - mps;
      if (WISSEL.has(toestand)) mps = 1 - mps;
      contexten[index] = (NLPS[toestand] << 1) | mps;
    } else {
      bit = mps;
      contexten[index] = (NMPS[toestand] << 1) | mps;
    }
    if (onder) a = qe;
    do {
      if (ct === 0) byteIn();
      a <<= 1;
      c = (c << 1) >>> 0;
      ct -= 1;
    } while (!(a & 0x8000));
    return bit;
  };
}

// Een geheel getal (bijlage A); null is OOB (einde van een reeks).
function leesGetal(mq, contexten) {
  let vorige = 1;
  const bit = () => {
    const d = mq(contexten, vorige);
    vorige = vorige < 256 ? (vorige << 1) | d : (((vorige << 1) | d) & 511) | 256;
    return d;
  };
  const bits = (n) => {
    let uit = 0;
    for (let i = 0; i < n; i += 1) uit = uit * 2 + bit();
    return uit;
  };
  const teken = bit();
  let waarde;
  if (!bit()) waarde = bits(2);
  else if (!bit()) waarde = bits(4) + 4;
  else if (!bit()) waarde = bits(6) + 20;
  else if (!bit()) waarde = bits(8) + 84;
  else if (!bit()) waarde = bits(12) + 340;
  else waarde = bits(32) + 4436;
  if (!teken) return waarde;
  return waarde === 0 ? null : -waarde;
}

// Het nummer van een symbool (bijlage A.3).
function leesId(mq, contexten, lengte) {
  let vorige = 1;
  for (let i = 0; i < lengte; i += 1) vorige = (vorige << 1) | mq(contexten, vorige);
  return vorige - (1 << lengte);
}

const codeLengte = (aantal) => {
  let lengte = 0;
  while ((1 << lengte) < aantal) lengte += 1;
  return lengte;
};

// ---- Generieke gebieden (6.2) ----

// Per sjabloon: de rij twee erboven (tot en met x+r2, b2 pixels), de rij erboven (x+r1, b1 pixels), n pixels links in de eigen
// rij, de vaste plek van de meeschuivende pixels (AT) en de context voor 'deze rij is gelijk aan de vorige'.
export const SJABLONEN = [
  { r2: 2, b2: 5, r1: 3, b1: 7, n: 4, at: [[3, -1], [-3, -1], [2, -2], [-2, -2]], atBit: [4, 10, 11, 15], gelijk: 0x9b25 },
  { r2: 2, b2: 4, r1: 3, b1: 6, n: 3, at: [[3, -1]], atBit: [3], gelijk: 0x0795 },
  { r2: 1, b2: 3, r1: 2, b1: 5, n: 2, at: [[2, -1]], atBit: [2], gelijk: 0x00e5 },
  { r2: 0, b2: 0, r1: 2, b1: 6, n: 4, at: [[2, -1]], atBit: [4], gelijk: 0x0195 },
];

export function decodeerGeneriek(mq, contexten, breedte, hoogte, sjabloon, at, tpgd = false) {
  const beeld = maakBeeld(breedte, hoogte);
  const { pixels } = beeld;
  const { r2, b2, r1, b1, n, atBit, gelijk, at: vast } = SJABLONEN[sjabloon];
  // AT-pixels die niet op hun gewone plek staan, halen we apart op.
  const los = at.map(([dx, dy], i) => ({ dx, dy, bit: atBit[i] })).filter((p, i) => p.dx !== vast[i][0] || p.dy !== vast[i][1]);
  const losMasker = ~los.reduce((som, p) => som | (1 << p.bit), 0);
  const pixel = (x, y) => (x < 0 || x >= breedte || y < 0 ? 0 : pixels[y * breedte + x]);
  const m2 = (1 << b2) - 1;
  const m1 = (1 << b1) - 1;
  const m0 = (1 << n) - 1;
  const leeg = new Uint8Array(breedte);
  let vorige = 0;
  for (let y = 0; y < hoogte; y += 1) {
    if (tpgd) {
      vorige ^= mq(contexten, gelijk);
      if (vorige) {
        if (y > 0) pixels.copyWithin(y * breedte, (y - 1) * breedte, y * breedte);
        continue;
      }
    }
    const rij2 = y >= 2 ? pixels.subarray((y - 2) * breedte, (y - 1) * breedte) : leeg;
    const rij1 = y >= 1 ? pixels.subarray((y - 1) * breedte, y * breedte) : leeg;
    const begin = y * breedte;
    let w2 = 0;
    let w1 = 0;
    let w0 = 0;
    for (let x = 0; x < r2; x += 1) w2 = (w2 << 1) | (x < breedte ? rij2[x] : 0);
    for (let x = 0; x < r1; x += 1) w1 = (w1 << 1) | (x < breedte ? rij1[x] : 0);
    for (let x = 0; x < breedte; x += 1) {
      if (b2) w2 = ((w2 << 1) | (x + r2 < breedte ? rij2[x + r2] : 0)) & m2;
      w1 = ((w1 << 1) | (x + r1 < breedte ? rij1[x + r1] : 0)) & m1;
      let context = (w2 << (b1 + n)) | (w1 << n) | w0;
      if (los.length) {
        context &= losMasker;
        for (const p of los) context |= pixel(x + p.dx, y + p.dy) << p.bit;
      }
      const bit = mq(contexten, context);
      pixels[begin + x] = bit;
      w0 = ((w0 << 1) | bit) & m0;
    }
  }
  return beeld;
}

// ---- Verfijning (6.3): een beeld coderen ten opzichte van een referentiebeeld ----

export function decodeerVerfijning(mq, contexten, breedte, hoogte, sjabloon, referentie, dx, dy, at) {
  const beeld = maakBeeld(breedte, hoogte);
  const van = (bron, x, y) => (x < 0 || x >= bron.breedte || y < 0 || y >= bron.hoogte ? 0 : bron.pixels[y * bron.breedte + x]);
  const [[a1x, a1y], [a2x, a2y]] = sjabloon === 0 ? at : [[-1, -1], [-1, -1]];
  for (let y = 0; y < hoogte; y += 1) {
    for (let x = 0; x < breedte; x += 1) {
      const rx = x - dx;
      const ry = y - dy;
      const nu = (px, py) => van(beeld, x + px, y + py);
      const ref = (px, py) => van(referentie, rx + px, ry + py);
      const eigen = sjabloon === 0
        ? (nu(a1x, a1y) << 3) | (nu(0, -1) << 2) | (nu(1, -1) << 1) | nu(-1, 0)
        : (nu(-1, -1) << 3) | (nu(0, -1) << 2) | (nu(1, -1) << 1) | nu(-1, 0);
      const context = sjabloon === 0
        ? (eigen << 9) | (van(referentie, rx + a2x, ry + a2y) << 8) | (ref(0, -1) << 7) | (ref(1, -1) << 6) | (ref(-1, 0) << 5)
          | (ref(0, 0) << 4) | (ref(1, 0) << 3) | (ref(-1, 1) << 2) | (ref(0, 1) << 1) | ref(1, 1)
        : (eigen << 6) | (ref(0, -1) << 5) | (ref(-1, 0) << 4) | (ref(0, 0) << 3) | (ref(1, 0) << 2) | (ref(0, 1) << 1) | ref(1, 1);
      beeld.pixels[y * breedte + x] = mq(contexten, context);
    }
  }
  return beeld;
}

// ---- Tekstgebieden (6.4) ----

const maakTekstContexten = (lengte) => ({
  dt: new Uint8Array(512), fs: new Uint8Array(512), ds: new Uint8Array(512), it: new Uint8Array(512), ri: new Uint8Array(512),
  rdw: new Uint8Array(512), rdh: new Uint8Array(512), rdx: new Uint8Array(512), rdy: new Uint8Array(512),
  id: new Uint8Array(2 << lengte),
});

function decodeerTekst(mq, p) {
  const { contexten: ctx, symbolen, aantal, stroken, hoek, gedraaid, lengte } = p;
  const beeld = maakBeeld(p.breedte, p.hoogte, p.standaard);
  let strookT = -leesGetal(mq, ctx.dt) * stroken;
  let eersteS = 0;
  let gedaan = 0;
  let leegte = 0;
  while (gedaan < aantal) {
    strookT += leesGetal(mq, ctx.dt) * stroken;
    eersteS += leesGetal(mq, ctx.fs);
    let s = eersteS;
    let eerste = true;
    const voor = gedaan;
    for (;;) {
      if (!eerste) {
        const stap = leesGetal(mq, ctx.ds);
        if (stap === null) break;
        s += stap + p.verschuiving;
      }
      eerste = false;
      if (gedaan >= aantal) break;
      const t = strookT + (stroken === 1 ? 0 : leesGetal(mq, ctx.it));
      let symbool = symbolen[leesId(mq, ctx.id, lengte)];
      if (!symbool) throw new Error('JBIG2: onbekend symbool');
      if (p.verfijnen && leesGetal(mq, ctx.ri)) {
        const rdw = leesGetal(mq, ctx.rdw);
        const rdh = leesGetal(mq, ctx.rdh);
        const rdx = leesGetal(mq, ctx.rdx);
        const rdy = leesGetal(mq, ctx.rdy);
        symbool = decodeerVerfijning(mq, p.verfijnContexten, symbool.breedte + rdw, symbool.hoogte + rdh, p.verfijnSjabloon,
          symbool, (rdw >> 1) + rdx, (rdh >> 1) + rdy, p.verfijnAt);
      }
      const { breedte: w, hoogte: h } = symbool;
      // Hoek: 0 linksonder, 1 linksboven, 2 rechtsonder, 3 rechtsboven.
      const rechts = hoek >= 2;
      const onder = (hoek & 1) === 0;
      if (!gedraaid && rechts) s += w - 1;
      if (gedraaid && onder) s += h - 1;
      const x = gedraaid ? t : s;
      const y = gedraaid ? s : t;
      combineer(beeld, symbool, rechts ? x - w + 1 : x, onder ? y - h + 1 : y, p.operator);
      if (!gedraaid && !rechts) s += w - 1;
      if (gedraaid && !onder) s += h - 1;
      gedaan += 1;
    }
    // Kapotte gegevens: niet eindeloos lege stroken blijven lezen.
    leegte = gedaan === voor ? leegte + 1 : 0;
    if (leegte > 1000) throw new Error('JBIG2: kapot tekstgebied');
  }
  return beeld;
}

// ---- Segmenten (7) ----

const u32 = (d, i) => ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
const i8 = (b) => (b << 24) >> 24;
const leesAt = (data, plek, aantal) => Array.from({ length: aantal }, (_, k) => [i8(data[plek + 2 * k]), i8(data[plek + 2 * k + 1])]);

function leesSegmenten(data) {
  const uit = [];
  let i = 0;
  while (i + 11 <= data.length) {
    const nummer = u32(data, i);
    const vlaggen = data[i + 4];
    const type = vlaggen & 63;
    i += 5;
    let aantal = data[i] >> 5;
    if (aantal === 7) {
      aantal = u32(data, i) & 0x1fffffff;
      i += 4 + Math.ceil((aantal + 1) / 8);
    } else i += 1;
    const maat = nummer <= 256 ? 1 : nummer <= 65536 ? 2 : 4;
    if (aantal * maat > data.length - i) break;
    const verwijst = [];
    for (let k = 0; k < aantal; k += 1) {
      let waarde = 0;
      for (let m = 0; m < maat; m += 1) waarde = waarde * 256 + data[i++];
      verwijst.push(waarde);
    }
    i += vlaggen & 64 ? 4 : 1;
    let lengte = u32(data, i);
    i += 4;
    if (lengte === 0xffffffff) {
      // Onbekende lengte (alleen een direct generiek gebied): zoek het eindteken; daarna volgt het aantal rijen.
      const mmr = data[i + 17] & 1;
      let eind = i + 18;
      while (eind + 1 < data.length && !(data[eind] === (mmr ? 0 : 0xff) && data[eind + 1] === (mmr ? 0 : 0xac))) eind += 1;
      lengte = eind + 6 - i;
    }
    uit.push({ nummer, type, verwijst, data: data.subarray(i, i + lengte) });
    i += lengte;
    if (type === 51) break;
  }
  return uit;
}

const leesGebied = (d) => ({ breedte: u32(d, 0), hoogte: u32(d, 4), x: u32(d, 8), y: u32(d, 12), operator: d[16] & 7 });

function generiekSegment(data) {
  const gebied = leesGebied(data);
  const vlaggen = data[17];
  if (vlaggen & 1) {
    const beeld = maakBeeld(gebied.breedte, gebied.hoogte);
    beeld.pixels.set(decodeerG4(data.subarray(18), gebied.breedte, gebied.hoogte));
    return { gebied, beeld };
  }
  if (vlaggen & 16) throw nietOndersteund('een uitgebreid sjabloon');
  const sjabloon = (vlaggen >> 1) & 3;
  const aantalAt = sjabloon === 0 ? 4 : 1;
  const at = leesAt(data, 18, aantalAt);
  const mq = maakMq(data.subarray(18 + 2 * aantalAt));
  // Bij een onbekende lengte staat het echte aantal rijen achteraan.
  const slot = data.length >= 6 && data[data.length - 6] === 0xff && data[data.length - 5] === 0xac ? u32(data, data.length - 4) : null;
  const hoogte = slot !== null && slot < gebied.hoogte ? slot : gebied.hoogte;
  return { gebied, beeld: decodeerGeneriek(mq, new Uint8Array(65536), gebied.breedte, hoogte, sjabloon, at, !!(vlaggen & 8)) };
}

// De symbolen en bewaarde contexten van de segmenten waarnaar verwezen wordt.
function invoerVan(segment, woordenboeken) {
  const symbolen = [];
  let contexten = null;
  for (const nummer of segment.verwijst) {
    const woordenboek = woordenboeken.get(nummer);
    if (!woordenboek) continue;
    for (const symbool of woordenboek.symbolen) symbolen.push(symbool);
    contexten = woordenboek.contexten ?? contexten;
  }
  return { symbolen, contexten };
}

function symboolSegment(segment, woordenboeken) {
  const { data } = segment;
  const vlaggen = (data[0] << 8) | data[1];
  if (vlaggen & 1) throw nietOndersteund('Huffmancodering');
  const verfijnen = !!(vlaggen & 2);
  const sjabloon = (vlaggen >> 10) & 3;
  const verfijnSjabloon = (vlaggen >> 12) & 1;
  let plek = 2;
  const aantalAt = sjabloon === 0 ? 4 : 1;
  const at = leesAt(data, plek, aantalAt);
  plek += 2 * aantalAt;
  let verfijnAt = null;
  if (verfijnen && verfijnSjabloon === 0) {
    verfijnAt = leesAt(data, plek, 2);
    plek += 4;
  }
  const uitvoer = u32(data, plek);
  const nieuwAantal = u32(data, plek + 4);
  if (nieuwAantal > 500000) throw new Error('JBIG2: te veel symbolen');
  const invoer = invoerVan(segment, woordenboeken);
  const mq = maakMq(data.subarray(plek + 8));
  const hergebruik = vlaggen & 256 ? invoer.contexten : null;
  const generiek = hergebruik ? hergebruik.generiek.slice() : new Uint8Array(65536);
  const verfijnContexten = hergebruik ? hergebruik.verfijn.slice() : new Uint8Array(8192);
  const lengte = codeLengte(invoer.symbolen.length + nieuwAantal);
  const tekst = verfijnen ? maakTekstContexten(lengte) : null;
  const dh = new Uint8Array(512);
  const dw = new Uint8Array(512);
  const ex = new Uint8Array(512);
  const ai = new Uint8Array(512);
  const alle = [...invoer.symbolen];
  const totaal = alle.length + nieuwAantal;
  let hoogte = 0;
  let pixels = 0;
  while (alle.length < totaal) {
    hoogte += leesGetal(mq, dh);
    let breedte = 0;
    for (;;) {
      const stap = leesGetal(mq, dw);
      if (stap === null) break;
      breedte += stap;
      pixels += breedte * hoogte + 1;
      if (alle.length >= totaal || pixels > MAX_PIXELS) throw new Error('JBIG2: kapot symboolwoordenboek');
      if (!verfijnen) {
        alle.push(decodeerGeneriek(mq, generiek, breedte, hoogte, sjabloon, at));
        continue;
      }
      // Een nieuw symbool uit bestaande: één verfijnd symbool, of een klein tekstgebied van meerdere.
      const aantal = leesGetal(mq, ai);
      if (aantal > 1) {
        alle.push(decodeerTekst(mq, {
          contexten: tekst, symbolen: alle, aantal, stroken: 1, hoek: 1, gedraaid: false, lengte, breedte, hoogte, standaard: 0,
          operator: 0, verschuiving: 0, verfijnen: true, verfijnContexten, verfijnSjabloon, verfijnAt,
        }));
      } else {
        const bron = alle[leesId(mq, tekst.id, lengte)];
        const dx = leesGetal(mq, tekst.rdx);
        const dy = leesGetal(mq, tekst.rdy);
        if (!bron) throw new Error('JBIG2: onbekend symbool');
        alle.push(decodeerVerfijning(mq, verfijnContexten, breedte, hoogte, verfijnSjabloon, bron, dx, dy, verfijnAt));
      }
    }
  }
  // Welke symbolen (oude en nieuwe) dit woordenboek doorgeeft: om en om een reeks niet en wel.
  const symbolen = [];
  let index = 0;
  let wel = false;
  let leeg = 0;
  while (index < alle.length) {
    const reeks = leesGetal(mq, ex);
    leeg = reeks ? 0 : leeg + 1;
    if (reeks === null || reeks < 0 || leeg > 1) throw new Error('JBIG2: kapot symboolwoordenboek');
    if (wel) for (let k = index; k < Math.min(alle.length, index + reeks); k += 1) symbolen.push(alle[k]);
    index += reeks;
    wel = !wel;
  }
  if (symbolen.length !== uitvoer) throw new Error('JBIG2: kapot symboolwoordenboek');
  return { symbolen, contexten: vlaggen & 512 ? { generiek, verfijn: verfijnContexten } : null };
}

function tekstSegment(segment, woordenboeken) {
  const { data } = segment;
  const gebied = leesGebied(data);
  const vlaggen = (data[17] << 8) | data[18];
  if (vlaggen & 1) throw nietOndersteund('Huffmancodering');
  const verfijnen = !!(vlaggen & 2);
  const verfijnSjabloon = vlaggen >>> 15;
  let plek = 19;
  let verfijnAt = null;
  if (verfijnen && verfijnSjabloon === 0) {
    verfijnAt = leesAt(data, plek, 2);
    plek += 4;
  }
  const aantal = u32(data, plek);
  if (aantal > 5e6) throw new Error('JBIG2: te veel symbolen');
  const { symbolen } = invoerVan(segment, woordenboeken);
  const lengte = codeLengte(symbolen.length);
  const verschuiving = (vlaggen >> 10) & 31;
  const beeld = decodeerTekst(maakMq(data.subarray(plek + 4)), {
    contexten: maakTekstContexten(lengte), symbolen, aantal, lengte, verfijnen, verfijnSjabloon, verfijnAt,
    verfijnContexten: new Uint8Array(8192), breedte: gebied.breedte, hoogte: gebied.hoogte,
    stroken: 1 << ((vlaggen >> 2) & 3), hoek: (vlaggen >> 4) & 3, gedraaid: !!(vlaggen & 64), operator: (vlaggen >> 7) & 3,
    standaard: (vlaggen >> 9) & 1, verschuiving: verschuiving > 15 ? verschuiving - 32 : verschuiving,
  });
  return { gebied, beeld };
}

// De bladzijde van een /JBIG2Decode-stroom. globals zijn de segmenten uit /JBIG2Globals (of niets).
// Geeft { breedte, hoogte, pixels } met 1 voor zwart.
export function decodeerJbig2(data, globals = null) {
  const segmenten = [...(globals ? leesSegmenten(globals) : []), ...leesSegmenten(data)];
  const woordenboeken = new Map();
  let blad = null;
  let onbekendeHoogte = false;
  for (const segment of segmenten) {
    const { type, data: d } = segment;
    if (type === 48) {
      const breedte = u32(d, 0);
      const hoogte = u32(d, 4);
      onbekendeHoogte = hoogte === 0xffffffff;
      blad = maakBeeld(breedte, onbekendeHoogte ? 0 : hoogte, (d[16] >> 2) & 1);
      blad.standaard = (d[16] >> 2) & 1;
    } else if (type === 0) {
      woordenboeken.set(segment.nummer, symboolSegment(segment, woordenboeken));
    } else if (type === 6 || type === 7 || type === 38 || type === 39) {
      if (!blad) throw new Error('JBIG2: gebied zonder bladzijde');
      const { gebied, beeld } = type >= 38 ? generiekSegment(d) : tekstSegment(segment, woordenboeken);
      if (onbekendeHoogte && gebied.y + beeld.hoogte > blad.hoogte) {
        const groter = maakBeeld(blad.breedte, gebied.y + beeld.hoogte, blad.standaard);
        groter.pixels.set(blad.pixels);
        blad = { ...groter, standaard: blad.standaard };
      }
      combineer(blad, beeld, gebied.x, gebied.y, gebied.operator);
    } else if (type === 4 || type === 36) {
      throw nietOndersteund('tussengebieden');
    } else if (type === 20 || type === 22 || type === 23) {
      throw nietOndersteund('halftoongebieden');
    } else if (type === 40 || type === 42 || type === 43) {
      throw nietOndersteund('verfijningsgebieden');
    }
  }
  if (!blad) throw new Error('JBIG2: geen bladzijde');
  return { breedte: blad.breedte, hoogte: blad.hoogte, pixels: blad.pixels };
}
