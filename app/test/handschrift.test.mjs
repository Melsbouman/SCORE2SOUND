import test from 'node:test';
import assert from 'node:assert/strict';
import { isHandschrift, lijktHandschrift } from '../src/herkenning/handschrift.mjs';
import { herkenPagina, bouwUitPaginas } from '../src/herkenning/keten.mjs';
import { maakBlad } from './hulp/blad.mjs';

const vlekken = (zwak, duidelijk) => [...Array(zwak).fill(0.55), ...Array(duidelijk).fill(0.9)];

test('handschrift: veel halve vlekken en bijna geen duidelijke koppen', () => {
  assert.equal(isHandschrift({ balken: 9, scores: vlekken(589, 3) }), true);
  // Gedrukt: een duidelijk deel van de vlekken is echt een kop.
  assert.equal(isHandschrift({ balken: 9, scores: vlekken(500, 90) }), false);
  // Een bijna leeg blad (rusten) heeft weinig vlekken.
  assert.equal(isHandschrift({ balken: 9, scores: vlekken(40, 0) }), false);
  assert.equal(isHandschrift({ balken: 0, scores: [] }), false);
});

test('handschrift: een gedrukt blad en een leeg notenpapier krijgen de melding niet', () => {
  const { beeld } = maakBlad({ balken: 2 });
  assert.equal(lijktHandschrift(beeld, herkenPagina(beeld)), false);
});

test('handschrift: de melding noemt de bladzijde en komt alleen bij een herkend handgeschreven blad', () => {
  const { beeld } = maakBlad({ balken: 2 });
  const pagina = { ...herkenPagina(beeld), blad: 2 };
  const tekst = (extra) => bouwUitPaginas([{ ...pagina, ...extra }]).meldingen.filter((m) => /met de hand geschreven/.test(m.tekst));
  assert.deepEqual(tekst({}), []);
  assert.deepEqual(tekst({ handschrift: true }).map((m) => [m.soort, m.tekst]),
    [['herkenning', 'Pagina 2 lijkt met de hand geschreven. Dat leest de app nog niet goed.']]);
});
