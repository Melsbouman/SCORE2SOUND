import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeerG4 } from '../src/pdf/ccitt.mjs';
import { bladenStroom } from '../src/herkenning/bladen.mjs';

// Zelfgemaakt plaatje van 72 x 40 (rondje, schuine streep en kader), als Group 3 gecodeerd met PIL:
// elke regel los (1D), los met EOL op hele bytes, en 2D met een bit per regel.
const LOS = 'ABNQPGOACagecAAmoH0YAJqB+7ABNQPDeDABNQeYNkDABNQugacCAAmoSoGqAoAJqInDNgEABNRRAZbhgAE1GDAvALgAmpKA2QBAAJqSgM8BoABNTJgvANwATUyYYcC4AJqZMEgDAAJqZMLAZYAJqZMSAzQATUlAsA0gAmpKCgGsAE1GDJ4aQAJqKIOGOGaOgATURO4IcM0dAAmoSqgUcM0dAAmoXTgIOGaOgATUHnQHHDNHQAJqBdwccM0dAAmoN4DA4Zo6ABNQ0QDA4Zo6ABNQIgM44Zo6ABNQXgNg4Zo6ABNQw4KBwzR0ACagkAXGkACahYBZABNRIAsABNRwDMACanAHhuACatwPwATXgD4AGAPM';
const UITGEVULD = 'AAE1A8Y4AAE1A84AATUD6MABNQP3YAE1A8N4MAE1B5g2QMABNQugacCAATUJUDVAUAE1EThmwCAAATUUQGW4YAABNRgwLwC4AAE1JQGyAIABNSUBngNAAAE1MmC8A3ABNTJhhwLgATUyYJAGAAE1MmFgMsABNTJiQGaAATUlAsA0gAE1JQUA1gABNRgyeGkAATUUQcMcM0dAATURO4IcM0dAATUJVQKOGaOgATULpwEHDNHQAAE1B50BxwzR0AABNQLuDjhmjoABNQbwGBwzR0ABNQ0QDA4Zo6ABNQIgM44Zo6ABNQXgNg4Zo6ABNQw4KBwzR0ABNQSALjSAATULALIAATUSALAAATUcAzAAATU4A8NwATVuB+ABNeAPgAGAPMA=';
const PER_REGEL = 'ABmoHjHABQoAM1A+jABUFABmoHhvBgApB5hBQAZqF0DTgQAFTCCgAzUROGbAIACpoKADNRgwLwC4AKmEFABmpKAzwGgAFTCCgAzUyYYcC4ALhKADNTJhYDLABcIKADNSUCwDSAC4QUAGajBk8NIAFaCUjhm4AM1ETuCHDNHQAK0EF8AGahdOAg4Zo6ABQYIIL4AM1Au4OOGaOgAUJfABmoaIBgcM0dAAoQXwAZqC8BsHDNHQAKgvgAzUEgC40gAUIIYAM1EgCwAFCCgAzU4A8NwAVBQAZrwB8ACEKA==';
const bytes = (b64) => new Uint8Array(Buffer.from(b64, 'base64'));

test('CCITT Group 3 (1D en 2D) geeft dezelfde pixels, met een herkenbaar plaatje', () => {
  const los = decodeerG4(bytes(LOS), 72, 40, { k: 0 });
  assert.deepEqual(decodeerG4(bytes(UITGEVULD), 72, 40, { k: 0 }), los);
  assert.deepEqual(decodeerG4(bytes(PER_REGEL), 72, 40, { k: 4 }), los);
  // PIL codeert de inkt hier als witte runs: de streep van linksonder naar rechtsboven en het rondje geven dus 0.
  assert.equal(los[39 * 72], 0);
  assert.equal(los[71], 0);
  assert.equal(los[15 * 72 + 17], 0);
  assert.equal(los[2 * 72 + 2], 1);
});

test('een pdf met een Group 3-scan (zonder K) komt als blad binnen', async () => {
  const data = Buffer.from(LOS, 'base64');
  const inhoud = 'q 72 0 0 40 0 0 cm /Im Do Q';
  const pdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n'
      + '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 72 40] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >> endobj\n'
      + '4 0 obj << /Type /XObject /Subtype /Image /Width 72 /Height 40 /BitsPerComponent 1 /ColorSpace /DeviceGray '
      + `/Filter /CCITTFaxDecode /DecodeParms << /Columns 72 /Rows 40 >> /Length ${data.length} >> stream\n`),
    data,
    Buffer.from(`\nendstream endobj\n5 0 obj << /Length ${inhoud.length} >> stream\n${inhoud}\nendstream endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n`),
  ]);
  const bladen = [];
  for await (const blad of bladenStroom(new Uint8Array(pdf))) bladen.push(blad);
  assert.equal(bladen.length, 1);
  const { pixels, breedte } = bladen[0];
  assert.ok(pixels[2 * (breedte / 72) * (breedte + 1)] < 128);
  // Rechtsboven staat de streep: licht.
  assert.ok(pixels[breedte - 1] > 128);
});
