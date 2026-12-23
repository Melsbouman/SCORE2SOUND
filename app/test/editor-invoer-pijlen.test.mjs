import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { verschuifHalvetoon, zoekElement } from '../src/model/corrigeren.mjs';
import { schrijfNoot } from '../src/model/invoeren.mjs';
import { maakLeegStuk } from '../src/model/nieuw.mjs';

// editor.js laadt alleen in de browser; daarom draaien we hier de echte stukken uit de bron.
const bron = (await readFile(new URL('../public/js/views/editor.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const stuk = (van, tot) => bron.slice(bron.indexOf(van), bron.indexOf(tot, bron.indexOf(van)));

test('met één partij verandert een pijl tijdens invoer de laatst ingevoerde noot een halve toon', () => {
  const partituur = schrijfNoot(maakLeegStuk({ instrumenten: ['trompet'], aantalMaten: 1 }), 'P1', 0, 0, 480, { stap: 'C', alter: 0, octaaf: 5 });
  const app = { stand: { partituur } };
  const noot = { toonhoogte: { stap: 'C', alter: 0, octaaf: 5 } };
  const laatste = { id: 'n-P1-0-0', noot };
  const code = `let vorigeInvoerToon = null;
    ${stuk('function verschuifLaatsteInvoerHalvetoon', 'function zetStaccatoBijLaatsteInvoer')}
    return verschuifLaatsteInvoerHalvetoon;`;
  const verschuif = new Function('app', 'verschuifHalvetoon', 'zoekElement', 'laatsteInvoerNoot', 'invoerStap', 'pasZonderDubbele', code)(
    app, verschuifHalvetoon, zoekElement, () => laatste, (actie) => actie(),
    (nieuw) => { app.stand.partituur = nieuw; return true; });
  verschuif(1);
  assert.deepEqual(zoekElement(app.stand.partituur, 'n-P1-0-0').toonhoogte, { stap: 'C', alter: 1, octaaf: 5 });
  assert.equal(noot.toonhoogte.alter, 1);
});

test('met meer partijen blijven de pijlen tijdens invoer van partij wisselen', () => {
  const tak = stuk("else if (toets === 'ArrowUp' || toets === 'ArrowDown') {", "else if (toets === 'Enter')");
  assert.match(tak, /partijen\.length === 1\) verschuifLaatsteInvoerHalvetoon\(richting\)/);
  assert.match(tak, /else verplaatsInvoercursorNaarPartij\(-richting\)/);
});
