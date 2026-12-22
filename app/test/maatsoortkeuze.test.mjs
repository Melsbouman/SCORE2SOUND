import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kiesMaatsoorten } from '../src/herkenning/maatsoortkeuze.mjs';

const ms = (naam) => { const [teller, noemer] = naam.split('/').map(Number); return { teller, noemer }; };
// Een maat met noten van samen `kwarten` kwartnoten; null is een maat met alleen een hele rust.
const maat = (kwarten) => ({ elementen: kwarten === null ? [{ start: 0, duur: 1920, heleMaat: true }] : [{ start: 0, duur: kwarten * 480 }] });
const kies = (lengtes, grenzen) => {
  const maten = lengtes.map(maat);
  kiesMaatsoorten(maten, grenzen);
  return { maten, namen: maten.map((m) => `${m.maatsoort.teller}/${m.maatsoort.noemer}`).join(' ') };
};
const keer = (n, waarde) => Array(n).fill(waarde);

test('een fout gelezen 5/2 midden in een stuk in 4/4 telt niet', () => {
  const { namen } = kies(keer(12, 4), [{ vanaf: 0, maatsoort: ms('4/4') }, { vanaf: 5, maatsoort: ms('5/2') }]);
  assert.equal(namen, keer(12, '4/4').join(' '));
});

test('een gemiste 4/4 na een maat 2/4 komt terug', () => {
  const { namen } = kies([...keer(5, 4), 2, ...keer(8, 4)], [{ vanaf: 0, maatsoort: ms('4/4') }, { vanaf: 5, maatsoort: ms('2/4') }]);
  assert.equal(namen, [...keer(5, '4/4'), '2/4', ...keer(8, '4/4')].join(' '));
});

test('een gelezen wisseling voor een maat blijft staan', () => {
  const { namen } = kies([4, 4, 3, 4, 4], [{ vanaf: 0, maatsoort: ms('4/4') }, { vanaf: 2, maatsoort: ms('3/4') }, { vanaf: 3, maatsoort: ms('4/4') }]);
  assert.equal(namen, '4/4 4/4 3/4 4/4 4/4');
});

test('van onzekere opties wint die waar de maten in passen', () => {
  const { namen } = kies(keer(4, 3), [{ vanaf: 0, opties: [ms('2/4'), ms('3/4')] }]);
  assert.equal(namen, keer(4, '3/4').join(' '));
});

test('losse foute maten veranderen de maatsoort niet', () => {
  const { namen } = kies([4, 3, 4, 3, 3, 4, 4], [{ vanaf: 0, maatsoort: ms('4/4') }]);
  assert.equal(namen, keer(7, '4/4').join(' '));
});

test('een stuk zonder gelezen maatsoort begint in wat past', () => {
  assert.equal(kies([3, 3, 3], []).namen, '3/4 3/4 3/4');
  assert.equal(kies([3, 4, 4], []).namen, '4/4 4/4 4/4');
});

test('een hele rust vult de gekozen maat, en het teken C blijft', () => {
  const { maten } = kies([3, null, 3], [{ vanaf: 0, maatsoort: ms('3/4') }]);
  assert.equal(maten[1].elementen[0].duur, 1440);
  const alla = kies([4, 4], [{ vanaf: 0, maatsoort: { ...ms('2/2'), symbool: 'cut' } }]).maten;
  assert.equal(alla[1].maatsoort.symbool, 'cut');
});

test('zonder maten gebeurt er niets', () => assert.doesNotThrow(() => kiesMaatsoorten([], [])));
