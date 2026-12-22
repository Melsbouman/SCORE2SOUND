import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import PDFDocument from 'pdfkit';
import { openPdf } from '../src/pdf/lezer.mjs';
import { telTekenwerk, tekenPagina } from '../src/herkenning/pdfteken.mjs';
import { dekking, heleKader, maakBlad, streekRingen, vul } from '../src/herkenning/rasteren.mjs';
import { grijzeBladen } from '../src/herkenning/bladen.mjs';

// ---- het rasteren ----

const vak = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1];

test('rasteren: een halve pixel is halfgrijs; nonzero en evenodd verschillen bij een vak in een vak', () => {
  const blad = maakBlad(4, 1);
  vul(blad, [vak(0, 0, 1.5, 1)]);
  assert.deepEqual([...blad.pixels], [0, 128, 255, 255]);
  const ringen = [vak(0, 0, 9, 9), vak(3, 3, 6, 6)];
  const vol = maakBlad(9, 9);
  vul(vol, ringen);
  assert.equal(vol.pixels[4 * 9 + 4], 0);
  const gat = maakBlad(9, 9);
  vul(gat, ringen, { evenOneven: true });
  assert.equal(gat.pixels[4 * 9 + 4], 255);
  assert.equal(gat.pixels[1 * 9 + 1], 0);
  // Buiten het blad telt niet mee en de buffer blijft schoon.
  let som = 0;
  dekking(maakBlad(3, 3), [vak(-5, -5, 2, 8)], heleKader(maakBlad(3, 3)), false, (i, c) => { som += c; });
  assert.equal(som, 6);
});

test('rasteren: een lijn met dikte en streepjes', () => {
  const blad = maakBlad(20, 10);
  vul(blad, streekRingen([{ punten: [0, 5, 20, 5], dicht: false }], { dikte: 4, uiteinde: 0, hoek: 0, verstek: 10, streep: [5, 5], fase: 0 }));
  const rij = (y) => Array.from({ length: 20 }, (_, x) => (blad.pixels[y * 20 + x] < 128 ? '#' : '.')).join('');
  assert.equal(rij(4), '#####.....#####.....');
  assert.equal(rij(1), '....................');
});

// ---- pdf's om te tekenen ----

// Een pdf van 200 x 100 punten: het blad wordt 2000 x 1000, dus een punt is 10 pixels. `extra` zijn losse objecten vanaf 5:
// een tekst, of [woordenboek, data] voor een stroom (ingepakt).
function maakPdf(inhoud, bronnen = '', extra = []) {
  const delen = [Buffer.from('%PDF-1.5\n')];
  const voeg = (nummer, waarde) => {
    if (typeof waarde === 'string') { delen.push(Buffer.from(`${nummer} 0 obj\n<< ${waarde} >>\nendobj\n`, 'latin1')); return; }
    const data = deflateSync(Buffer.from(waarde[1]));
    delen.push(Buffer.from(`${nummer} 0 obj\n<< ${waarde[0]} /Filter /FlateDecode /Length ${data.length} >>\nstream\n`, 'latin1'), data, Buffer.from('\nendstream\nendobj\n'));
  };
  voeg(1, '/Type /Catalog /Pages 2 0 R');
  voeg(2, '/Type /Pages /Kids [3 0 R] /Count 1');
  voeg(3, `/Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << ${bronnen} >> /Contents 4 0 R`);
  voeg(4, ['', inhoud]);
  extra.forEach((waarde, i) => voeg(5 + i, waarde));
  delen.push(Buffer.from('%%EOF\n'));
  return new Uint8Array(Buffer.concat(delen));
}

async function teken(...delen) {
  const pdf = await openPdf(maakPdf(...delen));
  const blad = await tekenPagina(pdf, pdf.paginas[0]);
  assert.deepEqual([blad.breedte, blad.hoogte], [2000, 1000]);
  return (x, y) => blad.pixels[(blad.hoogte - 1 - y * 10) * blad.breedte + x * 10];
}

test('tekenen: vlakken, grijs, cm met q/Q, krommen en lijnen', async () => {
  const op = await teken(`q 1 0 0 1 100 0 cm 10 10 20 20 re f Q 0.5 g 10 40 20 20 re f
    0 G 4 w 10 80 m 90 80 l S 1 0 0 rg 40 10 m 40 30 60 30 60 10 c f`);
  assert.equal(op(120, 20), 0, 'verschoven met cm');
  assert.equal(op(20, 20), 255, 'daar staat niets');
  assert.equal(op(20, 50), 128);
  assert.equal(op(50, 80), 0, 'lijn van 4 dik');
  assert.equal(op(50, 84), 255);
  assert.equal(op(50, 15), 76, 'rood als grijs');
  assert.equal(op(50, 28), 255, 'boven de kromme');
});

