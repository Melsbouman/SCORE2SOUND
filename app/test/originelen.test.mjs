import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ORIGINEEL, maakOrigineelKast, verwijderMetOrigineel, importNaam } from '../src/project/originelen.mjs';
import { geheugenWinkel } from '../src/project/browseropslag.mjs';

const pdf = (size = 10) => ({ size, naam: 'proef.pdf' });

function opslagMet(projecten) {
  const kaart = new Map(Object.entries(projecten));
  return {
    async open(id) {
      if (!kaart.has(id)) throw new Error('niet gevonden');
      return { id, partituur: { bron: { herkenning: kaart.get(id) } } };
    },
    async verwijder(id) { kaart.delete(id); },
    async lijst() { return [...kaart.keys()].map((id) => ({ id })); },
  };
}

test('het origineel van een herkenning in de browser wordt bewaard en teruggehaald', async () => {
  const kast = maakOrigineelKast(geheugenWinkel());
  const bestand = pdf();
  assert.equal(await kast.bewaar('browser-a', bestand), true);
  assert.equal(await kast.haal('browser-a'), bestand);
});

test('oude projecten, serverherkenningen en te grote bestanden hebben geen bewaard origineel', async () => {
  const kast = maakOrigineelKast(geheugenWinkel());
  assert.equal(await kast.haal('browser-nooit-bewaard'), null);
  assert.equal(await kast.haal(undefined), null);
  assert.equal(await kast.bewaar('abcdef123456', pdf()), false);
  assert.equal(await kast.bewaar('browser-groot', pdf(MAX_ORIGINEEL + 1)), false);
  assert.equal(await kast.haal('browser-groot'), null);
});

test('verwijderen neemt het origineel mee, maar niet zolang een ander project het gebruikt', async () => {
  const kast = maakOrigineelKast(geheugenWinkel());
  await kast.bewaar('browser-a', pdf());
  const opslag = opslagMet({ een: 'browser-a', twee: 'browser-a' });
  await verwijderMetOrigineel(opslag, kast, 'een');
  assert.notEqual(await kast.haal('browser-a'), null);
  await verwijderMetOrigineel(opslag, kast, 'twee');
  assert.equal(await kast.haal('browser-a'), null);
  assert.deepEqual(await opslag.lijst(), []);
});

test('een geïmporteerd stuk heet naar de titel en anders naar het bestand', () => {
  assert.equal(importNaam({ titel: ' Galop ' }, 'scan.pdf'), 'Galop');
  assert.equal(importNaam({ titel: '' }, '04 - Galop 2nd Cornet.pdf'), '04 - Galop 2nd Cornet');
  assert.equal(importNaam({}, ''), 'Naamloos stuk');
});
