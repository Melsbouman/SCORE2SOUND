import test from 'node:test';
import assert from 'node:assert/strict';
import { bereikIds, knipNoten, kopieerNoten, plakNoten } from '../src/model/noten-plakken.mjs';

const noot = (stap, start, duur, extra = {}) => ({
  soort: 'noot', start, duur, stem: 1, notenbalk: 1, toonhoogte: { stap, alter: 0, octaaf: 4 }, akkoord: false,
  overbinding: { begin: false, eind: false }, articulaties: [], legato: { begin: false, eind: false },
  versiering: null, zekerheid: 1, ...extra,
});
const rust = (start, duur) => ({ soort: 'rust', start, duur, stem: 1, notenbalk: 1, heleMaat: false, zekerheid: 1 });
const stuk = (...maten) => ({
  partijen: [{
    id: 'P1',
    maten: maten.map((elementen, index) => ({ index, maatsoort: { teller: 4, noemer: 4 }, elementen })),
  }],
});
const vier = (stappen) => [...stappen].map((stap, index) => noot(stap, index * 480, 480));
const lees = (partituur, maat) => partituur.partijen[0].maten[maat].elementen
  .map((element) => `${element.soort === 'rust' ? '-' : element.toonhoogte.stap}${element.duur}${
    element.overbinding?.begin ? '~' : ''}`).join(' ');

test('bereikIds geeft alles van de eerste tot en met de laatste noot, ook over de maatstreep', () => {
  const partituur = stuk(vier('CDEF'), vier('GABC'));
  assert.deepEqual(bereikIds(partituur, 'n-P1-1-1', 'n-P1-0-2'),
    ['n-P1-0-2', 'n-P1-0-3', 'n-P1-1-0', 'n-P1-1-1']);
});

test('plakken vervangt dezelfde klinkende duur en laat de maten vol', () => {
  const partituur = stuk([noot('C', 0, 240), noot('D', 240, 240), noot('E', 480, 960), rust(1440, 480)], vier('GABC'));
  const klembord = kopieerNoten(partituur, ['n-P1-0-0', 'n-P1-0-2']);
  const nieuw = plakNoten(partituur, 'n-P1-1-1', klembord);
  assert.equal(lees(nieuw, 1), 'G480 C240 D240 E960');
  assert.equal(lees(nieuw, 0), lees(partituur, 0));
});

test('een noot over de maatstreep wordt overgebonden en de rest van de oude noot wordt rust', () => {
  const partituur = stuk([noot('C', 0, 960), rust(960, 960)], vier('DEFG'), [noot('A', 0, 1920)]);
  const nieuw = plakNoten(partituur, 'n-P1-1-3', kopieerNoten(partituur, ['n-P1-0-0']));
  assert.equal(lees(nieuw, 1), 'D480 E480 F480 C480~');
  assert.equal(lees(nieuw, 2), 'C480 -1440');
});

test('knippen zet rusten op de plek en onthoudt de noten', () => {
  const partituur = stuk(vier('CDEF'));
  const geknipt = knipNoten(partituur, ['n-P1-0-1', 'n-P1-0-2']);
  assert.equal(lees(geknipt.partituur, 0), 'C480 -960 F480');
  assert.equal(lees(plakNoten(geknipt.partituur, 'n-P1-0-0', geknipt.klembord), 0), 'D480 E480 -480 F480');
});

test('plakken voorbij het einde geeft een melding en laat het stuk zoals het was', () => {
  const partituur = stuk(vier('CDEF'));
  const klembord = kopieerNoten(partituur, ['n-P1-0-0', 'n-P1-0-3']);
  assert.throws(() => plakNoten(partituur, 'n-P1-0-2', klembord), /passen niet meer in het stuk/);
});
