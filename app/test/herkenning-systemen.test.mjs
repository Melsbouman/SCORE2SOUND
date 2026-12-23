import test from 'node:test';
import assert from 'node:assert/strict';
import { vindSystemen } from '../src/herkenning/systemen.mjs';

const ia = 20;
const balk = (y0, links = 140) => ({ lijnen: [0, 1, 2, 3, 4].map((i) => ({ a: y0 + i * ia, b: 0 })), links, rechts: 900 });

// Een blad van 1000 bij 1000 met balken die bij x = 100 beginnen; `staven` zijn verticale lijnen [x, van, tot].
function blad(tops, staven) {
  const breedte = 1000;
  const pixels = new Uint8Array(breedte * 1000);
  const zwart = (x, y) => { pixels[y * breedte + x] = 1; };
  for (const top of tops) {
    for (let i = 0; i < 5; i += 1) for (let x = 100; x <= 900; x += 1) { zwart(x, top + i * ia); zwart(x, top + i * ia + 1); }
  }
  for (const [x, van, tot] of staven) for (let y = van; y <= tot; y += 1) { zwart(x, y); zwart(x + 1, y); }
  return { zw: { breedte, hoogte: 1000, pixels }, raster: { balken: tops.map((top) => balk(top)) }, schaal: { lijnafstand: ia } };
}

const systemen = ({ zw, raster, schaal }, maten) => vindSystemen(zw, raster, schaal, maten);
const strepen = (...xs) => ({ strepen: xs.map((x) => ({ links: x, rechts: x + 1 })) });

test('systemen: de lijn aan het begin verbindt twee balken, ook als het raster de balk pas na de sleutel ziet', () => {
  assert.deepEqual(systemen(blad([100, 250, 500], [[100, 100, 330]])), [[0, 1], [2]]);
});

test('systemen: losse partijen met maatstrepen op dezelfde x of een lijn in de marge worden niet samengevoegd', () => {
  const strepenPerBalk = [300, 500, 700].flatMap((x) => [[x, 100, 180], [x, 250, 330]]);
  const maten = [strepen(300, 500, 700), strepen(300, 500, 700)];
  assert.deepEqual(systemen(blad([100, 250], strepenPerBalk), maten), [[0], [1]]);
  // De rand van het papier links van de balken is geen systeemlijn.
  assert.deepEqual(systemen(blad([100, 250], [[50, 0, 999]]), maten), [[0], [1]]);
});

test('systemen: twee doorgetrokken maatstrepen verbinden de balken, een is te weinig', () => {
  const maten = [strepen(300, 500, 700), strepen(300, 500, 700)];
  assert.deepEqual(systemen(blad([100, 250], [[300, 100, 330], [500, 100, 330]]), maten), [[0, 1]]);
  assert.deepEqual(systemen(blad([100, 250], [[300, 100, 330]]), maten), [[0], [1]]);
});
