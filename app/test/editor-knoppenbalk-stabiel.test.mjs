import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = (await readFile(new URL('../public/editor.css', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('de knoppenbalk blijft een rij, ook met een gekozen noot of maat', () => {
  assert.match(css, /\.lint \.editor-knoppenbalk\.editor-knoppenbalk \{ flex-wrap: nowrap; overflow: auto hidden; \}/);
});

test('de meldregels hebben een vaste strook en maken de balk niet hoger', () => {
  assert.match(css, /\.editor-knoppenbalk\.editor-knoppenbalk \{ position: relative; padding-bottom: 20px; \}/);
  assert.match(css, /\.editor__status, \.lint \.editor-knoppenbalk \.editor__selectie \{ position: absolute;/);
});

test('op een bureaublad zijn de lage tabbladen even hoog als Noten', () => {
  assert.match(css, /@media \(min-width: 900px\) \{ \.werkvlak > \.lint \.lint__paneel \{ min-height: 110px; \} \}/);
});
