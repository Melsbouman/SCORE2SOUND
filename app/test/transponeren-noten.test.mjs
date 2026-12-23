import test from 'node:test';
import assert from 'node:assert/strict';
import { transponeerNoten, transponeerHelePartij } from '../src/model/transponeren.mjs';
import { naam } from '../src/model/toonhoogte.mjs';

function noot(stap, octaaf, start, extra = {}) {
  return { soort: 'noot', start, duur: 480, stem: 1, notenbalk: 1, toonhoogte: { stap, alter: 0, octaaf }, zekerheid: 1, ...extra };
}

function stuk(kwinten, elementen) {
  return { partijen: [{ id: 'p1', naam: 'Cornet', maten: [{ index: 0, toonsoort: { kwinten }, elementen }] }] };
}

const namen = (partituur) => partituur.partijen[0].maten[0].elementen.map((element) => naam(element.toonhoogte));

test('een halve toon volgt de toonsoort en raakt alleen de gekozen noten', () => {
  const partituur = stuk(1, [noot('F', 4, 0), noot('G', 4, 480)]);
  assert.deepEqual(namen(transponeerNoten(partituur, ['n-p1-0-0'], 'halve', 1)), ['Fis4', 'G4']);
  assert.deepEqual(namen(transponeerNoten(stuk(-2, [noot('A', 4, 0)]), ['n-p1-0-0'], 'halve', 1)), ['Bes4']);
  assert.deepEqual(namen(transponeerNoten(stuk(0, [noot('B', 3, 0)]), ['n-p1-0-0'], 'halve', 1)), ['C4']);
  assert.deepEqual(namen(partituur), ['F4', 'G4']);
});

test('een interval houdt de toonstap goed en overgebonden noten gaan samen mee', () => {
  const partituur = stuk(0, [
    noot('C', 4, 0, { overbinding: { begin: true, eind: false } }),
    noot('C', 4, 480, { overbinding: { begin: false, eind: true } }),
  ]);
  assert.deepEqual(namen(transponeerNoten(partituur, ['n-p1-0-0'], 'kleine-terts', 1)), ['Es4', 'Es4']);
  assert.deepEqual(namen(transponeerNoten(partituur, ['n-p1-0-0', 'n-p1-0-1'], 'octaaf', -1)), ['C3', 'C3']);
});

test('een hele partij krijgt de toonsoort mee', () => {
  const partituur = stuk(0, [noot('C', 4, 0), noot('E', 4, 480)]);
  const hoger = transponeerHelePartij(partituur, 'p1', 'grote-secunde', 1);
  assert.equal(hoger.partijen[0].maten[0].toonsoort.kwinten, 2);
  assert.deepEqual(namen(hoger), ['D4', 'Fis4']);
  // Een halve toon boven C is Des (vijf mollen), niet Cis (zeven kruisen).
  const half = transponeerHelePartij(partituur, 'p1', 'halve', 1);
  assert.equal(half.partijen[0].maten[0].toonsoort.kwinten, -5);
  assert.deepEqual(namen(half), ['Des4', 'F4']);
  assert.equal(partituur.partijen[0].maten[0].toonsoort.kwinten, 0);
});

test('buiten het bereik geeft een duidelijke fout', () => {
  assert.throws(() => transponeerNoten(stuk(0, [noot('C', 9, 0)]), ['n-p1-0-0'], 'octaaf', 1), /Zo ver kan niet/);
});
