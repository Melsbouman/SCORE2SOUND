import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const bron = readFileSync(new URL('../public/js/views/nieuwe-partij.js', import.meta.url), 'utf8');

test('een partij toevoegen houdt de naam die het bewaarde project al heeft', () => {
  assert.match(bron, /naam: app\.stand\.project\?\.naam \|\| partituur\.titel \|\| 'Nieuw stuk'/);
});
