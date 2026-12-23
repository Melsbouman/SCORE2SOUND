import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { leegMaten } from '../src/model/corrigeren.mjs';
import { plakMaten } from '../src/model/maten-bewerken.mjs';

// editor.js laadt alleen in de browser; daarom draaien we hier de echte stukken uit de bron.
const bron = (await readFile(new URL('../public/js/views/editor.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const stuk = (van, tot) => bron.slice(bron.indexOf(van), bron.indexOf(tot, bron.indexOf(van)));

const noot = (stap) => ({
  soort: 'noot', start: 0, duur: 1920, stem: 1, notenbalk: 1, toonhoogte: { stap, alter: 0, octaaf: 5 }, akkoord: false,
  overbinding: { begin: false, eind: false }, articulaties: [], legato: { begin: false, eind: false }, versiering: null, zekerheid: 1,
});
const partij = (id, stappen) => ({ id, naam: id, maten: stappen.map((stap, index) => ({
  nummer: String(index + 1), index, maatsoort: { teller: 4, noemer: 4 }, elementen: [noot(stap)],
})) });
const voorbeeld = () => ({ partijen: [partij('P1', ['C', 'D', 'E', 'F']), partij('P2', ['G', 'A', 'B', 'C'])] });
const lees = (partituur, p) => partituur.partijen[p].maten
  .map((maat) => maat.elementen.map((element) => element.toonhoogte?.stap ?? '-').join('')).join(' ');

function maakEditor() {
  const app = { stand: { partituur: voorbeeld() }, meld() {} };
  const statusBalk = { textContent: '' };
  const geschiedenis = [];
  const pas = (nieuw) => { geschiedenis.push(app.stand.partituur); app.stand.partituur = nieuw; };
  const code = `let gekopieerdeReeks = null, gekozenMaat = null, gekozenTot = null;
    ${stuk('function onthoudGekozenMaten', 'function maakRustAlle')}
    return {
      kies: (maat, tot = null) => { gekozenMaat = maat; gekozenTot = tot; },
      knip: knipGekozenMaten, kopieer: onthoudGekozenMaten, plak: plakGekopieerdeReeks,
    };`;
  const editor = new Function('app', 'teken', 'pas', 'partijVanKeuze', 'plakMaten', 'leegMaten', 'statusBalk', code)(
    app, () => {}, pas, () => app.stand.partituur.partijen[0], plakMaten, leegMaten, statusBalk,
  );
  return { app, editor, statusBalk, geschiedenis };
}

test('maten knippen maakt alleen de gekozen partij leeg, in één stap ongedaan te maken', () => {
  const { app, editor, statusBalk, geschiedenis } = maakEditor();
  editor.kies(0, 1);
  editor.knip();
  assert.equal(lees(app.stand.partituur, 0), '- - E F');
  assert.equal(lees(app.stand.partituur, 1), 'G A B C');
  assert.equal(statusBalk.textContent, 'Maat 1 tot 2 geknipt.');
  assert.equal(geschiedenis.length, 1);
  assert.equal(lees(geschiedenis[0], 0), 'C D E F');
});

test('na knippen plak je de oude inhoud, ook meer dan eens', () => {
  const { app, editor } = maakEditor();
  editor.kies(0, 1);
  editor.knip();
  editor.kies(2);
  editor.plak();
  assert.equal(lees(app.stand.partituur, 0), '- - C D');
  editor.kies(0);
  editor.plak();
  assert.equal(lees(app.stand.partituur, 0), 'C D C D');
});

test('kopiëren onthoudt wat er op dat moment in de maat stond', () => {
  const { app, editor } = maakEditor();
  editor.kies(0);
  editor.kopieer();
  app.stand.partituur = leegMaten(app.stand.partituur, 0, 0);
  editor.kies(3);
  editor.plak();
  assert.equal(lees(app.stand.partituur, 0), '- D E C');
});

test('plakken op een meermaatsrust geeft een melding en verandert niets', () => {
  const { app, editor, statusBalk, geschiedenis } = maakEditor();
  editor.kies(0);
  editor.kopieer();
  app.stand.partituur.partijen[0].maten[2].maatrust = 4;
  editor.kies(2);
  editor.plak();
  assert.match(statusBalk.textContent, /meermaatsrust/);
  assert.equal(geschiedenis.length, 0);
});
