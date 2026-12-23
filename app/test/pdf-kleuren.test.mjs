import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { openPdf } from '../src/pdf/lezer.mjs';
import { beeldenOpPagina } from '../src/pdf/beelden.mjs';
import { plaatsBeelden } from '../src/herkenning/bladen.mjs';

const NL = String.fromCharCode(10);

// Een pagina van 4 x 2 punten die de opgegeven beelden over elkaar tekent; `extra` zijn losse objecten zonder stroom.
function maakPdf(beelden, extra = {}) {
  const delen = [];
  const voeg = (tekst) => delen.push(Buffer.from(tekst, 'latin1'));
  const stroom = (nummer, woordenboek, data) => {
    voeg(`${nummer} 0 obj << ${woordenboek} /Length ${data.length} >> stream${NL}`);
    delen.push(Buffer.from(data));
    voeg(`${NL}endstream endobj${NL}`);
  };
  const namen = beelden.filter((b) => b.teken !== false);
  voeg(`%PDF-1.4${NL}`);
  voeg(`1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj${NL}`);
  voeg(`2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 4 2] >> endobj${NL}`);
  voeg(`3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /XObject << ${namen.map((b) => `/Im${b.nummer} ${b.nummer} 0 R`).join(' ')} >> >> >> endobj${NL}`);
  stroom(4, '', Buffer.from(namen.map((b) => `q ${b.kleur ?? ''} 4 0 0 2 0 0 cm /Im${b.nummer} Do Q`).join(' '), 'latin1'));
  for (const b of beelden) stroom(b.nummer, `/Type /XObject /Subtype /Image /Width 4 /Height 2 ${b.woordenboek}`, b.data);
  for (const [nummer, tekst] of Object.entries(extra)) voeg(`${nummer} 0 obj ${tekst} endobj${NL}`);
  voeg(`%%EOF${NL}`);
  return new Uint8Array(Buffer.concat(delen));
}

const lees = async (bytes) => {
  const pdf = await openPdf(bytes);
  return { pdf, beelden: await beeldenOpPagina(pdf, pdf.paginas[0]) };
};

test('kleurruimte in een ander object of als reeks: ICCBased, Indexed (tabel als tekst of stroom), CMYK en 4 bits', async () => {
  const rgb = Buffer.from([255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 0, 255, 0, 0, 0, 0, 255, 255, 255, 0, 0, 0]);
  const cmyk = Buffer.alloc(32);
  cmyk[3] = 255;
  const { beelden } = await lees(maakPdf([
    { nummer: 5, woordenboek: '/ColorSpace 20 0 R /BitsPerComponent 8 /Filter /FlateDecode', data: deflateSync(rgb) },
    { nummer: 6, woordenboek: '/ColorSpace [/Indexed /DeviceRGB 1 <FFFFFF000000>] /BitsPerComponent 8', data: Buffer.from([0, 1, 0, 1, 1, 0, 1, 0]) },
    { nummer: 7, woordenboek: '/ColorSpace [/Indexed /DeviceGray 3 9 0 R] /BitsPerComponent 4', data: Buffer.from([0x01, 0x23, 0x32, 0x10]) },
    { nummer: 8, woordenboek: '/ColorSpace /DeviceCMYK /BitsPerComponent 8', data: cmyk },
    { nummer: 9, teken: false, woordenboek: '', data: Buffer.from([10, 90, 170, 250]) },
  ], { 20: '[/ICCBased 21 0 R]', 21: '<< /N 3 >>' }));
  assert.deepEqual(beelden.map((b) => b.soort), ['grijs', 'grijs', 'grijs', 'grijs']);
  assert.deepEqual([...beelden[0].pixels], [255, 0, 76, 29, 150, 0, 255, 0]);
  assert.deepEqual([...beelden[1].pixels], [255, 0, 255, 0, 0, 255, 0, 255]);
  assert.deepEqual([...beelden[2].pixels], [10, 90, 170, 250, 250, 170, 90, 10]);
  assert.deepEqual([...beelden[3].pixels], [0, 255, 255, 255, 255, 255, 255, 255]);
});

test('een /SMask en een /Mask bepalen waar het beeld de bladzijde bedekt', async () => {
  const grijs = '/ColorSpace /DeviceGray /BitsPerComponent 8';
  const { beelden } = await lees(maakPdf([
    { nummer: 5, woordenboek: grijs, data: Buffer.alloc(8, 200) },
    // Zwart beeld, door het SMask alleen links zichtbaar; wit beeld, door het sjabloon alleen op de eerste kolom.
    { nummer: 6, woordenboek: `${grijs} /SMask 7 0 R`, data: Buffer.alloc(8, 0) },
    { nummer: 7, teken: false, woordenboek: grijs, data: Buffer.from([255, 255, 0, 0, 255, 255, 0, 0]) },
    { nummer: 8, woordenboek: `${grijs} /Mask 9 0 R`, data: Buffer.alloc(8, 255) },
    { nummer: 9, teken: false, woordenboek: '/ImageMask true /BitsPerComponent 1', data: Buffer.from([0b01110000, 0b01110000]) },
  ]));
  assert.equal(beelden[1].masker.sjabloon, false);
  assert.equal(beelden[2].masker.sjabloon, true);
  const blad = plaatsBeelden([0, 0, 4, 2], beelden);
  assert.deepEqual([...blad.pixels], [255, 0, 200, 200, 255, 0, 200, 200]);
});

test('een licht sjabloon schildert over de achtergrond heen, een donker sjabloon komt erbovenop', async () => {
  const sjabloon = '/ImageMask true /BitsPerComponent 1';
  for (const kleur of ['1 g', '0.9961 g']) {
    const { beelden } = await lees(maakPdf([
      { nummer: 5, woordenboek: '/ColorSpace /DeviceGray /BitsPerComponent 8', data: Buffer.alloc(8, 100) },
      { nummer: 6, kleur, woordenboek: sjabloon, data: Buffer.from([0b00110000, 0b11110000]) },
      { nummer: 7, kleur: '0 g', woordenboek: sjabloon, data: Buffer.from([0b01110000, 0b11110000]) },
    ]));
    assert.deepEqual([...plaatsBeelden([0, 0, 4, 2], beelden).pixels], [0, 254, 100, 100, 100, 100, 100, 100]);
  }
});
