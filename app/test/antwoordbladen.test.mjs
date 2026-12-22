import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { STUKKEN, VELDEN, maakMusicXML, gebeurtenissen, lijnUit, vergelijkPartituren } from '../../automatisering/herkenning-meting/antwoordmuziek.mjs';
import { buitenRepo, tabel, telOp, vaakste } from '../../automatisering/herkenning-meting/antwoordbladen.mjs';
import { leesMusicXML } from '../src/musicxml/lezen.mjs';
import { controleerMaatduur } from '../src/controle/maatduur.mjs';

const lees = (stuk) => leesMusicXML(maakMusicXML(stuk));

test('de gemaakte muziek is bij hetzelfde zaad gelijk en elke maat is vol', () => {
  for (const stuk of STUKKEN) {
    assert.equal(maakMusicXML(stuk), maakMusicXML(stuk), stuk.naam);
    const partituur = lees(stuk);
    assert.equal(partituur.partijen.length, 1, stuk.naam);
    assert.equal(partituur.partijen[0].maten.length, 28, stuk.naam);
    assert.deepEqual(controleerMaatduur(partituur), [], stuk.naam);
  }
  assert.notEqual(maakMusicXML(STUKKEN[0]), maakMusicXML({ ...STUKKEN[0], zaad: 12 }));
});

test('een herkenning die gelijk is aan het antwoord is helemaal goed', () => {
  for (const stuk of STUKKEN) {
    const { telling, fouten } = vergelijkPartituren(lees(stuk), lees(stuk));
    assert.deepEqual(fouten, {}, stuk.naam);
    assert.equal(telling.goed, telling.noten);
    assert.equal(telling.rustGoed, telling.rusten);
    assert.equal(telling.tekensGoed, telling.tekens);
    assert.equal(telling.matenGelezen, telling.maten);
    assert.ok(telling.noten > 0 && telling.rusten > 0 && telling.tekens > 0, stuk.naam);
  }
});

test('een andere toonhoogte, duur, maatsoort en voortekening worden geteld', () => {
  const herkend = lees(STUKKEN[1]);
  const maat = herkend.partijen[0].maten[0];
  const [eerste, tweede] = maat.elementen.filter((e) => e.soort === 'noot');
  eerste.toonhoogte = { ...eerste.toonhoogte, octaaf: eerste.toonhoogte.octaaf + 1 };
  tweede.duur *= 2;
  maat.maatsoort = { teller: 4, noemer: 4 };
  maat.toonsoort = { kwinten: 0 };
  const { telling } = vergelijkPartituren(lees(STUKKEN[1]), herkend);
  assert.equal(telling.hoogte, 1);
  assert.equal(telling.duur, 1);
  assert.equal(telling.maatsoortFout, 1);
  assert.equal(telling.toonsoortFout, 1);
});

test('gemiste en extra noten aan het begin verschuiven de rest niet', () => {
  const antwoord = gebeurtenissen(lees(STUKKEN[0]));
  for (const [a, b, gemist, extra] of [[antwoord, antwoord.slice(3), 3, 0], [antwoord.slice(3), antwoord, 0, 3], [antwoord, [], antwoord.length, 0]]) {
    const paren = lijnUit(a, b);
    assert.equal(paren.filter(([, herkend]) => !herkend).length, gemist);
    assert.equal(paren.filter(([echt]) => !echt).length, extra);
  }
});

test('de tabel telt de bladen op en toont het verschil met een vorige meting', () => {
  const telling = (goed) => ({ ...Object.fromEntries(VELDEN.map((veld) => [veld, 0])), noten: 10, goed });
  const uitkomsten = [
    { sleutel: 'Leipzig 200 schoon', uitkomst: { telling: telling(7), fouten: { a: 1, b: 3 } } },
    { sleutel: 'Leipzig 200 schoon', uitkomst: { telling: telling(8), fouten: { a: 1 } } },
    { sleutel: 'Leland 200 schoon', uitkomst: { mislukt: 'Error: mis' } },
  ];
  const rijen = telOp(uitkomsten);
  assert.equal(rijen['Leipzig 200 schoon'].goed, 15);
  assert.equal(rijen['Leland 200 schoon'].mislukt, 1);
  assert.deepEqual(vaakste(uitkomsten, 1), [['b', 3]]);
  const tekst = tabel(rijen, { 'Leipzig 200 schoon': { ...rijen['Leipzig 200 schoon'], goed: 12 } });
  assert.match(tekst, /15\/20 \(\+3\)/);
  assert.match(tekst, /nieuw, 1 mislukt/);
  assert.doesNotMatch(tekst.match(/^totaal.*$/m)[0], /nieuw/);
  assert.match(tekst, /^verschil\s+\+3\b/m);
});

test('de bladen mogen niet in het repo komen', () => {
  assert.equal(buitenRepo(tmpdir()), true);
  assert.equal(buitenRepo(fileURLToPath(new URL('..', import.meta.url))), false);
});
