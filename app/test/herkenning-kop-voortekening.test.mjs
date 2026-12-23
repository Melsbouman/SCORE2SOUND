import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { leesBalkkoppen } from '../src/herkenning/kop.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

const ia = 20;
const SLEUTEL_X = 110;
const sleutelG = sjabloon('sleutel-g', ia);
// De rechterkant van de vioolsleutel: daar meten we de voortekening vanaf.
const sleutelRechts = SLEUTEL_X - sleutelG.ankerX + sleutelG.breedte - 1;

// Eén balk met een vioolsleutel; `vul` zet er tekens achter. `teken` zet een sjabloon met zijn linkerkant op `links`, met zijn
// anker op balkstap `stap`, desgewenst uitgerekt of verkleind.
function lees(vul) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const zet = (x, py) => { beeld.pixels[py * beeld.breedte + x] = 0; };
  const teken = (naam, links, stap, { breed = 1, hoog = 1 } = {}) => {
    const t = sjabloon(naam, ia);
    const boven = y(stap) - Math.round(t.ankerY * hoog);
    for (let j = 0; j < Math.round(t.hoogte * hoog); j += 1) {
      for (let i = 0; i < Math.round(t.breedte * breed); i += 1) {
        if (t.pixels[Math.min(t.hoogte - 1, Math.floor(j / hoog)) * t.breedte + Math.min(t.breedte - 1, Math.floor(i / breed))]) zet(links + i, boven + j);
      }
    }
  };
  teken('sleutel-g', SLEUTEL_X - sleutelG.ankerX, 6);
  vul({ teken, zet, y });
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  return leesBalkkoppen(verwijderLijnen(zw, raster, schaal), raster, schaal, { zw })[0];
}

const stappen = (kop) => kop.voortekening.tekens.map((t) => t.stap);

test('voortekening: een kruis dat net onder de sleutel begint telt mee', () => {
  const kop = lees(({ teken }) => {
    teken('kruis', sleutelRechts - 2, 0);
    teken('kruis', sleutelRechts + 22, 3);
  });
  assert.deepEqual(stappen(kop), [0, 3]);
});

test('voortekening: in een ruim gezette regel mag het eerste teken verder van de sleutel staan', () => {
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + Math.round(ia * 2.5), 0));
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: ver van de sleutel telt het kleine kruis van een voorslag niet', () => {
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + Math.round(ia * 2.5), 0, { breed: 0.7, hoog: 0.65 }));
  assert.deepEqual(stappen(kop), []);
});

test('voortekening: een breed en hoog kruis van een scan is ook een kruis', () => {
  const t = sjabloon('kruis', ia);
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + 12, 0, { breed: (ia * 1.45) / t.breedte, hoog: (ia * 3.5) / t.hoogte }));
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: een los stukje van de sleutel staat het eerste teken niet in de weg', () => {
  const kop = lees(({ teken, zet, y }) => {
    for (let j = 0; j < 8; j += 1) for (let i = 0; i < 5; i += 1) zet(sleutelRechts - 3 + i, y(4) - 4 + j);
    teken('kruis', sleutelRechts + 24, 0);
  });
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: een mol die bijna even veel op een herstellingsteken lijkt, blijft een mol', () => {
  const h = sjabloon('herstel', ia);
  // Een herstellingsteken met een ingekorte rechterstok: zo ziet een smalle of dichtgelopen mol op een scan eruit.
  const kop = lees(({ zet, y }) => {
    for (let j = 0; j < h.hoogte; j += 1) {
      for (let i = 0; i < h.breedte; i += 1) {
        if (j > h.hoogte * 0.82 && i > h.breedte * 0.5) continue;
        if (h.pixels[j * h.breedte + i]) zet(sleutelRechts + 12 + i, y(4) - h.ankerY + j);
      }
    }
  });
  assert.deepEqual(stappen(kop), [4]);
  assert.equal(kop.voortekening.aantal, -1);
});

test('voortekening: het hoge brede kruis van een oude druk telt mee', () => {
  const t = sjabloon('kruis', ia);
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + 12, 0, { breed: (ia * 1.55) / t.breedte, hoog: (ia * 4.4) / t.hoogte }));
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: iets hoogs dat geen duidelijk kruis is telt niet', () => {
  const t = sjabloon('mol', ia);
  const kop = lees(({ teken }) => teken('mol', sleutelRechts + 12, 4, { hoog: (ia * 4.2) / t.hoogte }));
  assert.deepEqual(stappen(kop), []);
});

test('voortekening: de bovenste helft van een maatsoort is geen kruis', () => {
  const t = sjabloon('kruis', ia);
  const kop = lees(({ teken, zet, y }) => {
    [0, 3, -1].forEach((stap, k) => teken('kruis', sleutelRechts + 8 + k * 24, stap));
    const x = sleutelRechts + 88;
    teken('kruis', x, 2, { hoog: (ia * 2.1) / t.hoogte });
    for (let py = y(4) + 3; py <= y(8); py += 1) for (let i = 0; i < t.breedte; i += 1) zet(x + i, py);
  });
  assert.deepEqual(stappen(kop), [0, 3, -1]);
});
