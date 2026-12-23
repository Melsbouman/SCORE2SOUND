import test from 'node:test';
import assert from 'node:assert/strict';
import { keurMaatGoed, zetAlter } from '../src/model/corrigeren.mjs';
import { controleerMaatduur } from '../src/controle/maatduur.mjs';
import { vernieuwMeldingen } from '../src/controle/meldingen.mjs';
import { twijfelmaten } from '../src/controle/twijfelmaten.mjs';

const noot = (duur, zekerheid) => ({
  soort: 'noot', start: 0, duur, stem: 1, notenbalk: 1, toonhoogte: { stap: 'C', alter: 0, octaaf: 5 }, akkoord: false,
  overbinding: { begin: false, eind: false }, articulaties: [], legato: { begin: false, eind: false }, versiering: null, zekerheid,
});
const scan = (...elementen) => ({ bron: { herkenning: 'eigen' }, partijen: [{ id: 'P1', naam: 'Cornet', maten: [
  { nummer: '1', index: 0, maatsoort: { teller: 4, noemer: 4 }, elementen },
] }] });

test('een goedgekeurde maat verdwijnt uit de meldingen, ook met een afwijkende duur', () => {
  const oud = scan(noot(480, 1));
  const herkenning = { soort: 'herkenning', partij: 'P1', maat: 0, tekst: 'Twijfel.' };
  const na = keurMaatGoed(oud, 'P1', 0);
  assert.deepEqual(vernieuwMeldingen([herkenning], na, oud), []);
  assert.deepEqual(controleerMaatduur(JSON.parse(JSON.stringify(na))), []);
  const gewijzigd = zetAlter(na, 'n-P1-0-0', 1);
  assert.equal(vernieuwMeldingen([], gewijzigd, na).length, 1);
});

test('een losse onzekere noot maakt er een maat om na te kijken van, tot je hem goedkeurt', () => {
  const partituur = scan(noot(1920, 0.5));
  assert.deepEqual(twijfelmaten(partituur).map((item) => item.reden), ['noot']);
  assert.deepEqual(twijfelmaten(keurMaatGoed(partituur, 'P1', 0)), []);
});