test('tekenen: knippen op een rechthoek en een Form XObject met een eigen matrix', async () => {
  const op = await teken('q 0 0 30 100 re W n 10 10 50 20 re f Q /F1 Do', '/XObject << /F1 5 0 R >>', [
    ['/Type /XObject /Subtype /Form /BBox [0 0 20 20] /Matrix [1 0 0 1 100 50]', '0 0 40 40 re f'],
  ]);
  assert.equal(op(20, 20), 0);
  assert.equal(op(40, 20), 255, 'buiten het knipvak');
  assert.equal(op(110, 60), 0);
  assert.equal(op(130, 60), 255, 'buiten de BBox');
});

test('tekenen: een beeld tussen de vectoren', async () => {
  const data = Buffer.from([0, 200]);
  const op = await teken('q 40 0 0 20 100 40 cm /B Do Q', '/XObject << /B 5 0 R >>', [
    ['/Type /XObject /Subtype /Image /Width 2 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8', data],
  ]);
  assert.equal(op(110, 50), 0);
  assert.equal(op(130, 50), 200);
});

// ---- lettertypen: elk met één teken dat een vierkant van een halve em is (vanaf de grondlijn) ----

// Op 40 punten groot op (20,20) is dat het vlak 20..40 x 20..40.
async function tekenLetter(tekst, font, extra) {
  const op = await teken(`BT /F 40 Tf 20 20 Td ${tekst} Tj ET`, '/Font << /F 5 0 R >>', [font, ...extra]);
  assert.equal(op(30, 30), 0, 'in de letter');
  assert.equal(op(45, 30), 255, 'rechts ernaast');
  assert.equal(op(30, 45), 255, 'erboven');
  return op;
}

const u16 = (...g) => Buffer.from(g.flatMap((v) => [(v >> 8) & 255, v & 255]));

function maakTrueType() {
  const head = Buffer.alloc(54);
  head.writeUInt16BE(1000, 18);
  // Eén contour, vier punten op de lijn, coördinaten als 16-bits verschillen.
  const glyf = Buffer.concat([u16(1, 0, 0, 500, 500, 3, 0), Buffer.from([1, 1, 1, 1]), u16(0, 500, 0, -500), u16(0, 0, 500, 0)]);
  const tabellen = { glyf, head, loca: u16(0, 0, glyf.length / 2), maxp: Buffer.concat([u16(0, 1, 2)]) };
  const namen = Object.keys(tabellen);
  let plek = 12 + 16 * namen.length;
  const kop = [Buffer.from([0, 1, 0, 0]), u16(namen.length, 0, 0, 0)];
  const rest = [];
  for (const naam of namen) {
    const regel = Buffer.alloc(16);
    regel.write(naam);
    regel.writeUInt32BE(plek, 8);
    regel.writeUInt32BE(tabellen[naam].length, 12);
    kop.push(regel);
    const vol = Buffer.concat([tabellen[naam], Buffer.alloc((4 - (tabellen[naam].length % 4)) % 4)]);
    rest.push(vol);
    plek += vol.length;
  }
  return Buffer.concat([...kop, ...rest]);
}

const vierkant = [139, 139, 21, 248, 136, 139, 5, 139, 248, 136, 5, 252, 136, 139, 5]; // 0 0 moveto, 500 rechts, omhoog, links

test('lettertypen: TrueType, gewoon en als Type0 met Identity-H', async () => {
  await tekenLetter('<01>', '/Type /Font /Subtype /TrueType /FirstChar 1 /Widths [500] /FontDescriptor 6 0 R', [
    '/Type /FontDescriptor /Flags 4 /FontFile2 7 0 R',
    ['', maakTrueType()],
  ]);
  const op = await tekenLetter('<0001>', '/Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [6 0 R]', [
    '/Type /Font /Subtype /CIDFontType2 /FontDescriptor 7 0 R /W [1 [500]]',
    '/Type /FontDescriptor /Flags 4 /FontFile2 8 0 R',
    ['', maakTrueType()],
  ]);
  assert.equal(op(65, 30), 255);
});

