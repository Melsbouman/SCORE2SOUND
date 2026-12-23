import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const lees = (pad) => readFile(new URL(`../public/${pad}`, import.meta.url), 'utf8');

test('knoppen in tabblad Bestand staan met ruimte ertussen', async () => {
  const css = await lees('editor.css');
  assert.match(css, /\.lint__groep, \.lint__groep > form \{ display: flex; flex-direction: column;[^}]*gap: 8px/);
});

test('de rechterkant van de speler loopt niet over het midden heen', async () => {
  const css = await lees('editor.css');
  assert.match(css, /#speler \{ display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(180px, 1\.6fr\) auto;/);
  assert.match(css, /#speler \.speler__rechts \{ display: flex; flex-wrap: wrap;/);
});

test('de speler noemt geen bestandsnamen van de klankbank', async () => {
  assert.doesNotMatch(await lees('js/speler.js'), /status\.textContent[^;]*standaard\.sf3/s);
  assert.doesNotMatch(await lees('js/speler.js'), /Zet een General MIDI-klankbank/);
});

test('het nakijkvak tekent opnieuw als de scanmeldingen terugkomen', async () => {
  assert.match(await lees('js/views/onzeker.js'), /app\.op\('meldingen', \(\) => teken\(\)\)/);
});
