import assert from 'node:assert/strict';
import test from 'node:test';
import { startAutobewaren } from '../public/js/autobewaren.js';

function opzet(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const luisteraars = {};
  const app = {
    stand: { partituur: null, project: null },
    op(sleutel, functie) { (luisteraars[sleutel] ??= []).push(functie); },
    zet(deel) {
      Object.assign(this.stand, deel);
      for (const sleutel of Object.keys(deel)) (luisteraars[sleutel] ?? []).forEach((f) => f());
    },
  };
  const bewaard = [];
  let verlaat;
  const pagina = {
    visibilityState: 'visible',
    addEventListener(soort, functie) { verlaat = functie; },
    verberg() { this.visibilityState = 'hidden'; verlaat(); },
  };
  startAutobewaren(app, { pagina, bewaar: async () => bewaard.push(app.stand.partituur.n) });
  return { app, bewaard, pagina, verder: () => t.mock.timers.tick(2000) };
}

test('een geopend project wordt pas na een wijziging bewaard', (t) => {
  const { app, bewaard, verder } = opzet(t);
  app.zet({ partituur: { n: 1 }, project: { id: 'a', naam: 'A' } });
  verder();
  assert.deepEqual(bewaard, []);
  app.zet({ partituur: { n: 2 } });
  app.zet({ partituur: { n: 3 } });
  verder();
  assert.deepEqual(bewaard, [3]);
});

test('wie de pagina verlaat, hoeft niet op de wekker te wachten', (t) => {
  const { app, bewaard, pagina, verder } = opzet(t);
  app.zet({ partituur: { n: 1 }, project: { id: 'a', naam: 'A' } });
  app.zet({ partituur: { n: 2 } });
  pagina.verberg();
  verder();
  assert.deepEqual(bewaard, [2]);
});

test('wisselen van stuk voor de wekker afloopt bewaart de laatste wijziging toch', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const luisteraars = {};
  const app = {
    stand: { partituur: null, project: null },
    op(sleutel, functie) { (luisteraars[sleutel] ??= []).push(functie); },
    zet(deel) {
      Object.assign(this.stand, deel);
      for (const sleutel of Object.keys(deel)) (luisteraars[sleutel] ?? []).forEach((f) => f());
    },
  };
  const bewaard = [];
  startAutobewaren(app, {
    bewaar: async (naam, stuk) => bewaard.push([naam, stuk?.id, stuk?.partituur.n]),
  });
  app.zet({ partituur: { n: 1 }, project: { id: 'a', naam: 'A' } });
  app.zet({ partituur: { n: 2 } });
  app.zet({ partituur: { n: 9 }, project: { id: 'b', naam: 'B' } });
  assert.deepEqual(bewaard, [['A', 'a', 2]]);
  t.mock.timers.tick(2000);
  app.zet({ partituur: { n: 10 }, project: null });
  assert.equal(bewaard.length, 1, 'een ongewijzigd stuk wordt niet opnieuw bewaard');
});
