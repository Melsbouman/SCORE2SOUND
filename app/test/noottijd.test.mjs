import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { nootSeconden } from '../src/midi/noottijd.mjs';

const noot = (start, extra = {}) => ({ soort: 'noot', start, duur: 480, ...extra });
const stuk = (elementen) => ({
  partijen: [{ id: 'p1', maten: [{ nummer: '1', tempo: 60, maatsoort: { teller: 4, noemer: 4 }, elementen }] }],
});

test('een noot klinkt zoveel tellen na het begin van de maat', () => {
  const partituur = stuk([noot(0), noot(480), noot(960)]);
  assert.equal(nootSeconden(partituur, 'n-p1-0-0'), 0);
  assert.equal(nootSeconden(partituur, 'n-p1-0-2'), 2);
  assert.equal(nootSeconden(partituur, 'n-p1-9-0'), 0);
});

test('een fermate eerder in de maat schuift de noot op', () => {
  const partituur = stuk([noot(0, { fermate: true }), noot(480)]);
  assert.equal(nootSeconden(partituur, 'n-p1-0-1'), 1.8);
});

test('de speler zet de afspeelplek op de gekozen noot', async () => {
  const bron = await readFile(new URL('../public/js/speler.js', import.meta.url), 'utf8');
  assert.match(bron, /zetSpeelpositie\(plaats\.maatIndex, nootSeconden\(app\.stand\.partituur, eerste\)\)/);
  assert.match(bron, /tijden\[eersteKeer\(doelMaat\)\] \+ doelVanaf \+ voorintellerSeconden\(\)/);
});