test('lettertypen: CFF (Type1C)', async () => {
  const index = (...delen) => {
    let plek = 1;
    const plekken = [plek, ...delen.map((d) => { plek += d.length; return plek; })];
    return Buffer.concat([u16(delen.length), Buffer.from([1, ...plekken]), ...delen.map((d) => Buffer.from(d))]);
  };
  const getal = (v) => Buffer.from([29, (v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255]);
  const tekens = index([14], [...vierkant, 14]);
  const charset = Buffer.from([0, 0, 34]); // glyf 1 heet 'A'
  const voor = (a, b) => Buffer.concat([Buffer.from([1, 0, 4, 1]), index(Buffer.from('X')), index(Buffer.concat([getal(a), Buffer.from([15]), getal(b), Buffer.from([17])])), u16(0), u16(0)]);
  const lengte = voor(0, 0).length;
  const cff = Buffer.concat([voor(lengte, lengte + charset.length), charset, tekens]);
  await tekenLetter('(A)', '/Type /Font /Subtype /Type1 /FirstChar 65 /Widths [500] /FontDescriptor 6 0 R', [
    '/Type /FontDescriptor /Flags 32 /FontFile3 7 0 R',
    ['/Subtype /Type1C', cff],
  ]);
});

test('lettertypen: Type 1 met eexec en een eigen codering', async () => {
  const versleutel = (data, sleutel) => {
    let r = sleutel;
    return Buffer.from([0, 0, 0, 0, ...data].map((p) => { const c = p ^ (r >> 8); r = ((c + r) * 52845 + 22719) & 0xffff; return c; }));
  };
  const teken = versleutel([139, 249, 80, 13, ...vierkant, 14], 4330);
  const binnen = Buffer.concat([Buffer.from(`/Private 1 dict dup begin /CharStrings 1 dict dup begin /blok ${teken.length} RD `), teken, Buffer.from(' ND end end')]);
  const font = Buffer.concat([Buffer.from('%!PS\n/FontMatrix [0.001 0 0 0.001 0 0] def /Encoding 256 array dup 7 /blok put def\ncurrentfile eexec\n'), versleutel(binnen, 55665)]);
  await tekenLetter('<07>', '/Type /Font /Subtype /Type1 /FirstChar 7 /Widths [500] /FontDescriptor 6 0 R', [
    '/Type /FontDescriptor /Flags 4 /FontFile 7 0 R',
    ['', font],
  ]);
});

test('lettertypen: Type3 tekent met zijn eigen opdrachten, en de breedte schuift op', async () => {
  const op = await tekenLetter('(a)', '/Type /Font /Subtype /Type3 /FontMatrix [0.01 0 0 0.01 0 0] /FirstChar 97 /Widths [50] /Encoding << /Differences [97 /blok] >> /CharProcs << /blok 6 0 R >>', [
    ['', '50 0 d0 0 0 50 50 re f'],
  ]);
  assert.equal(op(25, 25), 0);
});

test('lettertypen: een lettertype dat niet in de pdf zit wordt overgeslagen', async () => {
  const doc = new PDFDocument({ size: [200, 100], margin: 0 });
  const stukken = [];
  const klaar = new Promise((ok) => { doc.on('data', (s) => stukken.push(s)); doc.on('end', ok); });
  doc.rect(10, 10, 20, 20).fill('black');
  doc.fontSize(20).text('Tekst', 100, 40, { lineBreak: false });
  doc.end();
  await klaar;
  const pdf = await openPdf(new Uint8Array(Buffer.concat(stukken)));
  const blad = await tekenPagina(pdf, pdf.paginas[0]);
  assert.equal(blad.pixels[200 * blad.breedte + 200], 0);
  assert.equal(blad.pixels.filter((p) => p < 255).length, 200 * 200);
});

// ---- bladen.mjs ----

test('bladen: een digitale bladzijde wordt getekend, met /Rotate; een bijna lege niet', async () => {
  const lijnen = Array.from({ length: 25 }, (_, i) => `10 ${10 + 3 * i} 180 1 re f`).join('\n');
  const pdf = maakPdf(lijnen);
  const gelezen = await openPdf(pdf);
  assert.equal(await telTekenwerk(gelezen, gelezen.paginas[0]), 25);
  const [blad] = await grijzeBladen(pdf);
  assert.deepEqual([blad.blad, blad.breedte, blad.hoogte], [1, 2000, 1000]);
  assert.equal(blad.pixels[(1000 - 105) * 2000 + 1000], 0);
  const gedraaid = Buffer.from(pdf).toString('latin1').replace('/MediaBox', '/Rotate 90 /MediaBox');
  const [staand] = await grijzeBladen(new Uint8Array(Buffer.from(gedraaid, 'latin1')));
  assert.deepEqual([staand.breedte, staand.hoogte], [1000, 2000]);
  await assert.rejects(grijzeBladen(maakPdf('10 10 5 5 re f')), (fout) => fout.code === 'geen-beelden');
});
