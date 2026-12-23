import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getekendeMaten, plekVanMaat } from '../src/model/getekende-maten.mjs';

const rust = { elementen: [{ soort: 'rust' }] };
const noot = { elementen: [{ soort: 'noot' }] };
const meermaats = [{ ...rust, maatrust: 3 }, { ...rust, verborgen: true }, { ...rust, verborgen: true }, noot, noot];

test('na een meermaatsrust hoort de tweede getekende maat bij de vierde maat van het stuk', () => {
  const getekend = getekendeMaten([[{ maten: meermaats }]]);
  assert.deepEqual(getekend, [0, 3, 4]);
  assert.equal(plekVanMaat(getekend, 3), 1);
  assert.equal(plekVanMaat(getekend, 2), 0);
  assert.equal(plekVanMaat([], 7), 7);
});

test('speelt een andere partij mee, dan worden alle maten getekend; elk blad telt opnieuw', () => {
  const vol = { maten: [noot, noot, noot, noot, noot] };
  assert.deepEqual(getekendeMaten([[{ maten: meermaats }, vol]]), [0, 1, 2, 3, 4]);
  const tweeBladen = getekendeMaten([[{ maten: meermaats }], [{ maten: meermaats }]]);
  assert.deepEqual(tweeBladen, [0, 3, 4, 0, 3, 4]);
  assert.equal(plekVanMaat(tweeBladen, 4), 2);
});

test('een meermaatsrust met noten erin wordt gewoon uitgeschreven', () => {
  const maten = [{ ...rust, maatrust: 2 }, { ...noot, verborgen: true }, noot];
  assert.deepEqual(getekendeMaten([[{ maten }]]), [0, 1, 2]);
});

test('de weergave en het tempo vertalen getekende maten naar maten van het stuk', () => {
  const lees = (pad) => readFileSync(new URL(pad, import.meta.url), 'utf8');
  const weergave = lees('../public/js/weergave.js');
  assert.match(weergave, /getekend = getekendeMaten\(/);
  assert.doesNotMatch(weergave, /maten\(\)\[(index|maatIndex)\]/);
  assert.match(lees('../public/js/views/tempo.js'), /dataset\.maat/);
});
