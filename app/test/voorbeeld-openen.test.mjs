import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bron = await readFile(new URL('../public/js/views/voorbeeld.js', import.meta.url), 'utf8');

test('na "Probeer met een voorbeeld" opent de editor, zodat het stuk in beeld komt', () => {
  const geladen = bron.indexOf('app.zet({');
  const fout = bron.indexOf('} catch', geladen);
  assert.ok(geladen > 0 && fout > geladen);
  assert.match(bron.slice(geladen, fout), /window\.location\.hash = '#bewerken';/);
});
