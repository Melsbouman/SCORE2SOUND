import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const bron = readFileSync(new URL('../public/js/views/projecten.js', import.meta.url), 'utf8');

test('een stuk openen in de bibliotheek brengt je naar de partituur', () => {
  const kaarten = bron.slice(bron.indexOf("bijgewerkt op ${"), bron.indexOf('lijst.append(knop, maakMenu(project))'));
  assert.match(kaarten, /opslag\.open\(project\.id\)[\s\S]*window\.location\.hash = 'weergave';[\s\S]*catch/);
});
