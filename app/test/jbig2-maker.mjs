// Maakt kleine eigen JBIG2-stromen en pdfs voor de tests: een rekenkundige codeerder volgens ITU-T T.88 (bijlage E en A), los
// van de decoder in app/src/pdf/jbig2.mjs.

// Tabel E.1: Qe, volgende toestand (MPS, LPS) en of de betekenis wisselt.
const TABEL = `5601 1 1 1;3401 2 6 0;1801 3 9 0;0ac1 4 12 0;0521 5 29 0;0221 38 33 0;5601 7 6 1;5401 8 14 0;4801 9 14 0;3801 10 14 0
3001 11 17 0;2401 12 18 0;1c01 13 20 0;1601 29 21 0;5601 15 14 1;5401 16 14 0;5101 17 15 0;4801 18 16 0;3801 19 17 0;3401 20 18 0
3001 21 19 0;2801 22 19 0;2401 23 20 0;2201 24 21 0;1c01 25 22 0;1801 26 23 0;1601 27 24 0;1401 28 25 0;1201 29 26 0;1101 30 27 0
0ac1 31 28 0;09c1 32 29 0;08a1 33 30 0;0521 34 31 0;0441 35 32 0;02a1 36 33 0;0221 37 34 0;0141 38 35 0;0111 39 36 0;0085 40 37 0
0049 41 38 0;0025 42 39 0;0015 43 40 0;0009 44 41 0;0005 45 42 0;0001 45 43 0;5601 46 46 0`
  .split(/[;\n]/).map((rij) => { const [qe, mps, lps, wissel] = rij.split(' '); return [parseInt(qe, 16), +mps, +lps, +wissel]; });

function maakCodeerder() {
  const uit = [0];
  let a = 0x8000;
  let c = 0;
  let ct = 12;
  const byteOut = () => {
    const vol = () => { uit.push(Math.floor(c / 2 ** 20) & 255); c %= 2 ** 20; ct = 7; };
    if (uit.at(-1) === 0xff) return vol();
    if (c >= 2 ** 27) {
      uit[uit.length - 1] += 1;
      if (uit.at(-1) === 0xff) { c %= 2 ** 27; return vol(); }
    }
    uit.push(Math.floor(c / 2 ** 19) & 255);
    c %= 2 ** 19;
    ct = 8;
  };
  const schuif = () => { a *= 2; c *= 2; ct -= 1; if (!ct) byteOut(); };
  return {
    bit(contexten, index, d) {
      const toestand = contexten[index] >> 1;
      const mps = contexten[index] & 1;
      const [qe, naMps, naLps, wissel] = TABEL[toestand];
      a -= qe;
      if (d === mps) {
        if (a & 0x8000) { c += qe; return; }
        if (a < qe) a = qe; else c += qe;
        contexten[index] = (naMps << 1) | mps;
      } else {
        if (a < qe) c += qe; else a = qe;
        contexten[index] = (naLps << 1) | (wissel ? 1 - mps : mps);
      }
      do schuif(); while (!(a & 0x8000));
    },
    klaar() {
      const grens = c + a;
      c = c - (c % 65536) + 0xffff;
      if (c >= grens) c -= 0x8000;
      c *= 2 ** ct; byteOut();
      c *= 2 ** ct; byteOut();
      if (uit.at(-1) !== 0xff) uit.push(0xff);
      uit.push(0xac);
      return Buffer.from(uit.slice(1));
    },
  };
}

// Een geheel getal (bijlage A); null is OOB.
function getal(codeerder, contexten, waarde) {
  let vorige = 1;
  const bit = (d) => {
    codeerder.bit(contexten, vorige, d);
    vorige = vorige < 256 ? (vorige << 1) | d : (((vorige << 1) | d) & 511) | 256;
  };
  const bits = (v, n) => { for (let i = n - 1; i >= 0; i -= 1) bit((v >>> i) & 1); };
  const v = waarde === null ? 0 : Math.abs(waarde);
  bit(waarde === null || waarde < 0 ? 1 : 0);
  if (v < 4) { bits(0, 1); bits(v, 2); } else if (v < 20) { bits(2, 2); bits(v - 4, 4); } else if (v < 84) { bits(6, 3); bits(v - 20, 6); } else if (v < 340) { bits(14, 4); bits(v - 84, 8); } else { bits(30, 5); bits(v - 340, 12); }
}

