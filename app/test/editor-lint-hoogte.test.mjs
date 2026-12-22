import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lees = (pad) => readFileSync(new URL(pad, import.meta.url), 'utf8');

test('op een laag bureaublad is het vaste lint compact', () => {
  const css = lees('../public/editor.css');
  const blok = css.slice(css.indexOf('@media (min-width: 900px) and (max-height: 900px)'));
  assert.match(blok, /\.editor-knoppengroep__kop \{ display: none; \}/);
  assert.match(blok, /button\.editor-knop--kolom \{[^}]*flex: none;[^}]*height: 32px;/);
  assert.match(blok, /#onzeker button\.knop \{ min-height: 30px;/);
});

test('springen naar een maat houdt rekening met het vaste lint', () => {
  const js = lees('../public/js/views/twijfelmaten.js');
  assert.match(js, /wortel\.scrollPaddingTop = /);
  assert.match(js, /kijker\.observe\(lint\)/);
});
