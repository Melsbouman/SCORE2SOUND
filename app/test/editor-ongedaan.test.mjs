import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { maakApp } from '../public/js/app.js';

// editor.js laadt alleen in de browser; daarom draaien we hier de echte stukken uit de bron.
const bron = (await readFile(new URL('../public/js/views/editor.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const stuk = (van, tot) => bron.slice(bron.indexOf(van), bron.indexOf(tot, bron.indexOf(van)));

function maakStapel() {
  const app = maakApp();
  const code = `let gekozen = null, gekozenIds = [];
    const ongedaan = [], opnieuw = [];
    const wisGeschiedenis = () => { ongedaan.length = 0; opnieuw.length = 0; };
    ${stuk('let vorigePartituur', 'function wisGeschiedenis')
    .split('\n').filter((regel) => /^\s*let (vorig|bezig|projectWerd)/.test(regel)).join('\n')}
    ${stuk("app.op('partituur'", "app.op('kies-noot'")}
    return ongedaan;`;
  return { app, ongedaan: new Function('app', 'teken', code)(app, () => {}) };
}

test('na het openen van een ander bewaard stuk kan het vorige stuk niet terugkomen met ongedaan maken', () => {
  const { app, ongedaan } = maakStapel();
  app.zet({ partituur: { titel: 'A' }, project: { id: 'a', naam: 'A' } });
  app.zet({ partituur: { titel: 'A2' } });
  assert.equal(ongedaan.length, 1);
  app.zet({ partituur: { titel: 'B' }, meldingen: [], project: { id: 'b', naam: 'B' } });
  assert.equal(ongedaan.length, 0);
  app.zet({ partituur: { titel: 'B2' } });
  assert.deepEqual(ongedaan.map((p) => p.titel), ['B']);
});

test('bewaren onder een naam houdt de geschiedenis van hetzelfde stuk', () => {
  const { app, ongedaan } = maakStapel();
  app.zet({ partituur: { titel: 'A' } });
  app.zet({ partituur: { titel: 'A2' } });
  app.zet({ project: { id: 'a', naam: 'A' } });
  app.zet({ partituur: { titel: 'A3' } });
  assert.equal(ongedaan.length, 2);
});

test('Ctrl+Z en Ctrl+Y werken ook als er geen noot gekozen is, zoals na een maat invoegen', () => {
  let luisteraar;
  const gedaan = [];
  const code = `let invoermodus = false, gekozen = null, gekozenIds = [];
    ${stuk("document.addEventListener('keydown', (gebeurtenis)", "document.addEventListener('click'")}`;
  new Function('app', 'document', 'ongedaanMaken', 'opnieuwMaken', code)(
    { stand: { partituur: { partijen: [] } }, meld() {} },
    { addEventListener: (_naam, functie) => { luisteraar = functie; } },
    () => gedaan.push('ongedaan'),
    () => gedaan.push('opnieuw'),
  );
  const toets = (key, extra = {}) => luisteraar({
    key, ctrlKey: true, preventDefault() {}, stopImmediatePropagation() {}, ...extra,
  });
  toets('z');
  toets('y');
  toets('Z', { shiftKey: true });
  assert.deepEqual(gedaan, ['ongedaan', 'opnieuw', 'opnieuw']);
});
