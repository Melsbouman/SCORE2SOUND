import test from 'node:test';
import assert from 'node:assert/strict';
import { vernieuw } from '../public/js/views/kop.js';

function vlak(id, klassen = []) {
  const set = new Set(klassen);
  return { id, set, classList: {
    contains: (k) => set.has(k),
    remove: (k) => set.delete(k),
    toggle: (k, aan) => (aan ? set.add(k) : set.delete(k)),
  } };
}

test('export en titel in een groep van het lint komen terug in de editor', () => {
  // Zo staat het er na starten op het beginscherm: eerst verborgen, daarna door het lint in een groep gezet.
  const exportVlak = vlak('export', ['scherm-weg']);
  const hoofd = {
    children: [],
    querySelectorAll: (keuze) => (keuze.split(',').some((deel) => deel.trim() === '.lint__paneel section') ? [exportVlak] : []),
  };
  globalThis.window = { location: { hash: '#bewerken' } };
  globalThis.document = { body: { dataset: {}, classList: { contains: () => false } }, getElementById: () => hoofd };
  vernieuw();
  assert.equal(exportVlak.set.has('scherm-weg'), false);
});
