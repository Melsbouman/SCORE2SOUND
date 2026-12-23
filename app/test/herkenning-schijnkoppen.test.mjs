import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { zonderSchijnkoppen } from '../src/herkenning/schijnkoppen.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

const ia = 20;

// Tekent op een lege balk en geeft de x van de koppen die overblijven. `teken` krijgt y(stap), blok(x0, x1, y0, y1),
// ovaal(x, y) en stempel(naam, x, y).
function overgebleven(teken, koppen, extra) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const zet = (x, yy) => { beeld.pixels[Math.round(yy) * beeld.breedte + Math.round(x)] = 0; };
  const blok = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let yy = y0; yy <= y1; yy += 1) zet(x, yy); };
  const ovaal = (x, my) => {
    for (let dx = -12; dx <= 12; dx += 1) for (let dy = -9; dy <= 9; dy += 1) if ((dx / 12) ** 2 + (dy / 9) ** 2 <= 1) zet(x + dx, my + dy);
  };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
  };
  teken({ y, blok, ovaal, stempel });
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const lijst = koppen.map(([x, stap]) => ({ x, y: y(stap), stap, soort: 'zwart', score: 0.9 }));
  return zonderSchijnkoppen([lijst], kaal, zw, raster, schaal, extra)[0].map((k) => k.x);
}

test('schijnkoppen: een vlek op een dikke maatstreep valt weg, een noot met stok blijft', () => {
  const uit = overgebleven(({ y, blok, ovaal }) => {
    blok(494, 506, y(0), y(8));
    ovaal(700, y(4));
    blok(710, 712, y(-2), y(4));
  }, [[500, 4], [700, 4]]);
  assert.deepEqual(uit, [700]);
});

test('schijnkoppen: een vlek in een kruis valt weg, de noot ernaast blijft', () => {
  const kruis = sjabloon('kruis', ia);
  const midden = 500 - kruis.ankerX + Math.round(kruis.breedte / 2);
  const uit = overgebleven(({ y, blok, ovaal, stempel }) => {
    stempel('kruis', 500, y(3));
    ovaal(540, y(3));
    blok(550, 552, y(-3), y(3));
  }, [[midden, 3], [540, 3]]);
  assert.deepEqual(uit, [540]);
});

test('schijnkoppen: buiten de balk valt een vlek zonder stok en hulplijn weg', () => {
  const uit = overgebleven(({ y, blok, ovaal }) => {
    ovaal(300, y(11)); // letter van een sterkteteken
    ovaal(500, y(10)); // noot met een te lichte stok, wel een hulplijn
    blok(482, 518, y(10) - 1, y(10) + 1);
    ovaal(700, y(11)); // noot met stok
    blok(710, 712, y(5), y(11));
  }, [[300, 11], [500, 10], [700, 11]]);
  assert.deepEqual(uit, [500, 700]);
});

test('schijnkoppen: een vlek in een C of 4/4 na een maatstreep valt weg, een noot op die plek blijft', () => {
  const extra = { strepen: [[{ links: 460, rechts: 463 }]], balkkoppen: [] };
  const kopIn = (naam) => {
    const t = sjabloon(naam, ia);
    return 510 - t.ankerX + Math.round(t.breedte / 2);
  };
  const c = kopIn('maat-c');
  assert.deepEqual(overgebleven(({ y, stempel }) => stempel('maat-c', 510, y(4)), [[c, 3]], extra), []);
  assert.deepEqual(overgebleven(({ y, stempel }) => stempel('maat-c', 510, y(4)), [[c, 3]]), [c]);
  const vier = kopIn('cijfer-4');
  assert.deepEqual(overgebleven(({ y, stempel }) => {
    stempel('cijfer-4', 510, y(2));
    stempel('cijfer-4', 510, y(6));
  }, [[vier, 6]], extra), []);
  assert.deepEqual(overgebleven(({ y, blok, ovaal }) => {
    ovaal(500, y(6));
    blok(510, 512, y(0), y(6));
  }, [[500, 6]], extra), [500]);
});

test('schijnkoppen: twee hele noten boven elkaar na een maatstreep zijn geen C', () => {
  const extra = { strepen: [[{ links: 460, rechts: 463 }]], balkkoppen: [] };
  const uit = overgebleven(({ y, stempel }) => {
    stempel('kop-heel', 510, y(3));
    stempel('kop-heel', 510, y(5));
  }, [[510, 3], [510, 5]], extra);
  assert.deepEqual(uit, [510, 510]);
});

test('schijnkoppen: een hele noot met tremolostrepen na een maatstreep is geen maatsoort', () => {
  const extra = { strepen: [[{ links: 460, rechts: 463 }]], balkkoppen: [] };
  const uit = overgebleven(({ y, blok, stempel }) => {
    stempel('kop-heel', 510, y(1));
    for (const s of [4, 6]) for (let i = 0; i < 20; i++) blok(500 + i, y(s) - Math.round(i / 3), 500 + i, y(s) - Math.round(i / 3) + 7);
  }, [[510, 1]], extra);
  assert.deepEqual(uit, [510]);
});
