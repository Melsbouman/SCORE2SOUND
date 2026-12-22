import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { openPdf } from '../src/pdf/lezer.mjs';
import { beeldenOpPagina } from '../src/pdf/beelden.mjs';
import { decodeerJbig2 } from '../src/pdf/jbig2.mjs';
import { grijzeBladen } from '../src/herkenning/bladen.mjs';
import { bladzijde, eenBladzijde, generiekGebied, symbolen, tekst } from './jbig2-maker.mjs';

const alsRijen = ({ breedte, hoogte, pixels }, zwart = 1) => Array.from({ length: hoogte }, (_, y) => [...pixels.subarray(y * breedte, (y + 1) * breedte)].map((p) => (p === zwart ? '#' : '.')).join(''));

const TEKENING = [
  '............',
  '.##......##.',
  '.##......##.',
  '.##......##.',
  '############',
  '............',
  '............',
  '...#....#...',
  '....####....',
];
const STREEP = ['###', '.#.', '.#.', '.#.'];
const RONDJE = ['.##.', '#..#', '#..#', '.##.'];
const HAAK = ['##', '#.', '#.', '#.', '#.', '##'];
const SYMBOLEN = [STREEP, RONDJE, HAAK];
const STROKEN = [[1, [[2, 0], [7, 1], [13, 0]]], [9, [[3, 2], [8, 1]]]];

// Wat het tekstgebied hoort op te leveren: de symbolen op hun plek.
function verwachtTekst(breedte, hoogte) {
  const uit = Array.from({ length: hoogte }, () => Array(breedte).fill('.'));
  for (const [t, plaatsen] of STROKEN) {
    for (const [s, nummer] of plaatsen) SYMBOLEN[nummer].forEach((rij, y) => [...rij].forEach((p, x) => { if (p === '#') uit[t + y][s + x] = '#'; }));
  }
  return uit.map((rij) => rij.join(''));
}

test('JBIG2: een generiek gebied komt pixel voor pixel terug, met en zonder overgeslagen rijen', () => {
  for (const tpgd of [false, true]) {
    const uit = decodeerJbig2(Buffer.concat([bladzijde(0, 14, 11), generiekGebied(1, TEKENING, { x: 1, y: 1, tpgd })]));
    assert.deepEqual([uit.breedte, uit.hoogte], [14, 11]);
    assert.deepEqual(alsRijen(uit), ['..............', ...TEKENING.map((rij) => `.${rij}.`), '..............'], `tpgd ${tpgd}`);
  }
});

test('JBIG2: symbolen uit de globals op hun plek in een tekstgebied', () => {
  const globals = symbolen(0, SYMBOLEN);
  const uit = decodeerJbig2(Buffer.concat([bladzijde(1, 20, 16), tekst(2, 0, SYMBOLEN, { breedte: 20, hoogte: 16, stroken: STROKEN })]), globals);
  assert.deepEqual(alsRijen(uit), verwachtTekst(20, 16));
});

test('JBIG2: wat we niet lezen geeft een fout die zegt wat het is', () => {
  const huffman = tekst(1, 0, SYMBOLEN, { breedte: 4, hoogte: 4, stroken: STROKEN });
  huffman[30] |= 1;
  assert.throws(() => decodeerJbig2(Buffer.concat([bladzijde(0, 4, 4), huffman])), /Huffmancodering/);
});

const BEELD = (breedte, hoogte, extra) => `/Type /XObject /Subtype /Image /Width ${breedte} /Height ${hoogte} ${extra}`;

test('pdf: een JBIG2-beeld met globals wordt een grijs beeld (zwart = 0)', async () => {
  const bytes = eenBladzijde([20, 16], '/XObject << /Im 5 0 R >>', 'q 20 0 0 16 0 0 cm /Im Do Q',
    [BEELD(20, 16, '/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /JBIG2Decode /DecodeParms << /JBIG2Globals 6 0 R >>'),
      Buffer.concat([bladzijde(1, 20, 16), tekst(2, 0, SYMBOLEN, { breedte: 20, hoogte: 16, stroken: STROKEN })])],
    ['', symbolen(0, SYMBOLEN)]);
  const pdf = await openPdf(bytes);
  const [beeld] = await beeldenOpPagina(pdf, pdf.paginas[0]);
  assert.equal(beeld.soort, 'grijs');
  assert.deepEqual(alsRijen(beeld, 0), verwachtTekst(20, 16));
});

