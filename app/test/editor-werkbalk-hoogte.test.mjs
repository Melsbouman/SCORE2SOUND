import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = (await readFile(new URL('../public/editor.css', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const blok = (kop) => {
  const begin = css.indexOf(kop);
  assert.ok(begin >= 0, `ontbreekt: ${kop}`);
  return css.slice(begin, css.indexOf('\n}', begin));
};

test('op een laag laptopscherm zijn de vaste delen rond de noten smaller', () => {
  const laag = blok('@media (min-width: 900px) and (max-height: 920px) {');
  for (const deel of ['.kop', '.werkvlak', '#speler', '#weergave']) {
    assert.ok(laag.includes(`body[data-scherm='editor'] ${deel} {`), deel);
  }
  assert.ok(!/display:\s*none/.test(laag), 'er wordt niets verstopt');
});

test('op een smal scherm hebben de werkbalkrijen geen zichtbare schuifbalk maar schuiven ze wel', () => {
  const smal = blok('@media (max-width: 899px) {\n  .lint .lint__tabs');
  for (const rij of ['.lint__tabs', '.editor__invoerbalk', '.editor-knoppenbalk']) {
    assert.ok(smal.includes(`.lint ${rij}`), rij);
    assert.ok(smal.includes(`.lint ${rij}::-webkit-scrollbar`), rij);
  }
  assert.ok(smal.includes('scrollbar-width: none'));
  assert.ok(!smal.includes('overflow'), 'het schuiven zelf blijft zoals het was');
});
