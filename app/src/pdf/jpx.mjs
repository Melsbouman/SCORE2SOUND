// Een eigen kleine JPEG 2000-decoder (ISO 15444-1) voor gescande pdf's: codestream (los of in een JP2-bestand) naar grijswaarden.
// Niet gelezen, met een foutmelding: bijzondere codeerstijlen, POC, RGN, verplaatste pakketkoppen (PPM, PPT), en volgordes op
// plaats (RPCL, PCRL, CPRL) met meer dan één precinct per niveau.
import { decodeerBlok } from './jpx-blok.mjs';
import { golfStap } from './jpx-golf.mjs';
import { grijsVanCmyk, grijsVanRgb } from './kleuren.mjs';

const deel = (a, b) => Math.ceil(a / b);
const nietGelezen = (wat) => { throw new Error(`JPEG 2000 met ${wat} lezen we niet`); };

// ---- Hoofdmarkeringen ----

function leesStijl(d, plek, metPrecincten) {
  const stijl = { niveaus: d[plek], xcb: (d[plek + 1] & 15) + 2, ycb: (d[plek + 2] & 15) + 2, verliesvrij: d[plek + 4] === 1 };
  if (d[plek + 3]) nietGelezen('een bijzondere codeerstijl');
  stijl.precincten = Array.from({ length: stijl.niveaus + 1 }, (_, r) => (metPrecincten ? [d[plek + 5 + r] & 15, d[plek + 5 + r] >> 4] : [15, 15]));
  return stijl;
}

function leesKwantisatie(d, van, tot) {
  const soort = d[van] & 31;
  const stappen = [];
  if (soort === 0) for (let p = van + 1; p < tot; p += 1) stappen.push([d[p] >> 3, 0]);
  else for (let p = van + 1; p + 1 < tot; p += 2) stappen.push([d[p] >> 3, ((d[p] & 7) << 8) | d[p + 1]]);
  return { soort, bewaak: d[van] >> 5, stappen };
}

// Eén markeringssegment in de instellingen verwerken (in de hoofdkop of in de kop van een tegeldeel).
function verwerk(inst, d, merk, van, tot) {
  const ruim = inst.onderdelen > 256;
  const onderdeel = (p) => (ruim ? (d[p] << 8) | d[p + 1] : d[p]);
  const na = ruim ? 2 : 1;
  if (merk === 0xff52) {
    Object.assign(inst, { sop: Boolean(d[van] & 2), eph: Boolean(d[van] & 4), volgorde: d[van + 1], lagen: (d[van + 2] << 8) | d[van + 3], mct: d[van + 4] });
    inst.stijl = leesStijl(d, van + 5, Boolean(d[van] & 1));
  } else if (merk === 0xff53) inst.stijlVan.set(onderdeel(van), leesStijl(d, van + na + 1, Boolean(d[van + na] & 1)));
  else if (merk === 0xff5c) inst.kwantisatie = leesKwantisatie(d, van, tot);
  else if (merk === 0xff5d) inst.kwantisatieVan.set(onderdeel(van), leesKwantisatie(d, van + na, tot));
  else if ([0xff5e, 0xff5f, 0xff60, 0xff61].includes(merk)) nietGelezen('RGN, POC of verplaatste pakketkoppen');
}

function leesCodestream(d) {
  let plek = d.findIndex((b, i) => b === 0xff && d[i + 1] === 0x4f && d[i + 2] === 0xff && d[i + 3] === 0x51);
  if (plek < 0) throw new Error('geen JPEG 2000-codestream');
  const u16 = (p) => (d[p] << 8) | d[p + 1];
  const u32 = (p) => u16(p) * 65536 + u16(p + 2);
  const kop = { stijlVan: new Map(), kwantisatieVan: new Map() };
  const tegels = new Map();
  plek += 2;
  while (plek + 4 <= d.length && u16(plek) !== 0xffd9) {
    const merk = u16(plek);
    if (merk === 0xff90) {
      // Een tegeldeel: eigen markeringen tot SOD, daarna de pakketten.
      const nummer = u16(plek + 4);
      const eind = u32(plek + 6) ? plek + u32(plek + 6) : d.length;
      if (!tegels.has(nummer)) tegels.set(nummer, { inst: { ...kop, stijlVan: new Map(kop.stijlVan), kwantisatieVan: new Map(kop.kwantisatieVan) }, delen: [] });
      const tegel = tegels.get(nummer);
      let p = plek + 12;
      while (p < eind && u16(p) !== 0xff93) {
        verwerk(tegel.inst, d, u16(p), p + 4, p + 2 + u16(p + 2));
        p += 2 + u16(p + 2);
      }
      tegel.delen.push(d.subarray(p + 2, eind));
      plek = eind;
      continue;
    }
    if (merk === 0xff51) {
      const s = plek + 6;
      Object.assign(kop, { x1: u32(s), y1: u32(s + 4), x0: u32(s + 8), y0: u32(s + 12), tegelB: u32(s + 16), tegelH: u32(s + 20), tegelX: u32(s + 24), tegelY: u32(s + 28), onderdelen: u16(s + 32) });
      kop.maten = Array.from({ length: kop.onderdelen }, (_, c) => ({
        bits: (d[s + 34 + 3 * c] & 127) + 1, getekend: d[s + 34 + 3 * c] > 127, dx: d[s + 35 + 3 * c], dy: d[s + 36 + 3 * c],
      }));
    } else verwerk(kop, d, merk, plek + 4, plek + 2 + u16(plek + 2));
    plek += 2 + u16(plek + 2);
  }
  return { kop, tegels };
}

