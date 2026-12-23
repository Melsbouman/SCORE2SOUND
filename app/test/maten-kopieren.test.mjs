import test from 'node:test';
import assert from 'node:assert/strict';
import { plakMaten } from '../src/model/maten-bewerken.mjs';

const noot = (stap, extra = {}) => ({ soort: 'noot', start: 0, duur: 1920, toonhoogte: { stap, alter: 0, octaaf: 4 }, ...extra });
const partij = (id, ...inhoud) => ({
  id,
  maten: inhoud.map((elementen, index) => ({ nummer: String(index + 1), index, maatsoort: { teller: 4, noemer: 4 }, elementen })),
});
const stappen = (p) => p.maten.map((maat) => maat.elementen.map((e) => e.toonhoogte?.stap ?? 'r').join(''));

test('maat 1 plakken op maat 3 vervangt de inhoud, zonder maten toe te voegen', () => {
  const partituur = { partijen: [partij('P1', [noot('C', { plek: { blad: 1 } })], [noot('D')], [noot('E')])] };

  const nieuw = plakMaten(partituur, 'P1', 0, 0, 2);

  assert.deepEqual(stappen(nieuw.partijen[0]), ['C', 'D', 'C']);
  assert.equal(nieuw.partijen[0].maten[2].elementen[0].plek, undefined);
  assert.equal(stappen(partituur.partijen[0])[2], 'E');
});

test('plakken in een andere partij laat de bronpartij staan, en stopt aan het eind', () => {
  const partituur = { partijen: [partij('P1', [noot('C')], [noot('D')]), partij('P2', [noot('E')], [noot('F')])] };

  const nieuw = plakMaten(partituur, 'P1', 0, 1, 1, 'P2');

  assert.deepEqual(stappen(nieuw.partijen[0]), ['C', 'D']);
  assert.deepEqual(stappen(nieuw.partijen[1]), ['E', 'C']);
});

test('overbindingen over de rand van het geplakte stuk vervallen', () => {
  const bogen = (begin, eind) => ({ overbinding: { begin, eind } });
  const partituur = {
    partijen: [partij('P1',
      [noot('C', bogen(true, true))],
      [noot('D', bogen(true, false))],
      [noot('E', bogen(false, true))],
      [noot('F', bogen(false, true))])],
  };

  const maten = plakMaten(partituur, 'P1', 0, 0, 2).partijen[0].maten;

  assert.equal(maten[1].elementen[0].overbinding.begin, false);
  assert.deepEqual(maten[2].elementen[0].overbinding, { begin: false, eind: false });
  assert.equal(maten[3].elementen[0].overbinding.eind, false);
});

test('op een meermaatsrust kun je niet plakken', () => {
  const partituur = { partijen: [partij('P1', [noot('C')], [noot('D')])] };
  partituur.partijen[0].maten[1].maatrust = 4;

  assert.throws(() => plakMaten(partituur, 'P1', 0, 0, 1), /meermaatsrust/);
});
