import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as corrigeren from '../src/model/corrigeren.mjs';
import { vernieuwMeldingen } from '../src/controle/meldingen.mjs';
import { dubbeleTonen } from '../src/model/noten-bewerken.mjs';

// corrigeren.js laadt alleen in de browser: zonder de imports draaien we het met een namaakpagina.
const bron = (await readFile(new URL('../public/js/views/corrigeren.js', import.meta.url), 'utf8'))
  .replace(/^import[\s\S]*?;\r?\n/gm, '')
  .replace('export function start', 'function start');

function element() {
  const kinderen = [];
  const luisteraars = {};
  return {
    kinderen, luisteraars, textContent: '', value: '',
    append(...nieuw) { kinderen.push(...nieuw); },
    replaceChildren(...nieuw) { kinderen.splice(0, kinderen.length, ...nieuw); },
    addEventListener(naam, actie) { luisteraars[naam] = actie; },
    setAttribute() {},
  };
}
const alles = (knoop) => [knoop, ...(knoop.kinderen ?? []).flatMap(alles)];

const noot = (stap, akkoord) => ({
  soort: 'noot', start: 0, duur: 1920, stem: 1, notenbalk: 1, toonhoogte: { stap, alter: 0, octaaf: 5 }, akkoord,
  overbinding: { begin: false, eind: false }, articulaties: [], legato: { begin: false, eind: false }, versiering: null, zekerheid: 1,
});

function maakPaneel() {
  const vlak = element();
  let toetsActie;
  const document = {
    getElementById: () => vlak,
    createElement: element,
    addEventListener: (_naam, actie) => { toetsActie = actie; },
  };
  const ops = {};
  const app = {
    stand: { meldingen: [], partituur: { partijen: [{ id: 'P1', naam: 'Cornet', maten: [{
      nummer: '1', index: 0, maatsoort: { teller: 4, noemer: 4 }, elementen: [noot('C', false), noot('D', true)],
    }] }] } },
    op: (naam, actie) => { ops[naam] = actie; },
    meld: (naam, gegevens) => ops[naam]?.(gegevens),
    zet(nieuw) { Object.assign(app.stand, nieuw); },
  };
  const namen = Object.keys(corrigeren);
  new Function('app', 'document', 'Element', 'vernieuwMeldingen', 'dubbeleTonen', ...namen, `${bron}\nstart(app);`)(
    app, document, class {}, vernieuwMeldingen, dubbeleTonen, ...namen.map((naam) => corrigeren[naam]),
  );
  app.meld('kies-noot', { id: 'n-P1-0-0' });
  const toets = (key) => toetsActie({ key, target: null, preventDefault() {} });
  const teksten = () => alles(vlak).map((knoop) => knoop.textContent);
  const stappen = () => app.stand.partituur.partijen[0].maten[0].elementen.map((n) => n.toonhoogte.stap).join('');
  return { app, toets, teksten, stappen };
}

test('pijltje in het correctiepaneel zet geen toon twee keer in een akkoord', () => {
  const { toets, teksten, stappen } = maakPaneel();
  toets('ArrowUp');
  assert.equal(stappen(), 'CD');
  assert.ok(teksten().includes('Deze toonhoogte staat al in het akkoord.'));
  toets('ArrowDown');
  assert.equal(stappen(), 'BD');
  assert.ok(!teksten().includes('Deze toonhoogte staat al in het akkoord.'));
});