// ---- Pakketten (bijlage B) ----

// Een boom van kleinste waarden over een rooster; vraag() leest net zo ver tot bekend is of het blad onder de grens ligt.
function maakBoom(breedte, hoogte) {
  const lagen = [];
  for (let w = breedte, h = hoogte; ; w = deel(w, 2), h = deel(h, 2)) {
    lagen.push({ w, knopen: Array.from({ length: w * h }, () => ({ laag: 0, bekend: false })) });
    if (w <= 1 && h <= 1) break;
  }
  return (x, y, grens, bit) => {
    let laag = 0;
    let knoop;
    for (let n = lagen.length - 1; n >= 0; n -= 1) {
      knoop = lagen[n].knopen[(y >> n) * lagen[n].w + (x >> n)];
      knoop.laag = Math.max(knoop.laag, laag);
      while (!knoop.bekend && knoop.laag < grens) {
        if (bit()) knoop.bekend = true;
        else knoop.laag += 1;
      }
      laag = knoop.laag;
    }
    return knoop.bekend && knoop.laag < grens;
  };
}

// Eén tegel van één onderdeel: de niveaus, met per niveau de banden en per precinct de codeblokken.
function bouwOnderdeel(vak, stijl) {
  return Array.from({ length: stijl.niveaus + 1 }, (_, r) => {
    const schaal = 2 ** (stijl.niveaus - r);
    const niveau = { x0: deel(vak.x0, schaal), y0: deel(vak.y0, schaal), x1: deel(vak.x1, schaal), y1: deel(vak.y1, schaal) };
    const [ppx, ppy] = stijl.precincten[r];
    const px0 = Math.floor(niveau.x0 / 2 ** ppx);
    const py0 = Math.floor(niveau.y0 / 2 ** ppy);
    const breed = niveau.x1 > niveau.x0 ? deel(niveau.x1, 2 ** ppx) - px0 : 0;
    const hoog = niveau.y1 > niveau.y0 ? deel(niveau.y1, 2 ** ppy) - py0 : 0;
    const half = r ? 1 : 0;
    const nb = r ? stijl.niveaus - r + 1 : stijl.niveaus;
    const banden = (r ? [['HL', 1, 0], ['LH', 0, 1], ['HH', 1, 1]] : [['LL', 0, 0]]).map(([soort, xo, yo]) => {
      const rand = (w, o) => deel(w - 2 ** (nb - 1) * o, 2 ** nb);
      return { soort, x0: rand(vak.x0, xo), y0: rand(vak.y0, yo), x1: rand(vak.x1, xo), y1: rand(vak.y1, yo) };
    });
    const cbx = Math.min(stijl.xcb, ppx - half);
    const cby = Math.min(stijl.ycb, ppy - half);
    const precincten = Array.from({ length: breed * hoog }, (_, n) => banden.map((band) => {
      const [w, h] = [2 ** (ppx - half), 2 ** (ppy - half)];
      const [x, y] = [(px0 + (n % breed)) * w, (py0 + Math.floor(n / breed)) * h];
      const stuk = { x0: Math.max(band.x0, x), y0: Math.max(band.y0, y), x1: Math.min(band.x1, x + w), y1: Math.min(band.y1, y + h) };
      const blokken = [];
      let kolommen = 0;
      let rijen = 0;
      if (stuk.x1 > stuk.x0 && stuk.y1 > stuk.y0) {
        const [bx, by] = [Math.floor(stuk.x0 / 2 ** cbx), Math.floor(stuk.y0 / 2 ** cby)];
        kolommen = deel(stuk.x1, 2 ** cbx) - bx;
        rijen = deel(stuk.y1, 2 ** cby) - by;
        for (let j = 0; j < rijen; j += 1) {
          for (let i = 0; i < kolommen; i += 1) {
            blokken.push({
              i, j, band, delen: [], rondes: 0, lblok: 3,
              x0: Math.max(stuk.x0, (bx + i) * 2 ** cbx), y0: Math.max(stuk.y0, (by + j) * 2 ** cby),
              x1: Math.min(stuk.x1, (bx + i + 1) * 2 ** cbx), y1: Math.min(stuk.y1, (by + j + 1) * 2 ** cby),
            });
          }
        }
      }
      return { blokken, erbij: maakBoom(kolommen, rijen), leeg: maakBoom(kolommen, rijen) };
    }));
    return { ...niveau, banden, precincten };
  });
}

