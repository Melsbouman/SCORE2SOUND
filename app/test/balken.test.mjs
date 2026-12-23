import test from 'node:test';
import assert from 'node:assert/strict';
import { autoBalken } from '../src/model/balken.mjs';

// Maak een stem van duren; een negatieve duur is een rust.
function stem(duren, extra = {}) {
  let start = 0;
  return duren.map((d) => {
    const element = { soort: d < 0 ? 'rust' : 'noot', start, duur: Math.abs(d), notenbalk: 1, ...extra };
    start += element.duur;
    return element;
  });
}
const groepen = (teller, noemer, duren, index = 1) => {
  const elementen = stem(duren);
  const balken = autoBalken({ index, maatsoort: { teller, noemer } }, elementen);
  const uit = [];
  for (const element of elementen) {
    if (balken.get(element) === 'begin') uit.push(0);
    if (balken.has(element)) uit[uit.length - 1] += 1;
  }
  return uit;
};
const keer = (n, d) => Array(n).fill(d);

test('4/4: achtsten per halve maat, zestienden per tel', () => {
  assert.deepEqual(groepen(4, 4, keer(8, 240)), [4, 4]);
  assert.deepEqual(groepen(4, 4, keer(16, 120)), [4, 4, 4, 4]);
  assert.deepEqual(groepen(4, 4, [240, 120, 120, 240, 240, 960]), [3, 2]);
});

test('3/4, 2/4 en 6/8', () => {
  assert.deepEqual(groepen(3, 4, keer(6, 240)), [6]);
  assert.deepEqual(groepen(3, 4, [240, 240, 480, 240, 240]), [2, 2]);
  assert.deepEqual(groepen(2, 4, keer(4, 240)), [2, 2]);
  assert.deepEqual(groepen(6, 8, keer(6, 240)), [3, 3]);
});

test('rust breekt de balk, een losse achtste houdt zijn vlag', () => {
  assert.deepEqual(groepen(4, 4, [240, -240, 240, 240, 960]), [2]);
  assert.deepEqual(groepen(4, 4, [240, 480, 240, 960]), []);
});

test('opmaat telt vanaf het einde van de maat', () => {
  assert.deepEqual(groepen(4, 4, keer(3, 240), 0), [3]);
  assert.deepEqual(groepen(2, 4, keer(3, 240), 0), [2]);
});

test('eigen balken van de partituur blijven de baas', () => {
  const elementen = stem(keer(8, 240));
  elementen[0].balk = 'begin';
  elementen[1].balk = 'eind';
  assert.equal(autoBalken({ index: 1, maatsoort: { teller: 4, noemer: 4 } }, elementen).size, 0);
});
