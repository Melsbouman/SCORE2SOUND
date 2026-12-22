import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bron = await readFile(new URL('../public/js/views/editor.js', import.meta.url), 'utf8');

// Draait het groeperen van de knoppenbalk op een nagemaakte pagina: genoeg om te zien wat er overblijft.
function groepeer(kinderen) {
  const element = (tag = 'div', eigen = {}) => ({
    tag, children: [], dataset: {}, title: '', textContent: '', classList: { add() {} },
    append(...nieuw) { this.children.push(...nieuw); },
    replaceChildren(...nieuw) { this.children = nieuw.flatMap((kind) => (kind.tag === 'fragment' ? kind.children : [kind])); },
    setAttribute(naam, waarde) { this[naam] = waarde; },
    getAttribute(naam) { return this[naam] ?? null; },
    querySelectorAll(kiezer) {
      const delen = kiezer.split(',').map((deel) => deel.trim());
      const past = (kind) => delen.some((deel) => deel === kind.tag || deel === `[role="${kind.role}"]`);
      return this.children.flatMap((kind) => [...(past(kind) ? [kind] : []), ...kind.querySelectorAll(kiezer)]);
    },
    ...eigen,
  });
  const balk = element();
  balk.children = kinderen.map(([tag, eigen]) => element(tag, eigen));
  const document = {
    querySelector: () => ({ querySelector: () => balk }),
    createDocumentFragment: () => element('fragment'),
    createElement: (tag) => element(tag),
    addEventListener() {},
  };
  const stuk = bron.slice(bron.indexOf('const KNOPPENBALK_GROEPEN'), bron.indexOf('if (typeof document !== "undefined")'));
  new Function('document', 'SYMBOOL', 'iconSvg', `${stuk}\ngroepeerEditorKnoppenbalk();`)(document, {}, () => '');
  return balk;
}

test('keuzelijsten en meldregels blijven staan na het groeperen van de knoppenbalk', () => {
  const balk = groepeer([
    ['button', { textContent: 'Maat klopt' }],
    ['select', { 'aria-label': 'Maatsoort vanaf de gekozen maat' }],
    ['span', { role: 'status', textContent: 'Geen noot gekozen' }],
  ]);
  assert.equal(balk.querySelectorAll('select').length, 1);
  assert.equal(balk.querySelectorAll('[role="status"]').length, 1);
});

test('maat invoegen en de hokjes staan in een groep', () => {
  const balk = groepeer([
    ['button', { textContent: 'Maat invoegen' }],
    ['button', { textContent: 'Hokje 1' }],
    ['button', { textContent: 'Hokje 2' }],
  ]);
  assert.deepEqual(balk.children.filter((kind) => kind.tag === 'button'), []);
});