// De volgorde van de pakketten als [laag, niveau, onderdeel, precinct].
function* pakketten(onderdelen, lagen, volgorde) {
  const niveaus = Math.max(...onderdelen.map((o) => o.length));
  if (volgorde > 1 && onderdelen.some((o) => o.some((n) => n.precincten.length > 1))) nietGelezen('deze pakketvolgorde');
  const assen = [['l', 'r', 'c'], ['r', 'l', 'c'], ['r', 'c', 'l'], ['c', 'r', 'l'], ['c', 'r', 'l']][volgorde];
  const lengte = { l: lagen, r: niveaus, c: onderdelen.length };
  const [a, b, c] = assen;
  for (let i = 0; i < lengte[a]; i += 1) {
    for (let j = 0; j < lengte[b]; j += 1) {
      for (let k = 0; k < lengte[c]; k += 1) {
        const nu = { [a]: i, [b]: j, [c]: k };
        const niveau = onderdelen[nu.c][nu.r];
        for (let p = 0; p < (niveau?.precincten.length ?? 0); p += 1) yield [nu.l, nu.r, nu.c, p];
      }
    }
  }
}

function leesPakketten(data, onderdelen, inst) {
  let plek = 0;
  let byte = 0;
  let over = 0;
  // Na een byte 0xFF telt de volgende maar zeven bits.
  const bit = () => {
    if (!over) {
      over = byte === 0xff ? 7 : 8;
      byte = data[plek] ?? 0;
      plek += 1;
    }
    over -= 1;
    return (byte >> over) & 1;
  };
  const getal = (n) => { let w = 0; for (let i = 0; i < n; i += 1) w = w * 2 + bit(); return w; };
  for (const [laag, r, c, p] of pakketten(onderdelen, inst.lagen, inst.volgorde)) {
    if (plek >= data.length) break;
    if (inst.sop && data[plek] === 0xff && data[plek + 1] === 0x91) plek += 6;
    byte = 0;
    over = 0;
    const stukken = [];
    if (bit()) {
      for (const precinct of onderdelen[c][r].precincten[p]) {
        for (const blok of precinct.blokken) {
          if (blok.gezien ? !bit() : !precinct.erbij(blok.i, blok.j, laag + 1, bit)) continue;
          if (!blok.gezien) {
            let nullen = 1;
            while (!precinct.leeg(blok.i, blok.j, nullen, bit)) nullen += 1;
            blok.nullen = nullen - 1;
            blok.gezien = true;
          }
          let rondes = 1;
          if (bit()) {
            rondes = 2;
            if (bit()) {
              const twee = getal(2);
              if (twee < 3) rondes = 3 + twee;
              else {
                const vijf = getal(5);
                rondes = vijf < 31 ? 6 + vijf : 37 + getal(7);
              }
            }
          }
          while (bit()) blok.lblok += 1;
          stukken.push([blok, getal(blok.lblok + Math.floor(Math.log2(rondes)))]);
          blok.rondes += rondes;
        }
      }
    }
    if (byte === 0xff) plek += 1;
    if (inst.eph && data[plek] === 0xff && data[plek + 1] === 0x92) plek += 2;
    for (const [blok, lengte] of stukken) {
      blok.delen.push(data.subarray(plek, plek + lengte));
      plek += lengte;
    }
  }
}

// ---- Van codeblokken naar monsters ----

function samen(delen) {
  if (delen.length === 1) return delen[0];
  const uit = new Uint8Array(delen.reduce((n, d) => n + d.length, 0));
  let plek = 0;
  for (const d of delen) { uit.set(d, plek); plek += d.length; }
  return uit;
}