// De context van sjabloon 0 met de AT-pixels op hun gewone plek, van hoog naar laag.
const BUREN = [[-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [-3, -1], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [3, -1], [-4, 0], [-3, 0], [-2, 0], [-1, 0]];
const AT = Buffer.from([3, -1 & 255, -3 & 255, -1 & 255, 2, -2 & 255, -2 & 255, -2 & 255]);

// Een beeld als rijen van '#' (zwart) en '.' coderen (6.2), eventueel met het overslaan van herhaalde rijen (TPGD).
function generiek(codeerder, contexten, rijen, tpgd = false) {
  const pixel = (x, y) => (rijen[y]?.[x] === '#' ? 1 : 0);
  let herhaald = 0;
  for (let y = 0; y < rijen.length; y += 1) {
    if (tpgd) {
      const gelijk = rijen[y] === (y ? rijen[y - 1] : '.'.repeat(rijen[0].length)) ? 1 : 0;
      codeerder.bit(contexten, 0x9b25, gelijk ^ herhaald);
      herhaald = gelijk;
      if (gelijk) continue;
    }
    for (let x = 0; x < rijen[0].length; x += 1) {
      codeerder.bit(contexten, BUREN.reduce((som, [dx, dy]) => som * 2 + pixel(x + dx, y + dy), 0), pixel(x, y));
    }
  }
}

const u32 = (...getallen) => { const uit = Buffer.alloc(4 * getallen.length); getallen.forEach((g, i) => uit.writeUInt32BE(g, 4 * i)); return uit; };

export function segment(nummer, type, data, verwijst = [], bladzijde = 1) {
  return Buffer.concat([u32(nummer), Buffer.from([type, verwijst.length << 5, ...verwijst, bladzijde]), u32(data.length), data]);
}

export const bladzijde = (nummer, breedte, hoogte) => segment(nummer, 48, Buffer.concat([u32(breedte, hoogte, 0, 0), Buffer.alloc(3)]));

export function generiekGebied(nummer, rijen, { x = 0, y = 0, tpgd = false } = {}) {
  const codeerder = maakCodeerder();
  generiek(codeerder, new Uint8Array(65536), rijen, tpgd);
  const data = Buffer.concat([u32(rijen[0].length, rijen.length, x, y), Buffer.from([0, tpgd ? 8 : 0]), AT, codeerder.klaar()]);
  return segment(nummer, 39, data);
}

// Een woordenboek met deze symbolen, gegroepeerd in volgorde van oplopende hoogte.
export function symbolen(nummer, lijst) {
  const codeerder = maakCodeerder();
  const contexten = new Uint8Array(65536);
  const [dh, dw, ex] = [0, 0, 0].map(() => new Uint8Array(512));
  let hoogte = 0;
  for (const h of [...new Set(lijst.map((s) => s.length))]) {
    getal(codeerder, dh, h - hoogte);
    hoogte = h;
    let breedte = 0;
    for (const rijen of lijst.filter((s) => s.length === h)) {
      getal(codeerder, dw, rijen[0].length - breedte);
      breedte = rijen[0].length;
      generiek(codeerder, contexten, rijen);
    }
    getal(codeerder, dw, null);
  }
  getal(codeerder, ex, 0);
  getal(codeerder, ex, lijst.length);
  return segment(nummer, 0, Buffer.concat([Buffer.from([0, 0]), AT, u32(lijst.length, lijst.length), codeerder.klaar()]), [], 0);
}

// Een tekstgebied: stroken is [[t, [[s, symboolnummer], ...]], ...]; (s, t) is de linkerbovenhoek van een symbool.
export function tekst(nummer, woordenboek, lijst, { breedte, hoogte, stroken }) {
  const codeerder = maakCodeerder();
  const [dt, fs, ds] = [0, 0, 0].map(() => new Uint8Array(512));
  const lengte = Math.ceil(Math.log2(lijst.length));
  const id = new Uint8Array(2 << lengte);
  getal(codeerder, dt, 0);
  let strookT = 0;
  let eersteS = 0;
  for (const [t, plaatsen] of stroken) {
    getal(codeerder, dt, t - strookT);
    strookT = t;
    let s = 0;
    plaatsen.forEach(([x, symbool], i) => {
      if (i === 0) { getal(codeerder, fs, x - eersteS); eersteS = x; } else getal(codeerder, ds, x - s);
      let vorige = 1;
      for (let k = lengte - 1; k >= 0; k -= 1) {
        const d = (symbool >> k) & 1;
        codeerder.bit(id, vorige, d);
        vorige = (vorige << 1) | d;
      }
      s = x + lijst[symbool][0].length - 1;
    });
    getal(codeerder, ds, null);
  }
  const aantal = stroken.reduce((som, [, plaatsen]) => som + plaatsen.length, 0);
  return segment(nummer, 6, Buffer.concat([u32(breedte, hoogte, 0, 0), Buffer.from([0, 0, 0x10]), u32(aantal), codeerder.klaar()]), [woordenboek]);
}

// Een pdf uit losse objecten: elk [woordenboek, stroom?]; object 1 is de catalogus, 2 de paginaboom.
export function maakPdf(objecten) {
  const delen = [Buffer.from('%PDF-1.5\n')];
  objecten.forEach(([woordenboek, data], i) => {
    if (data === undefined) delen.push(Buffer.from(`${i + 1} 0 obj << ${woordenboek} >> endobj\n`, 'latin1'));
    else delen.push(Buffer.from(`${i + 1} 0 obj << ${woordenboek} /Length ${data.length} >> stream\n`, 'latin1'), Buffer.from(data), Buffer.from('\nendstream endobj\n'));
  });
  delen.push(Buffer.from(`trailer << /Root 1 0 R /Size ${objecten.length + 1} >>\n%%EOF\n`));
  return new Uint8Array(Buffer.concat(delen));
}

// Een pdf met één bladzijde: bronnen is de inhoud van /Resources, inhoud de tekenopdrachten; de rest zijn objecten vanaf 5.
export const eenBladzijde = (maat, bronnen, inhoud, ...rest) => maakPdf([
  ['/Type /Catalog /Pages 2 0 R'],
  [`/Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 ${maat[0]} ${maat[1]}]`],
  [`/Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << ${bronnen} >>`],
  ['', Buffer.from(inhoud, 'latin1')],
  ...rest,
]);
