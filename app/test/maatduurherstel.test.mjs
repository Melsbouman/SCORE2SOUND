import test from 'node:test';
import assert from 'node:assert/strict';
import { herstelMaatduur } from '../src/model/maatduurherstel.mjs';

// Een maat 4/4 uit een rij elementen: { d: duur, x, rust, stok, balk }. De x volgt uit de echte duur, zoals op een gedrukt blad.
function maat(index, rij) {
  let start = 0;
  const elementen = rij.map(({ d, x, rust = false, stok = true, balk }) => {
    const element = {
      soort: rust ? 'rust' : 'noot', start, duur: d, stem: 1, notenbalk: 1, zekerheid: 0.9, plek: { x: x - 5, breedte: 10 },
      lezing: rust ? { soort: 'kwart' } : { stok, delingen: 0, soort: 'zwart', score: 0.9 },
    };
    if (!rust) element.toonhoogte = { stap: 'C', alteratie: 0, octaaf: 4 };
    if (balk) element.balk = balk;
    start += d;
    return element;
  });
  return { index, nummer: String(index + 1), maatsoort: { teller: 4, noemer: 4 }, vak: { blad: 0, balk: 0, rechts: 400 }, elementen };
}
const goed = (i) => maat(i, [0, 100, 200, 300].map((x) => ({ d: 480, x })));
const partituur = (...maten) => ({ partijen: [{ id: 'P1', maten }] });
const duren = (uit, i) => uit.partituur.partijen[0].maten[i].elementen.map((e) => e.duur);

test('een maat die klopt blijft gelijk en verliest alleen de lezing', () => {
  const uit = herstelMaatduur(partituur(goed(0), goed(1)));
  assert.deepEqual(duren(uit, 0), [480, 480, 480, 480]);
  assert.equal(uit.meldingen.length, 0);
  assert.ok(uit.partituur.partijen[0].maten.every((m) => m.elementen.every((e) => !('lezing' in e))));
});

test('een los vlekje zonder stok gaat weg en de maat krijgt een melding', () => {
  const fout = maat(3, [{ d: 480, x: 0 }, { d: 480, x: 100 }, { d: 480, x: 190, stok: false }, { d: 480, x: 200 }, { d: 480, x: 300 }]);
  const uit = herstelMaatduur(partituur(goed(0), goed(1), goed(2), fout));
  assert.deepEqual(duren(uit, 3), [480, 480, 480, 480]);
  assert.deepEqual(uit.partituur.partijen[0].maten[3].elementen.map((e) => e.start), [0, 480, 960, 1440]);
  assert.equal(uit.meldingen.length, 1);
  assert.equal(uit.meldingen[0].maat, 3);
});

test('een groep onder een waardestreep met een streep te weinig wordt in zijn geheel korter', () => {
  const groep = [200, 225, 250, 275].map((x, i) => ({ d: 240, x, balk: i === 0 ? 'begin' : i === 3 ? 'eind' : 'midden' }));
  const fout = maat(3, [{ d: 480, x: 0 }, { d: 480, x: 100 }, ...groep, { d: 480, x: 300 }]);
  const uit = herstelMaatduur(partituur(goed(0), goed(1), goed(2), fout));
  assert.deepEqual(duren(uit, 3), [480, 480, 120, 120, 120, 120, 480]);
  const { elementen } = uit.partituur.partijen[0].maten[3];
  assert.equal(elementen[2].zekerheid, 0.5);
  assert.equal(elementen[0].zekerheid, 0.9);
});

test('ontbreekt er te veel, dan blijft de maat zoals hij was, zonder melding', () => {
  const fout = maat(3, [{ d: 240, x: 0 }]);
  const uit = herstelMaatduur(partituur(goed(0), goed(1), goed(2), fout));
  assert.deepEqual(duren(uit, 3), [240]);
  assert.equal(uit.meldingen.length, 0);
});

test('past de maatsoort bij de meeste maten niet, dan verandert er niets', () => {
  const kort = (i) => maat(i, [0, 130, 260].map((x) => ({ d: 480, x })));
  const uit = herstelMaatduur(partituur(goed(0), kort(1), kort(2), kort(3), kort(4)));
  assert.deepEqual(duren(uit, 2), [480, 480, 480]);
  assert.equal(uit.meldingen.length, 0);
});

test('de ingevoerde partituur verandert niet', () => {
  const invoer = partituur(goed(0), maat(1, [{ d: 480, x: 0 }]));
  const voor = structuredClone(invoer);
  herstelMaatduur(invoer);
  assert.deepEqual(invoer, voor);
});
