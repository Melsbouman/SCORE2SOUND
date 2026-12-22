import test from 'node:test';
import assert from 'node:assert/strict';
import { zetMaatsoort } from '../src/model/maten-bewerken.mjs';
import { herstelMaatduur, aantalGeraakteNoten } from '../src/model/maatduur.mjs';
import { aantalNietPassend, herverdeelMaten } from '../src/model/herverdelen.mjs';

const noot = (start, duur, stap, extra = {}) => ({
  soort: 'noot', start, duur, stem: 1, notenbalk: 1, akkoord: false, toonhoogte: { stap, alter: 0, octaaf: 4 },
  overbinding: { begin: false, eind: false }, legato: { begin: false, eind: false }, articulaties: [], ...extra,
});
const maat = (index, elementen, extra = {}) => ({
  nummer: String(index + 1), index, maatsoort: { teller: 4, noemer: 4 }, toonsoort: { kwinten: 0 },
  sleutels: [{ teken: 'G', lijn: 2 }], tempo: null, herhaling: { begin: false, eind: false, keer: 2 }, elementen, ...extra,
});
const vier = (letters) => [...letters].map((stap, i) => noot(i * 480, 480, stap));
const stuk = (...maten) => ({ partijen: [{ id: 'P1', maten }] });
const noten = (partituur) => partituur.partijen[0].maten.flatMap((m) => m.elementen.filter((e) => e.soort === 'noot'));
const klinkt = (partituur) => noten(partituur).filter((n) => !n.overbinding.eind).map((n) => n.toonhoogte.stap).join('');

test('een kortere maatsoort verwijdert of verkort geen enkele noot', () => {
  const origineel = stuk(maat(0, vier('CDEF')), maat(1, vier('GABC')));
  const nieuw = zetMaatsoort(origineel, 0, 3, 4);
  assert.deepEqual(noten(nieuw), noten(origineel));
  assert.equal(aantalNietPassend(nieuw, 0), 2);
});

test('herverdelen houdt alle noten in volgorde en vult de laatste maat met rust', () => {
  const nieuw = herverdeelMaten(zetMaatsoort(stuk(maat(0, vier('CDEF')), maat(1, vier('GABC'))), 0, 3, 4), 0);
  assert.equal(klinkt(nieuw), 'CDEFGABC');
  assert.deepEqual(nieuw.partijen[0].maten.map((m) => m.nummer), ['1', '2', '3']);
  for (const m of nieuw.partijen[0].maten) {
    assert.equal(m.elementen.reduce((som, e) => som + e.duur, 0), 1440);
  }
  assert.equal(aantalNietPassend(nieuw, 0), 0);
});

test('een noot over de nieuwe maatstreep wordt gesplitst met een overbinding', () => {
  const origineel = stuk(maat(0, [noot(0, 1920, 'C', { articulaties: ['accent'] })]));
  const nieuw = herverdeelMaten(zetMaatsoort(origineel, 0, 2, 4), 0);
  const [eerste, tweede] = noten(nieuw);
  assert.deepEqual([eerste.duur, eerste.overbinding, eerste.articulaties], [960, { begin: true, eind: false }, ['accent']]);
  assert.deepEqual([tweede.duur, tweede.overbinding, tweede.articulaties], [960, { begin: false, eind: true }, []]);
});

test('herverdelen weigert als er een tuplet of hokje in de weg staat', () => {
  const tuplet = stuk(maat(0, [noot(0, 640, 'C'), noot(640, 640, 'D', { tuplet: { aantal: 3, normaal: 2 } }), noot(1280, 640, 'E')]));
  assert.throws(() => herverdeelMaten(zetMaatsoort(tuplet, 0, 2, 4), 0), /tuplet/);
  const hokje = stuk(maat(0, vier('CDEF'), { volta: { nummers: [1], begin: true, eind: true } }));
  assert.throws(() => herverdeelMaten(zetMaatsoort(hokje, 0, 3, 4), 0), /hokje/);
});

test('herstellen van de maatduur telt de noten die het zou weghalen of inkorten', () => {
  const te_vol = zetMaatsoort(stuk(maat(0, [noot(0, 960, 'C'), noot(960, 960, 'D'), noot(1920, 480, 'E')])), 0, 3, 4);
  assert.equal(aantalGeraakteNoten(te_vol, herstelMaatduur(te_vol, 'P1', 0)), 2);
});
