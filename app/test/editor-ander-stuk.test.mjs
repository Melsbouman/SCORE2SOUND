import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { maakApp } from '../public/js/app.js';

// editor.js laadt alleen in de browser; daarom draaien we hier de echte melding uit de bron.
const bron = (await readFile(new URL('../public/js/views/editor.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const begin = bron.indexOf("app.op('partituur'");
const melding = bron.slice(begin, bron.indexOf("app.op('kies-noot'", begin));

test('een gekozen maat blijft niet gekozen als je een ander stuk opent', () => {
  const app = maakApp();
  const gemeld = [];
  app.op('kies-maat', (keuze) => gemeld.push(keuze.maat));
  const keuze = new Function('app', 'teken', 'wisGeschiedenis', `
    let gekozen = null, gekozenIds = [], gekozenMaat = null, gekozenTot = null, gekozenPartijId = null;
    let vorigePartituur = null, vorigProjectId = null, bezigMetGeschiedenis = false, projectWerdNetNull = false;
    let transponeerOpen = false;
    const ongedaan = [], opnieuw = [];
    ${melding}
    return {
      kies() { gekozenMaat = 2; gekozenTot = 3; gekozenPartijId = 'P1'; },
      lees: () => [gekozenMaat, gekozenTot, gekozenPartijId],
    };
  `)(app, () => {}, () => {});

  app.zet({ partituur: { titel: 'A' }, project: { id: 'a' } });
  keuze.kies();
  app.zet({ partituur: { titel: 'A2' } });
  assert.deepEqual(keuze.lees(), [2, 3, 'P1'], 'hetzelfde stuk houdt de keuze');
  app.zet({ partituur: { titel: 'B' }, project: { id: 'b' } });
  assert.deepEqual(keuze.lees(), [null, null, null]);
  assert.equal(gemeld.at(-1), null);
});