test('pdf: een beeld in een Form XObject in een Form XObject, met de plek van alle matrices samen', async () => {
  const bytes = eenBladzijde([100, 100], '/XObject << /Buiten 5 0 R >>', 'q 1 0 0 1 10 20 cm /Buiten Do Q /Buiten Do',
    ['/Type /XObject /Subtype /Form /BBox [0 0 100 100] /Matrix [2 0 0 2 0 0] /Resources << /XObject << /Binnen 6 0 R >> >>', Buffer.from('q 1 0 0 1 3 4 cm /Binnen Do Q')],
    ['/Type /XObject /Subtype /Form /BBox [0 0 100 100] /Resources << /XObject << /Im 7 0 R /Zelf 6 0 R >> >>', Buffer.from('/Zelf Do q 5 0 0 6 1 1 cm /Im Do Q')],
    [BEELD(2, 1, '/ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode'), deflateSync(Buffer.from([0, 255]))]);
  const pdf = await openPdf(bytes);
  const beelden = await beeldenOpPagina(pdf, pdf.paginas[0]);
  assert.deepEqual(beelden.map((b) => b.matrix), [[10, 0, 0, 12, 18, 30], [10, 0, 0, 12, 8, 10]]);
  assert.deepEqual([...beelden[0].pixels], [0, 255]);
});

test('pdf: een stencilmasker krijgt de vulkleur; wat niet geverfd wordt is wit', async () => {
  const bytes = eenBladzijde([8, 1], '/XObject << /M 5 0 R >>', 'q 0.5 g q 0 0 0 rg /M Do Q /M Do Q',
    [BEELD(8, 1, '/ImageMask true'), Buffer.from([0b00001111])]);
  const pdf = await openPdf(bytes);
  const [zwart, grijs] = await beeldenOpPagina(pdf, pdf.paginas[0]);
  assert.deepEqual([...zwart.pixels], [0, 0, 0, 0, 255, 255, 255, 255]);
  assert.deepEqual([...grijs.pixels], [128, 128, 128, 128, 255, 255, 255, 255]);
});

test('bladen: alleen JPEG 2000 of een ander onleesbaar beeld geeft een eigen melding, niet "geen gescande bladzijden"', async () => {
  const metFilter = (filter) => eenBladzijde([8, 8], '/XObject << /Im 5 0 R >>', '/Im Do',
    [BEELD(8, 8, `/ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /${filter}`), Buffer.from([1, 2, 3, 4])]);
  await assert.rejects(grijzeBladen(metFilter('JPXDecode'), {}), (fout) => fout.code === 'jpx' && /JPEG 2000/.test(fout.message));
  await assert.rejects(grijzeBladen(metFilter('LZWDecode'), {}), (fout) => fout.code === 'onleesbaar');
});

test('bladen: een scan in honderden stroken wordt één bladzijde, zonder naden', async () => {
  const namen = Array.from({ length: 500 }, (_, i) => `/S${i} ${i + 5} 0 R`).join(' ');
  const inhoud = Array.from({ length: 500 }, (_, i) => `q 100 0 0 2 0 ${998 - 2 * i} cm /S${i} Do Q`).join(' ');
  const strook = deflateSync(Buffer.alloc(200, 40));
  const bytes = eenBladzijde([100, 1000], `/XObject << ${namen} >>`, inhoud,
    ...Array.from({ length: 500 }, () => [BEELD(100, 2, '/ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode'), strook]));
  const [blad] = await grijzeBladen(bytes, {});
  assert.deepEqual([blad.breedte, blad.hoogte], [100, 1000]);
  assert.ok(blad.pixels.every((p) => p === 40));
});
