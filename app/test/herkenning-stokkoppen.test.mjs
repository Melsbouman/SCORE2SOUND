import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { koppenAanStokken } from '../src/herkenning/stokkoppen.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

const ia = 20;
const KLEIN = Array.from({ length: 10 }, (_, i) => 300 + i * 80);

// Tekent op een lege balk en geeft de koppen die erbij komen. `teken` krijgt y(stap), blok(x0, x1, y0, y1) en kop(x, y): een
// zwarte kop op 80 procent van de gewone maat.
function gevonden(teken, al = []) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const zet = (x, yy) => { beeld.pixels[Math.round(yy) * beeld.breedte + Math.round(x)] = 0; };
  const blok = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let yy = y0; yy <= y1; yy += 1) zet(x, yy); };
  const kop = (ax, ay) => {
    const t = sjabloon('kop-zwart', ia * 0.8);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
  };
  teken({ y, blok, kop });
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const lijst = al.map(([x, stap]) => ({ x, y: y(stap), stap, soort: 'zwart', score: 0.9 }));
  return koppenAanStokken([lijst], kaal, zw, raster, schaal)[0];
}

const metStok = ({ y, blok, kop }, x) => { kop(x, y(5)); blok(x + 8, x + 10, y(-2), y(5)); };

test('stokkoppen: kleine koppen aan een stok komen erbij, op de goede hoogte', () => {
  const uit = gevonden((t) => KLEIN.forEach((x) => metStok(t, x)));
  assert.equal(uit.length, KLEIN.length);
  uit.forEach((k, i) => { assert.ok(Math.abs(k.x - KLEIN[i]) <= 4, `x ${k.x}`); assert.equal(k.stap, 5); assert.equal(k.soort, 'zwart'); });
});

test('stokkoppen: een vlek zonder stok komt er nooit bij', () => {
  assert.deepEqual(gevonden(({ y, kop }) => KLEIN.forEach((x) => kop(x, y(5)))), []);
});

test('stokkoppen: een kop die er al is komt er niet dubbel bij', () => {
  const uit = gevonden((t) => KLEIN.forEach((x) => metStok(t, x)), [[300, 5]]);
  assert.equal(uit.length, KLEIN.length);
});

test('stokkoppen: het eind van een waardestreep is geen kop', () => {
  const uit = gevonden((t) => {
    KLEIN.forEach((x) => metStok(t, x));
    t.blok(1150, 1230, t.y(3) - 6, t.y(3) + 6);
    t.blok(1150, 1152, t.y(3), t.y(9));
  });
  assert.deepEqual(uit.filter((k) => k.x > 1100), []);
});

test('stokkoppen: een enkel geval op een blad met gewone koppen verandert niets', () => {
  const al = KLEIN.slice(1).map((x) => [x, 5]);
  const uit = gevonden((t) => KLEIN.forEach((x) => metStok(t, x)), al);
  assert.deepEqual(uit.map((k) => k.x), al.map(([x]) => x));
});
