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
    partijId: 'p1', maatIndex: 0, doel: stuk().partijen[0].maten[0].elementen[0],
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

const piano = () => ({
  partijen: [{
    id: 'p1',
    maten: [{
      nummer: '1', maatsoort: { teller: 4, noemer: 4 }, toonsoort: { kwinten: 0 },
      sleutels: [viool, { ...bas, notenbalk: 2 }],
      elementen: [
        { soort: 'noot', start: 0, duur: 480, stem: 1, notenbalk: 1, toonhoogte: { stap: 'C', alter: 0, octaaf: 5 } },
        { soort: 'rust', start: 0, duur: 1920, stem: 5, notenbalk: 2 },
        { soort: 'rust', start: 480, duur: 1440, stem: 1, notenbalk: 1 },
      ],
    }],
  }],
});
const tonen = (uit) => uit.partituur.partijen[0].maten[0].elementen
  .filter((element) => element.soort === 'noot')
  .map((element) => `${element.toonhoogte.stap}${element.toonhoogte.octaaf}@${element.start}/${element.notenbalk}`);

test('een klik boven een noot met dezelfde duur maakt een akkoord, niet twee keer dezelfde toon', () => {
  const basis = piano();
  const keuze = { partijId: 'p1', maatIndex: 0, doel: basis.partijen[0].maten[0].elementen[0], fractie: 0, duur: 480 };
  const uit = zetNootOpKlik(basis, { ...keuze, stappen: 7 });
  assert.deepEqual(tonen(uit).sort(), ['C5@0/1', 'E5@0/1']);
  assert.equal(zetNootOpKlik(basis, { ...keuze, stappen: 5 }), null);
});

test('een klik op een noot met een andere duur vervangt die noot', () => {
  const basis = piano();
  const uit = zetNootOpKlik(basis, {
    partijId: 'p1', maatIndex: 0, doel: basis.partijen[0].maten[0].elementen[0],
    fractie: 0, stappen: 7, duur: 960,
  });
  assert.deepEqual(tonen(uit), ['E5@0/1']);
});

test('een klik op de onderste balk volgt de sleutel en stem van die balk', () => {
  const basis = piano();
  const uit = zetNootOpKlik(basis, {
    partijId: 'p1', maatIndex: 0, doel: basis.partijen[0].maten[0].elementen[1],
    fractie: 0, stappen: 0, duur: 480,
  });
  assert.deepEqual(tonen(uit).sort(), ['C5@0/1', 'G2@0/2']);
  const nieuw = uit.partituur.partijen[0].maten[0].elementen.filter((element) => element.notenbalk === 2);
  assert.ok(nieuw.every((element) => element.stem === 5));
  assert.equal(nieuw.reduce((som, element) => som + element.duur, 0), 1920);
});
