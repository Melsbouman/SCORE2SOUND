import test from 'node:test';
import assert from 'node:assert/strict';
import { groepeer, vergelijk, tabel, kiesStukken, leesTegelijk } from '../../automatisering/herkenning-meting/testset.mjs';

const uitkomst = (maten, fouteMaten, legeMaten = 0, noten = 100) => ({ maten, fouteMaten, legeMaten, noten, overgeslagen: 0 });

test('groepeer: per naam, stukken op naam en bladen op nummer', () => {
  const stukken = groepeer(['proef-b-p10.pgm', 'proef-b-p2.pgm', 'aap-p1.pgm', 'proef-b-p1.pgm', 'aap.log', 'los.pgm', 'aap-p1.png']);
  assert.deepEqual(stukken, [
    { naam: 'aap', bladen: ['aap-p1.pgm'] },
    { naam: 'proef-b', bladen: ['proef-b-p1.pgm', 'proef-b-p2.pgm', 'proef-b-p10.pgm'] },
  ]);
});

test('vergelijk: zonder vorige meting geen verschillen', () => {
  const { rijen, totaal, totaalVerschil } = vergelijk({ aap: uitkomst(10, 2), noot: uitkomst(20, 3) });
  assert.deepEqual(rijen.map((r) => [r.naam, r.verschil, r.status]), [['aap', null, ''], ['noot', null, '']]);
  assert.equal(totaal.maten, 30);
  assert.equal(totaal.fouteMaten, 5);
  assert.equal(totaalVerschil, null);
});

test('vergelijk: verschil per stuk, en het totaalverschil alleen over stukken in beide metingen', () => {
  const vorige = { aap: uitkomst(10, 4, 1, 90), mies: uitkomst(7, 7), stuk: { mislukt: 'Error' } };
  const nu = { aap: uitkomst(10, 2, 3, 80), noot: uitkomst(20, 3), stuk: uitkomst(5, 1) };
  const { rijen, totaal, totaalVerschil } = vergelijk(nu, vorige);
  assert.deepEqual(rijen.map((r) => [r.naam, r.status]), [['aap', ''], ['mies', 'weg'], ['noot', 'nieuw'], ['stuk', 'nieuw']]);
  assert.deepEqual(rijen[0].verschil, { maten: 0, fouteMaten: -2, legeMaten: 2, noten: -10 });
  assert.equal(totaal.fouteMaten, 6);
  assert.deepEqual(totaalVerschil, { maten: 0, fouteMaten: -2, legeMaten: 2, noten: -10 });
});

test('tabel: verschillen met teken, en een mislukt stuk telt niet mee', () => {
  const uit = tabel(vergelijk({ aap: uitkomst(10, 2, 3, 80), noot: { mislukt: 'Error: kapot' } }, { aap: uitkomst(10, 4, 1, 90) }));
  const [kop, aap, noot, totaal] = uit.split('\n');
  assert.match(kop, /^stuk\s+maten\s+foute maatduur\s+lege maten\s+noten$/);
  assert.match(aap, /^aap\s+10\s+2 \(-2\)\s+3 \(\+2\)\s+80 \(-10\)$/);
  assert.match(noot, /^noot\s+mislukt: Error: kapot$/);
  assert.match(totaal, /^totaal\s+10\s+2 \(-2\)/);
});

test('kiesStukken: alles, een keuze, of een fout bij een onbekende naam', () => {
  const alle = [{ naam: 'aap' }, { naam: 'mies' }, { naam: 'noot' }];
  assert.deepEqual(kiesStukken(alle, undefined), alle);
  assert.deepEqual(kiesStukken(alle, 'noot,aap').map((stuk) => stuk.naam), ['aap', 'noot']);
  assert.throws(() => kiesStukken(alle, 'aap,nooot'), /nooot/);
});

test('leesTegelijk: hoogstens het maximum, en een fout bij iets anders dan een heel getal vanaf 1', () => {
  assert.equal(leesTegelijk(undefined, 10), 10);
  assert.equal(leesTegelijk('3', 10), 3);
  assert.equal(leesTegelijk('40', 10), 10);
  for (const fout of ['0', 'vier', '4x', '-1']) assert.throws(() => leesTegelijk(fout, 10), /--tegelijk/);
});