// Eén tegel van één onderdeel: codeblokken uitpakken, terugschalen (bijlage E) en niveau voor niveau de wavelet terug.
function monsters(niveaus, stijl, kwantisatie, bits) {
  let laag = null;
  niveaus.forEach((niveau, r) => {
    const banden = niveau.banden.map((band) => ({ ...band, data: new Float32Array(Math.max(0, band.x1 - band.x0) * Math.max(0, band.y1 - band.y0)) }));
    for (const precinct of niveau.precincten) {
      precinct.forEach(({ blokken }, b) => {
        const band = banden[b];
        const nummer = r ? 3 * (r - 1) + b + 1 : 0;
        const [eerste, mantisse] = kwantisatie.stappen[kwantisatie.soort === 1 ? 0 : nummer];
        const exponent = kwantisatie.soort === 1 && r ? eerste - r + 1 : eerste;
        const winst = { LL: 0, HL: 1, LH: 1, HH: 2 }[band.soort];
        const stap = stijl.verliesvrij ? 1 : 2 ** (bits + winst - exponent) * (1 + mantisse / 2048);
        for (const blok of blokken) {
          if (!blok.rondes) continue;
          const w = blok.x1 - blok.x0;
          const waarden = decodeerBlok(samen(blok.delen), w, blok.y1 - blok.y0, band.soort, kwantisatie.bewaak + exponent - 1 - blok.nullen, blok.rondes);
          const bandBreedte = band.x1 - band.x0;
          let naar = (blok.y0 - band.y0) * bandBreedte + blok.x0 - band.x0;
          for (let van = 0; van < waarden.length; van += w, naar += bandBreedte) {
            for (let i = 0; i < w; i += 1) {
              const halve = waarden[van + i] / 2;
              band.data[naar + i] = stijl.verliesvrij ? Math.trunc(halve) : halve * stap;
            }
          }
        }
      });
    }
    laag = r ? { ...niveau, data: golfStap(niveau, [laag, ...banden], stijl.verliesvrij) } : banden[0];
  });
  return laag.data;
}

// Geeft { breedte, hoogte, grijs: Uint8Array (0 = zwart) }.
export function decodeerJpx(bytes) {
  const { kop, tegels } = leesCodestream(bytes);
  const breedte = kop.x1 - kop.x0;
  const hoogte = kop.y1 - kop.y0;
  // Met een kleurtransformatie (of sYCC in het JP2-bestand) is het eerste onderdeel zelf al de helderheid: de rest hoeft niet.
  const sycc = bytes.subarray(0, 200).some((b, i) => b === 0x63 && String.fromCharCode(...bytes.subarray(i, i + 4)) === 'colr' && bytes[i + 4] === 1 && bytes[i + 10] === 18);
  const nodig = sycc || kop.mct || kop.onderdelen < 3 ? 1 : Math.min(kop.onderdelen, 4);
  const vlakken = Array.from({ length: nodig }, () => new Uint8Array(breedte * hoogte));
  const kolommen = deel(kop.x1 - kop.tegelX, kop.tegelB);
  for (const [nummer, { inst, delen }] of tegels) {
    const tx = kop.tegelX + (nummer % kolommen) * kop.tegelB;
    const ty = kop.tegelY + Math.floor(nummer / kolommen) * kop.tegelH;
    const tegel = { x0: Math.max(tx, kop.x0), y0: Math.max(ty, kop.y0), x1: Math.min(tx + kop.tegelB, kop.x1), y1: Math.min(ty + kop.tegelH, kop.y1) };
    const vakken = kop.maten.map(({ dx, dy }) => ({ x0: deel(tegel.x0, dx), y0: deel(tegel.y0, dy), x1: deel(tegel.x1, dx), y1: deel(tegel.y1, dy) }));
    const stijlen = vakken.map((_, c) => inst.stijlVan.get(c) ?? inst.stijl);
    const onderdelen = vakken.map((vak, c) => bouwOnderdeel(vak, stijlen[c]));
    leesPakketten(samen(delen), onderdelen, inst);
    for (let c = 0; c < nodig; c += 1) {
      const { bits, getekend, dx, dy } = kop.maten[c];
      const waarden = monsters(onderdelen[c], stijlen[c], inst.kwantisatieVan.get(c) ?? inst.kwantisatie, bits);
      const vak = vakken[c];
      const w = vak.x1 - vak.x0;
      const erbij = getekend ? 0 : 2 ** (bits - 1);
      const schaal = 255 / (2 ** bits - 1);
      for (let y = tegel.y0; y < tegel.y1; y += 1) {
        const rij = Math.max(0, Math.floor(y / dy) - vak.y0) * w;
        for (let x = tegel.x0; x < tegel.x1; x += 1) {
          const waarde = (waarden[rij + Math.max(0, Math.floor(x / dx) - vak.x0)] + erbij) * schaal;
          vlakken[c][(y - kop.y0) * breedte + x - kop.x0] = waarde < 0 ? 0 : waarde > 255 ? 255 : Math.round(waarde);
        }
      }
    }
  }
  if (nodig < 3) return { breedte, hoogte, grijs: vlakken[0] };
  const kleur = nodig === 3 ? grijsVanRgb : grijsVanCmyk;
  const grijs = new Uint8Array(breedte * hoogte);
  for (let i = 0; i < grijs.length; i += 1) grijs[i] = kleur(vlakken[0][i], vlakken[1][i], vlakken[2][i], vlakken[3]?.[i]);
  return { breedte, hoogte, grijs };
}
