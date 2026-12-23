import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const lees = (pad) => readFile(new URL(`../public/${pad}`, import.meta.url), 'utf8');

test('dichtgeklapte paletten geven het blad de volle breedte', async () => {
  assert.match(await lees('editor.css'), /\.werkvlak:has\(> #paletten\[data-open="false"\]\) \{ grid-template-columns: minmax\(0, 1fr\)/);
});

test('op de telefoon blijven meldingen in de werkbalk op een regel', async () => {
  assert.match(await lees('editor.css'), /\.lint \.editor__status, \.lint \.editor__selectie \{[^}]*white-space: nowrap/);
});

test('zonder iets om te controleren staat er geen controlerij', async () => {
  assert.match(await lees('js/views/onzeker.js'), /ids\.length === 0 && laatsteMelding === null/);
});

test('een gekozen maat kleurt alleen de balk van de gekozen partij', async () => {
  const bron = await lees('js/weergave.js');
  assert.match(bron, /id\^="n-\$\{gekozenMaatPartij\}-"/);
  assert.match(bron, /label\.hidden = partijKeuze\.disabled/);
});
