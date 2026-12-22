import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { zonderKoppenOpRusten } from '../src/herkenning/rusten.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

const ia = 20;

// Een balk met een kwartrust (x 300), een halve rust (x 500) en een dichte nootkop met stok (x 700, stap 4).
test('rusten: koppen die op een rust liggen vallen weg, een echte kop blijft', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const zet = (x, yy) => { beeld.pixels[Math.round(yy) * beeld.breedte + Math.round(x)] = 0; };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
  };
  stempel('rust-kwart', 300, y(4));
  for (let x = 490; x <= 514; x += 1) for (let yy = y(4) - 10; yy <= y(4); yy += 1) zet(x, yy);
  for (let x = 688; x <= 712; x += 1) for (let yy = y(3); yy <= y(5); yy += 1) if (((x - 700) / 12) ** 2 + ((yy - y(4)) / 9) ** 2 <= 1) zet(x, yy);
  for (let x = 710; x <= 712; x += 1) for (let yy = y(-2); yy <= y(4); yy += 1) zet(x, yy);

  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const kop = (x, stap) => ({ x, y: y(stap), stap, soort: 'zwart', score: 0.9 });
  const rust = sjabloon('rust-kwart', ia);
  const opRust = 300 - rust.ankerX + Math.round(rust.breedte / 2);
  const uit = zonderKoppenOpRusten(kaal, raster, schaal, [[kop(opRust, 4), { ...kop(502, 4), y: y(4) - 5 }, kop(700, 4)]]);
  assert.deepEqual(uit[0].map((k) => k.x), [700]);
});
