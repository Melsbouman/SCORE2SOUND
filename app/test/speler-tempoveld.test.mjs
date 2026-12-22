import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('het tempoveld in de speler is breed genoeg voor drie cijfers', async () => {
  const css = await readFile(new URL('../public/editor.css', import.meta.url), 'utf8');
  const regels = [...css.matchAll(/#speler \.speler__veld input\[type="number"\][^{}]*\{[^}]*width:\s*([\d.]+)em/g)];
  assert.ok(regels.length, 'de speler zet geen eigen breedte voor het tempoveld');
  // Binnenruimte, pijltjes en drie cijfers vragen samen ongeveer 4,5em.
  for (const [, breedte] of regels) assert.ok(Number(breedte) >= 4.5, `te smal: ${breedte}em`);
});
