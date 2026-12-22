import test from 'node:test';
import assert from 'node:assert/strict';
import { twijfelmaten } from '../src/controle/twijfelmaten.mjs';
import { keurMaatGoed } from '../src/model/corrigeren.mjs';
import { vingerafdruk } from '../src/model/vingerafdruk.mjs';

const noot = (start, duur, stap = 'C') => ({ soort: 'noot', start, duur, stem: 1, notenbalk: 1, toonhoogte: { stap, alter: 0, octaaf: 5 }, zekerheid: 0.9 });
const rust = (start, duur, zekerheid = 0.9) => ({ soort: 'rust', start, duur, stem: 1, notenbalk: 1, heleMaat: false, zekerheid });
const maat = (index, elementen) => ({ index, nummer: String(index + 1), opmaat: false, maatsoort: { teller: 4, noemer: 4 }, elementen });
const scan = (...maten) => ({ bron: { herkenning: 'browser' }, partijen: [{ id: 'P1', naam: 'A', maten }] });
const goed = (index) => maat(index, [noot(0, 1920)]);

test('alleen maten die waarschijnlijk niet kloppen tellen mee', () => {
  const melding = maat(3, [noot(0, 1920)]);
  melding.nakijken = vingerafdruk(melding);
  const lijst = twijfelmaten(scan(goed(0), maat(1, [noot(0, 480)]), maat(2, [noot(0, 960), rust(960, 960, 0.5)]), melding));
  assert.deepEqual(lijst.map((t) => [t.maat, t.reden]), [[1, 'maatduur'], [2, 'rust'], [3, 'scan']]);
});

test('eigen of nagekeken partituren krijgen geen markeringen', () => {
  const partituur = scan(maat(0, [noot(0, 480)]));
  assert.deepEqual(twijfelmaten({ ...partituur, bron: undefined }), []);
  assert.deepEqual(twijfelmaten({ ...partituur, nagekeken: true }), []);
});

test('een verbeterde maat verdwijnt uit de lijst', () => {
  const lang = maat(0, [noot(0, 1920)]);
  lang.nakijken = vingerafdruk(lang);
  assert.equal(twijfelmaten(scan(lang)).length, 1);
  lang.elementen[0].toonhoogte.stap = 'D';
  assert.equal(twijfelmaten(scan(lang)).length, 0);
});

test('goedkeuren blijft na opslaan en openen, tot de maat weer verandert', () => {
  const na = keurMaatGoed(scan(maat(0, [noot(0, 480)])), 'P1', 0);
  const geopend = JSON.parse(JSON.stringify(na));
  assert.equal(twijfelmaten(geopend).length, 0);
  geopend.partijen[0].maten[0].elementen[0].duur = 240;
  assert.equal(twijfelmaten(geopend).length, 1);
});

test('twee partijen op dezelfde maat tellen als een maat', () => {
  const partituur = scan(maat(0, [noot(0, 480)]));
  partituur.partijen.push({ id: 'P2', naam: 'B', maten: [maat(0, [noot(0, 480)])] });
  const lijst = twijfelmaten(partituur);
  assert.equal(lijst.length, 1);
  assert.deepEqual(lijst[0].partijen, ['P1', 'P2']);
});
