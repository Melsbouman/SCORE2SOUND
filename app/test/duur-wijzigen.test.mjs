// Duur wijzigen in de selectiemodus: de maat blijft precies vol.
import test from 'node:test';
import assert from 'node:assert/strict';
import { maakRust, nootBijLetter, zetDuur } from '../src/model/corrigeren.mjs';
import { schrijfNoot } from '../src/model/invoeren.mjs';

const toonhoogte = { stap: 'C', alter: 0, octaaf: 4 };
const noot = (start, duur, extra = {}) => ({
  soort: 'noot', start, duur, stem: 1, notenbalk: 1, toonhoogte, akkoord: false,
  overbinding: { begin: false, eind: false }, articulaties: [],
  legato: { begin: false, eind: false }, versiering: null, zekerheid: 1, ...extra,
});
const rust = (start, duur, extra = {}) => ({
  soort: 'rust', start, duur, stem: 1, notenbalk: 1, heleMaat: false, zekerheid: 1, ...extra,
});
const tri = (begin, eind) => ({ tuplet: { aantal: 3, normaal: 2, begin, eind } });
const stuk = (...maten) => ({
  partijen: [{
    id: 'P1',
    maten: maten.map((elementen, index) => ({
      index, nummer: index + 1, maatsoort: { teller: 4, noemer: 4 }, elementen,
    })),
  }],
});
const kort = (partituur, maat = 0) => partituur.partijen[0].maten[maat].elementen
  .map((element) => [element.soort, element.start, element.duur]);
const vier = () => stuk([noot(0, 480), noot(480, 480), noot(960, 480), noot(1440, 480)]);

test('korter zet een rust achter de noot', () => {
  assert.deepEqual(kort(zetDuur(vier(), 'n-P1-0-0', 240)).slice(0, 3),
    [['noot', 0, 240], ['rust', 240, 240], ['noot', 480, 480]]);
});

test('langer neemt tijd van de noten erna; wat half overblijft wordt korter', () => {
  assert.deepEqual(kort(zetDuur(vier(), 'n-P1-0-0', 720)),
    [['noot', 0, 720], ['noot', 720, 240], ['noot', 960, 480], ['noot', 1440, 480]]);
});

test('een noot die niet in de maat past loopt met een overbinding door', () => {
  const na = zetDuur(stuk([rust(0, 1440), noot(1440, 480)], [noot(0, 960), rust(960, 960)]), 'n-P1-0-1', 960);
  const [, eerste] = na.partijen[0].maten[0].elementen;
  const [tweede] = na.partijen[0].maten[1].elementen;
  assert.equal(eerste.overbinding.begin, true);
  assert.equal(tweede.overbinding.eind, true);
  assert.deepEqual(kort(na, 1), [['noot', 0, 480], ['noot', 480, 480], ['rust', 960, 960]]);
});

test('zonder volgende maat verandert er niets', () => {
  const voor = stuk([rust(0, 1440), noot(1440, 480)]);
  assert.deepEqual(zetDuur(voor, 'n-P1-0-1', 960), voor);
});

test('in een te lange maat maakt inkorten de maat goed, zonder nieuwe rust', () => {
  const lang = stuk([noot(0, 960), noot(960, 480), noot(1440, 480), noot(1920, 480)]);
  assert.deepEqual(kort(zetDuur(lang, 'n-P1-0-0', 480)),
    [['noot', 0, 480], ['noot', 480, 480], ['noot', 960, 480], ['noot', 1440, 480]]);
});

test('in een te korte maat eet verlengen de rest niet op', () => {
  const kortStuk = stuk([noot(0, 240), noot(240, 480), noot(720, 480)]);
  assert.deepEqual(kort(zetDuur(kortStuk, 'n-P1-0-0', 960)),
    [['noot', 0, 960], ['noot', 960, 480], ['noot', 1440, 480]]);
});

const triool = () => stuk([noot(0, 160, tri(true, false)), noot(160, 160, tri(false, false)),
  noot(320, 160, tri(false, true)), rust(480, 1440)]);

test('duur in een triool: de gevraagde waarde is de genoteerde', () => {
  const na = zetDuur(triool(), 'n-P1-0-1', 480);
  assert.deepEqual(kort(na), [['noot', 0, 160], ['noot', 160, 320], ['rust', 480, 1440]]);
  assert.equal(na.partijen[0].maten[0].elementen[0].tuplet.begin, true);
  assert.equal(na.partijen[0].maten[0].elementen[1].tuplet.eind, true);
});

test('overtypen en rust maken in een triool houden de triool heel', () => {
  for (const na of [schrijfNoot(triool(), 'P1', 0, 160, 240, toonhoogte), maakRust(triool(), 'n-P1-0-1')]) {
    const elementen = na.partijen[0].maten[0].elementen.slice(0, 3);
    assert.deepEqual(elementen.map((element) => element.duur), [160, 160, 160]);
    assert.ok(elementen.every((element) => element.tuplet));
  }
});

test('een waarde zo groot als de triool vervangt haar door een gewone noot', () => {
  const na = zetDuur(triool(), 'n-P1-0-0', 960);
  assert.deepEqual(kort(na), [['noot', 0, 960], ['rust', 960, 960]]);
  assert.equal(na.partijen[0].maten[0].elementen[0].tuplet, undefined);
});

test('een versieringsnoot gaat niet mee als de hoofdnoot een rust wordt', () => {
  const na = maakRust(stuk([noot(0, 0, { voorslag: { schuin: true } }), noot(0, 480), rust(480, 1440)]), 'n-P1-0-1');
  assert.deepEqual(kort(na), [['noot', 0, 0], ['rust', 0, 480], ['rust', 480, 1440]]);
});

test('overgebonden noten veranderen samen van toonhoogte', () => {
  const na = nootBijLetter(stuk(
    [rust(0, 1440), noot(1440, 480, { overbinding: { begin: true, eind: false } })],
    [noot(0, 480, { overbinding: { begin: false, eind: true } }), rust(480, 1440)],
  ), 'n-P1-0-1', 'D');
  assert.equal(na.partijen[0].maten[1].elementen[0].toonhoogte.stap, 'D');
});
