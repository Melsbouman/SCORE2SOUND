import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leesId } from '../src/model/corrigeren.mjs';

const bron = readFileSync(new URL('../public/js/views/editor.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const stuk = bron.slice(bron.indexOf('  function maatKeuze() {'), bron.indexOf('  function onthoudGekozenMaten'));

function maak(stand) {
  const meldingen = [];
  const functies = new Function('leesId', 'meld', 'stand', `
    let { gekozenMaat = null, gekozenTot = null, gekozenIds = [], invoermodus = false, gekozenPartijId = 'P1' } = stand;
    const app = { meld };
    ${stuk}
    return { maatKeuze, naarMaat };
  `)(leesId, (naam, waarde) => meldingen.push([naam, waarde]), stand);
  return { ...functies, meldingen };
}

test('bij een gekozen noot werken de maatknoppen op de maat van die noot', () => {
  const { maatKeuze, naarMaat, meldingen } = maak({ gekozenIds: ['n-P1-4-2'] });
  assert.deepEqual(maatKeuze(), { van: 4, tot: null });
  naarMaat();
  assert.deepEqual(meldingen, [
    ['kies-noot', { id: null }],
    ['kies-maat', { maat: 4, tot: null, partijId: 'P1' }],
  ]);
});

test('een reeks noten geeft de maten waarin hij ligt', () => {
  assert.deepEqual(maak({ gekozenIds: ['n-P1-6-0', 'n-P1-5-3'] }).maatKeuze(), { van: 5, tot: 6 });
});

test('een gekozen maat gaat voor; in de invoerstand en zonder keuze is er geen maat van een noot', () => {
  const gekozen = maak({ gekozenMaat: 1, gekozenTot: 3, gekozenIds: ['n-P1-4-2'] });
  assert.deepEqual(gekozen.maatKeuze(), { van: 1, tot: 3 });
  gekozen.naarMaat();
  assert.deepEqual(gekozen.meldingen, []);
  assert.equal(maak({ gekozenIds: ['n-P1-4-2'], invoermodus: true }).maatKeuze(), null);
  assert.equal(maak({}).maatKeuze(), null);
});
