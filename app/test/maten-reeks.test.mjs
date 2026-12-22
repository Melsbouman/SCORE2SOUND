import test from 'node:test';
import assert from 'node:assert/strict';
import { plakMaten } from '../src/model/maten-bewerken.mjs';

test('maten 1 en 2 plakken op maat 3 vervangt maat 3 en 4', () => {
  const partituur = {
    partijen: [{
      id: 'P1',
      maten: [
        { nummer: '1', index: 0, elementen: [{ soort: 'noot', toonhoogte: { stap: 'C', alter: 0, octaaf: 4 } }] },
        { nummer: '2', index: 1, elementen: [{ soort: 'noot', toonhoogte: { stap: 'D', alter: 0, octaaf: 4 } }] },
        { nummer: '3', index: 2, elementen: [{ soort: 'noot', toonhoogte: { stap: 'E', alter: 0, octaaf: 4 } }] },
        { nummer: '4', index: 3, elementen: [{ soort: 'noot', toonhoogte: { stap: 'F', alter: 0, octaaf: 4 } }] },
      ],
    }],
  };

  const nieuw = plakMaten(partituur, 'P1', 0, 1, 2);

  assert.equal(nieuw.partijen[0].maten.length, 4);
  assert.deepEqual(nieuw.partijen[0].maten[2].elementen, partituur.partijen[0].maten[0].elementen);
  assert.deepEqual(nieuw.partijen[0].maten[3].elementen, partituur.partijen[0].maten[1].elementen);
});
