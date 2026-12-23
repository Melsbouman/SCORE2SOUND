import test from 'node:test';
import assert from 'node:assert/strict';
import { startNootKlembord } from '../public/js/nootklembord.js';

const noot = (stap, start) => ({
  soort: 'noot', start, duur: 480, stem: 1, notenbalk: 1, toonhoogte: { stap, alter: 0, octaaf: 4 }, akkoord: false,
  overbinding: { begin: false, eind: false }, articulaties: [], zekerheid: 1,
});
const maat = (index, stappen) => ({
  index, maatsoort: { teller: 4, noemer: 4 }, elementen: [...stappen].map((stap, nummer) => noot(stap, nummer * 480)),
});

function opstelling() {
  const luisteraars = {};
  const toetsen = [];
  const meldingen = [];
  const app = {
    stand: { partituur: { partijen: [{ id: 'P1', maten: [maat(0, 'CDEF'), maat(1, 'GABC')] }] }, meldingen: [] },
    op(naam, functie) { (luisteraars[naam] ??= []).push(functie); },
    meld(naam, gegevens) {
      meldingen.push([naam, gegevens]);
      for (const functie of luisteraars[naam] ?? []) functie(gegevens);
    },
    zet(wijziging) { Object.assign(this.stand, wijziging); },
  };
  const pagina = { addEventListener: (soort, functie) => toetsen.push(functie) };
  startNootKlembord(app, { pagina, adres: { hash: '#bewerken' } });
  const ctrl = (key) => toetsen[0]({ key, ctrlKey: true, preventDefault() {}, stopImmediatePropagation() {} });
  return { app, meldingen, ctrl };
}

test('shift-klik kiest het bereik; Ctrl+C en Ctrl+V zetten het op de gekozen noot', async () => {
  const { app, meldingen, ctrl } = opstelling();
  app.meld('kies-noot', { id: 'n-P1-0-0' });
  app.meld('kies-noot', { id: 'n-P1-0-2', shiftKey: true });
  await new Promise((klaar) => queueMicrotask(klaar));
  assert.deepEqual(meldingen.at(-1)[1].ids, ['n-P1-0-0', 'n-P1-0-1', 'n-P1-0-2']);
  ctrl('c');
  app.meld('kies-noot', { id: 'n-P1-1-1' });
  ctrl('v');
  const stappen = app.stand.partituur.partijen[0].maten[1].elementen.map((element) => element.toonhoogte.stap);
  assert.deepEqual(stappen, ['G', 'C', 'D', 'E']);
  assert.deepEqual(meldingen.at(-1), ['kies-noot', { id: 'n-P1-1-1' }]);
});

test('na het kopiëren van maten vervalt de notenreeks, zodat Ctrl+V de maten plakt', () => {
  const { app, ctrl } = opstelling();
  app.meld('kies-noot', { id: 'n-P1-0-0' });
  ctrl('c');
  app.meld('maten-gekopieerd');
  app.meld('kies-noot', { id: 'n-P1-1-1' });
  const voor = app.stand.partituur;
  ctrl('v');
  assert.equal(app.stand.partituur, voor);
});
