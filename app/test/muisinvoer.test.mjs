import test from 'node:test';
import assert from 'node:assert/strict';
import { startInRust, toonhoogteOpHoogte, zetNootOpKlik } from '../src/model/muisinvoer.mjs';
import { duurUitStatus, startMuisInvoer } from '../public/js/muisinvoer.js';

const viool = { teken: 'G', lijn: 2, notenbalk: 1, octaafVerschuiving: 0 };
const bas = { teken: 'F', lijn: 4, notenbalk: 1, octaafVerschuiving: 0 };
const stuk = () => ({
  partijen: [{
    id: 'p1',
    maten: [{
      nummer: '1', maatsoort: { teller: 4, noemer: 4 }, toonsoort: { kwinten: 0 }, sleutels: [viool],
      elementen: [{ soort: 'rust', start: 0, duur: 1920, stem: 1, notenbalk: 1 }],
    }],
  }],
});

test('de hoogte op de balk geeft de toonhoogte volgens sleutel en voortekening', () => {
  assert.deepEqual(toonhoogteOpHoogte(viool, 0, 0), { stap: 'E', alter: 0, octaaf: 4 });
  assert.deepEqual(toonhoogteOpHoogte(viool, 0, -2), { stap: 'C', alter: 0, octaaf: 4 });
  assert.deepEqual(toonhoogteOpHoogte(viool, 1, 8), { stap: 'F', alter: 1, octaaf: 5 });
  assert.deepEqual(toonhoogteOpHoogte(bas, -1, 2), { stap: 'B', alter: -1, octaaf: 2 });
  assert.equal(toonhoogteOpHoogte({ teken: 'percussion' }, 0, 0), null);
});

test('de breedte van een lange rust kiest de beginplek', () => {
  const rust = { start: 0, duur: 1920 };
  assert.equal(startInRust(rust, 0.1, 480), 0);
  assert.equal(startInRust(rust, 0.6, 480), 960);
  assert.equal(startInRust(rust, 1.4, 480), 1440);
});

test('een klik zet een noot en schuift de cursor door', () => {
  const uit = zetNootOpKlik(stuk(), {
    partijId: 'p1', maatIndex: 0, rust: stuk().partijen[0].maten[0].elementen[0],
    fractie: 0.3, stappen: 2, duur: 480,
  });
  const elementen = uit.partituur.partijen[0].maten[0].elementen;
  const noot = elementen.find((element) => element.soort === 'noot');
  assert.equal(noot.start, 480);
  assert.equal(noot.toonhoogte.stap, 'G');
  assert.equal(uit.volgende, `n-p1-0-${elementen.indexOf(noot) + 1}`);
});

test('de duur komt uit de regel van de invoerstand', () => {
  assert.equal(duurUitStatus('Duur: kwart, maat 3'), 480);
  assert.equal(duurUitStatus('Duur: half met punt, maat 1'), 1440);
  assert.equal(duurUitStatus(''), null);
});

test('buiten de invoerstand laat de klik alles zoals het was', () => {
  let klik;
  startMuisInvoer({ stand: {} }, {
    vlak: { addEventListener: (soort, functie) => { klik = functie; } },
    pagina: { querySelector: () => null },
  });
  klik({ stopPropagation: () => assert.fail('niet tegenhouden') });
});
