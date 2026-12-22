import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { leesBalkkoppen } from '../src/herkenning/kop.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

// De maatsoorttekens C en alla breve zoals ze op een scan kunnen uitvallen: in stukken geknipt, zodat ze niet meer als geheel
// op het sjabloon lijken. En vormen die er niet op moeten lijken.
const ia = 20;

function blad(balken) {
  const { beeld, verwacht } = maakBlad({ balken, koppen: false, maatstrepen: false, lijnafstand: ia, afstandBalken: 230 });
  const zet = (x, y, grijs = 0) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = grijs; };
  const op = (b) => (stap) => Math.round(verwacht.balken[b].lijnen[0].a + (stap * ia) / 2);
  // Stempel een teken; `gespiegeld` draait links en rechts om.
  const stempel = (naam, ax, ay, gespiegeld = false) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) {
      for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + (gespiegeld ? t.breedte - 1 - x : x), ay - t.ankerY + y);
    }
    return t;
  };
  // Een C (of alla breve) met een witte opening tussen de boog links en de punten rechts, breder dan vormen die bij elkaar
  // horen uit elkaar mogen staan.
  const stukkeC = (naam, ax, ay) => {
    const t = stempel(naam, ax, ay);
    const van = ax - t.ankerX + Math.round(t.breedte * 0.45);
    for (let x = van; x < van + Math.round(ia * 0.45); x += 1) {
      for (let y = ay - t.ankerY; y < ay - t.ankerY + t.hoogte; y += 1) {
        // De streep van de alla breve blijft heel.
        const dy = y - (ay - t.ankerY);
        const streep = naam === 'maat-alla-breve' && t.pixels[x - (ax - t.ankerX) + t.breedte * dy] && t.pixels[x - (ax - t.ankerX)];
        if (!streep) zet(x, y, 255);
      }
    }
  };
  return { beeld, zet, op, stempel, stukkeC };
}

function lees(beeld, strepen) {
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  return leesBalkkoppen(kaal, raster, schaal, { zw, strepen });
}

test('balkkop: een C en een alla breve in stukken aan het begin van de balk', () => {
  const { beeld, op, stempel, stukkeC } = blad(2);
  stempel('sleutel-g', 110, op(0)(6));
  stukkeC('maat-c', 190, op(0)(4));
  stempel('sleutel-g', 110, op(1)(6));
  stempel('mol', 175, op(1)(4));
  stukkeC('maat-alla-breve', 215, op(1)(4));
  const koppen = lees(beeld);
  assert.deepEqual(koppen.map((k) => k.maatsoort), [
    { teller: 4, noemer: 4, symbool: 'C' },
    { teller: 2, noemer: 2, symbool: 'alla-breve' },
  ]);
  // De muziek begint na de hele C, ook na de punten rechts.
  assert.ok(koppen[0].einde > 215, `einde ${koppen[0].einde}`);
});

test('balkkop: een C in stukken na een maatstreep', () => {
  const { beeld, zet, op, stempel, stukkeC } = blad(1);
  stempel('sleutel-g', 110, op(0)(6));
  stempel('kop-zwart', 250, op(0)(4));
  for (let y = op(0)(0); y <= op(0)(8); y += 1) { zet(600, y); zet(601, y); }
  stukkeC('maat-c', 645, op(0)(4));
  const [kop] = lees(beeld, [[{ links: 600, rechts: 601, soort: 'enkel' }]]);
  assert.deepEqual(kop.wissels.map((w) => [w.x, w.maatsoort?.symbool]), [[601, 'C']]);
});

test('balkkop: een nootkop, sleutel, mol, rust of omgekeerde C is geen maatsoort', () => {
  const gevallen = [
    [['kop-zwart', 4]],
    [['sleutel-c', 4]],
    [['sleutel-f', 2]],
    [['mol', 4]],
    [['rust-kwart', 4]],
    [['rust-8', 4]],
    [['rust-16', 4]],
    [['maat-c', 4, true]],
  ];
  // Vijf balken per blad (meer passen er niet op).
  for (let van = 0; van < gevallen.length; van += 5) {
    const deel = gevallen.slice(van, van + 5);
    const { beeld, op, stempel } = blad(deel.length);
    deel.forEach((tekens, b) => {
      stempel('sleutel-g', 110, op(b)(6));
      for (const [naam, stap, gespiegeld] of tekens) stempel(naam, 200, op(b)(stap), gespiegeld);
    });
    const koppen = lees(beeld);
    assert.deepEqual(koppen.map((k) => k.maatsoort), deel.map(() => null), `gevallen vanaf ${van}`);
  }
});
