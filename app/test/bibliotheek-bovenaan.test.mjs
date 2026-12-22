import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/editor.css', import.meta.url), 'utf8');

test('het bibliotheekscherm heeft geen lege editorrijen boven de projecten', () => {
  assert.match(css, /body\[data-scherm='bibliotheek'\] \.werkvlak \{ grid-template-areas: "projecten"; \}/);
});

test('naar de bibliotheek gaan laat de kop in beeld', () => {
  assert.match(css, /#projecten \{ scroll-margin-top: 100vh; \}/);
});
