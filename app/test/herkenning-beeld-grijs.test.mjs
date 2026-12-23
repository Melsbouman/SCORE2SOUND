import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit, papierDrempel, otsuDrempel, verkleinMet, vergrootMet } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { herkenPagina } from '../src/herkenning/keten.mjs';
import { maakBlad } from './hulp/blad.mjs';

// Een blad met lichtgrijze notenbalklijnen (grijs 170) en een groot zwart vlak (zoals een titel): Otsu legt de drempel
// tussen zwart en papier, en dan vallen de lijnen weg (zo gaat het bij African Symphony).
function grijsBlad() {
  const { beeld } = maakBlad({ balken: 5, inkt: 170, koppen: false, maatstrepen: false });
  for (let y = 20; y < 120; y += 1) for (let x = 100; x < 1100; x += 1) beeld.pixels[y * beeld.breedte + x] = 0;
  return beeld;
}
const balken = (zw) => vindBalken(zw, meetSchaal(zw)).balken.length;

test('papierDrempel: net onder het papier, boven de grijze lijnen', () => {
  const beeld = grijsBlad();
  const drempel = papierDrempel(beeld.pixels);
  assert.ok(drempel > 170 && drempel < 255, `drempel ${drempel}`);
  assert.ok(otsuDrempel(beeld.pixels) < 170);
});

test('zwartWit met de papierdrempel vindt de grijze notenbalken, met Otsu niet', () => {
  const beeld = grijsBlad();
  assert.equal(balken(zwartWit(beeld)), 0);
  assert.equal(balken(zwartWit(beeld, { drempel: papierDrempel(beeld.pixels) })), 5);
});

test('zwartWit: een gegeven drempel telt (tot en met de drempel is zwart)', () => {
  const beeld = { breedte: 3, hoogte: 1, pixels: Uint8Array.from([100, 150, 200]) };
  assert.deepEqual([...zwartWit(beeld, { drempel: 150 }).pixels], [1, 1, 0]);
});

// Een pdf op lage resolutie: lijnen van 1 pixel, op de ene balk zwart en op de andere (tussen twee pixels in) grijs.
test('herkenPagina: vindt ook de balken met grijze lijnen als de gewone drempel er al een paar vindt', () => {
  const { beeld } = maakBlad({ balken: 5, lijnafstand: 10, lijndikte: 1, afstandBalken: 220, koppen: false, maatstrepen: false });
  for (let y = 500; y < beeld.hoogte; y += 1) {
    for (let x = 0; x < beeld.breedte; x += 1) if (beeld.pixels[y * beeld.breedte + x] === 0) beeld.pixels[y * beeld.breedte + x] = 170;
  }
  for (let y = 20; y < 120; y += 1) for (let x = 100; x < 1100; x += 1) beeld.pixels[y * beeld.breedte + x] = 0;
  assert.equal(balken(zwartWit(beeld)), 2);
  assert.equal(herkenPagina(beeld).raster.balken.length, 5);
});

test('verkleinMet: het gemiddelde van het bedekte stuk, ook bij een gebroken factor', () => {
  // 4 x 2: rij 1 = 0 0 200 200, rij 2 = 0 0 200 200; factor 2 geeft 0 en 200.
  const blad = { breedte: 4, hoogte: 2, pixels: Uint8Array.from([0, 0, 200, 200, 0, 0, 200, 200]) };
  assert.deepEqual([...verkleinMet(blad, 2).pixels], [0, 200]);
  // 3 x 3 met factor 1,5 wordt 2 x 2: het eerste pixel bedekt een hele kolom 0 en een halve kolom 1 (rij en kolom gelijk).
  const drie = { breedte: 3, hoogte: 3, pixels: Uint8Array.from([0, 90, 180, 0, 90, 180, 0, 90, 180]) };
  const klein = verkleinMet(drie, 1.5);
  assert.deepEqual([klein.breedte, klein.hoogte], [2, 2]);
  assert.deepEqual([...klein.pixels], [30, 150, 30, 150]);
  // Een factor van 1 of kleiner verandert niets.
  assert.equal(verkleinMet(blad, 1), blad);
});

test('vergrootMet: een egaal vlak blijft egaal, een overgang loopt vloeiend, en de grijswaarden blijven tussen 0 en 255', () => {
  const egaal = vergrootMet({ breedte: 5, hoogte: 4, pixels: new Uint8Array(20).fill(90) }, 1.5);
  assert.deepEqual([egaal.breedte, egaal.hoogte], [8, 6]);
  assert.ok(egaal.pixels.every((p) => p === 90));
  // Van 0 naar 255: nergens lichter dan de pixel rechts ervan, en alle rijen gelijk.
  const rij = [0, 0, 0, 255, 255, 255];
  const groot = vergrootMet({ breedte: 6, hoogte: 2, pixels: Uint8Array.from([...rij, ...rij]) }, 2);
  assert.deepEqual([groot.breedte, groot.hoogte], [12, 4]);
  const eerste = [...groot.pixels.slice(0, 12)];
  assert.deepEqual(eerste.slice(0, 3).concat(eerste.slice(-3)), [0, 0, 0, 255, 255, 255]);
  assert.ok(eerste[5] > 0 && eerste[5] < 128 && eerste[6] > 128 && eerste[6] < 255, eerste.join(' '));
  assert.deepEqual([...groot.pixels.slice(36, 48)], eerste);
  const blad = { breedte: 1, hoogte: 1, pixels: Uint8Array.from([7]) };
  assert.equal(vergrootMet(blad, 1), blad);
});
