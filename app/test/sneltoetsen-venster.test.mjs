import assert from 'node:assert/strict';
import test from 'node:test';
import { start } from '../public/js/views/sneltoetsen.js';

function element() {
  const luisteraars = {};
  return {
    kinderen: [],
    isConnected: false,
    append(...nieuw) { this.kinderen.push(...nieuw); },
    setAttribute() {},
    addEventListener(soort, functie) { luisteraars[soort] = functie; },
    focus() {},
    remove() { this.isConnected = false; },
    vuur(soort, gebeurtenis) { luisteraars[soort]?.(gebeurtenis); },
  };
}

test('toetsen in het venster met sneltoetsen bereiken de editor niet', (t) => {
  const kop = element();
  const body = element();
  body.append = (kind) => { kind.isConnected = true; body.kinderen.push(kind); };
  const vorige = globalThis.document;
  t.after(() => { globalThis.document = vorige; });
  globalThis.document = {
    body,
    createElement: element,
    querySelector: () => kop,
    addEventListener() {},
  };
  start({});
  kop.kinderen[0].vuur('click');
  const achtergrond = body.kinderen[0];

  let gestopt = 0;
  const toets = (key) => achtergrond.vuur('keydown', {
    key, stopPropagation() { gestopt += 1; }, preventDefault() {},
  });
  toets('c');
  assert.equal(gestopt, 1);
  assert.equal(achtergrond.isConnected, true);
  toets('Escape');
  assert.equal(gestopt, 2);
  assert.equal(achtergrond.isConnected, false);
});
