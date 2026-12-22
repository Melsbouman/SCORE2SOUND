import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('meldingen van de speler zijn licht op de donkere spelerbalk', async () => {
  const css = await readFile(new URL('../public/editor.css', import.meta.url), 'utf8');
  // .zacht is een donkere tekstkleur voor lichte vlakken; op de speler is die onleesbaar.
  assert.match(css, /#speler > \.zacht \{[^}]*color:\s*#b4c2ab/);
});
