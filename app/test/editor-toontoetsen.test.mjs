import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const lees = async (pad) => (await readFile(new URL(pad, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const editor = await lees('../public/js/views/editor.js');
const css = await lees('../public/editor.css');

test('in de invoerstand staan er toetsen A tot G, octaaf en wissen', () => {
  assert.match(editor, /vlak\.replaceChildren\(invoerbalk, maakToontoetsen\(\), balk, hint, invoerStatus\)/);
  assert.match(editor, /for \(const stap of \['C', 'D', 'E', 'F', 'G', 'A', 'B'\]\) toets\(stap, `Noot \$\{stap\}`, \(\) => voerNootIn\(stap\)\)/);
  assert.match(editor, /toets\('Wissen', [^\n]*verwijderLaatsteInvoer\)/);
});

test('de toontoetsen zijn alleen op een telefoon of aanraakscherm zichtbaar', () => {
  assert.match(css, /\.editor__toontoetsen \{ display: none; \}\n@media \(max-width: 700px\), \(pointer: coarse\) \{\n {2}\.editor__toontoetsen \{ display: grid;/);
});
