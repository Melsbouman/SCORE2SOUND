import test from 'node:test';
import assert from 'node:assert/strict';
import { zetRechtop } from '../src/herkenning/rechtop.mjs';
import { draai } from '../src/herkenning/bladen.mjs';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { maakBlad } from './hulp/blad.mjs';

const aantalBalken = (grijs) => {
  const zw = zwartWit(grijs);
  return vindBalken(zw, meetSchaal(zw)).balken.length;
};

// Twee bladen naast elkaar met 40 witte kolommen ertussen.
function naastElkaar(beeld) {
  const breedte = beeld.breedte * 2 + 40;
  const samen = { breedte, hoogte: beeld.hoogte, pixels: new Uint8Array(breedte * beeld.hoogte).fill(255) };
  for (let y = 0; y < beeld.hoogte; y += 1) {
    const rij = beeld.pixels.subarray(y * beeld.breedte, (y + 1) * beeld.breedte);
    samen.pixels.set(rij, y * breedte);
    samen.pixels.set(rij, y * breedte + beeld.breedte + 40);
  }
  return samen;
}

test('rechtop: een blad dat rechtop staat blijft zoals het is', () => {
  const { beeld } = maakBlad({ balken: 2 });
  const uit = zetRechtop(beeld);
  assert.equal(uit.length, 1);
  assert.equal(uit[0].herkomst.draai, 0);
  assert.equal(uit[0].herkomst.helft, null);
  assert.equal(uit[0].pixels, beeld.pixels);
});

test('rechtop: een kwartslag gedraaid blad komt rechtop met evenveel balken', () => {
  const { beeld } = maakBlad({ balken: 2 });
  const uit = zetRechtop(draai(beeld, 90));
  assert.equal(uit.length, 1);
  assert.ok([90, 270].includes(uit[0].herkomst.draai));
  assert.equal(aantalBalken(uit[0]), aantalBalken(beeld));
});

test('rechtop: een liggend tweeluik wordt in twee bladen geknipt', () => {
  const { beeld } = maakBlad({ balken: 2 });
  const uit = zetRechtop(draai(naastElkaar(beeld), 270));
  assert.equal(uit.length, 2);
  assert.deepEqual(uit.map((b) => b.herkomst.helft), ['links', 'rechts']);
  for (const blad of uit) assert.equal(aantalBalken(blad), aantalBalken(beeld));
});

test('rechtop: een leeg wit blad komt ongewijzigd terug', () => {
  const leeg = { breedte: 400, hoogte: 300, pixels: new Uint8Array(400 * 300).fill(255) };
  const uit = zetRechtop(leeg);
  assert.equal(uit.length, 1);
  assert.equal(uit[0].pixels, leeg.pixels);
  assert.equal(uit[0].herkomst.draai, 0);
});

test('rechtop: een rechtop blad met één balk wordt niet gedraaid, ook als het breder is dan hoog', () => {
  const { beeld } = maakBlad({ balken: 1, breedte: 1600, hoogte: 600, boven: 200 });
  const uit = zetRechtop(beeld);
  assert.equal(uit.length, 1);
  assert.equal(uit[0].herkomst.draai, 0);
  assert.equal(uit[0].pixels, beeld.pixels);
});

test('rechtop: een blad op zijn kop (ook na een kwartslag) komt precies rechtop terug', () => {
  const { beeld } = maakBlad({ balken: 3, strepen: [1 / 3, 2 / 3, 1] });
  for (const [stand, terug] of [[180, 180], [90, 270], [270, 90]]) {
    const uit = zetRechtop(draai(beeld, stand));
    assert.equal(uit.length, 1);
    assert.equal(uit[0].herkomst.draai, terug);
    assert.ok(Buffer.from(uit[0].pixels).equals(Buffer.from(beeld.pixels)));
  }
});

test('rechtop: een gedraaide liggende bladzijde met doorlopende balken wordt niet doorgeknipt', () => {
  const { beeld } = maakBlad({ breedte: 1500, hoogte: 1100, balken: 3, rechts: 1400, strepen: [1 / 3, 2 / 3, 1] });
  for (const stand of [90, 270]) {
    const uit = zetRechtop(draai(beeld, stand));
    assert.equal(uit.length, 1);
    assert.equal(uit[0].herkomst.helft, null);
    assert.ok(Buffer.from(uit[0].pixels).equals(Buffer.from(beeld.pixels)));
  }
});

test('rechtop: twee bladzijden naast elkaar die al rechtop staan worden geknipt, links eerst', () => {
  const { beeld } = maakBlad({ balken: 3 });
  const uit = zetRechtop(naastElkaar(beeld));
  assert.deepEqual(uit.map((b) => b.herkomst), [{ draai: 0, helft: 'links' }, { draai: 0, helft: 'rechts' }]);
  for (const blad of uit) assert.equal(aantalBalken(blad), 3);
});

// Een oude druk: maatstrepen aan beide uiteinden. Alleen de sleutel (hier een streep die boven en onder de balk uitsteekt)
// zegt dan welke kant links is.
test('rechtop: na een kwartslag beslist de sleutel als er aan beide kanten strepen staan', () => {
  const { beeld, verwacht } = maakBlad({ balken: 3 });
  for (const balk of verwacht.balken) {
    const [boven, onder] = [balk.lijnen[0].a, balk.lijnen[4].a];
    for (let y = Math.round(boven - 30); y <= onder + 30; y += 1) beeld.pixels.fill(0, y * beeld.breedte + 130, y * beeld.breedte + 138);
  }
  for (const stand of [90, 270]) {
    const uit = zetRechtop(draai(beeld, stand));
    assert.ok(Buffer.from(uit[0].pixels).equals(Buffer.from(beeld.pixels)));
  }
});

test('rechtop: haakjes en vlekken in de vouw houden het knippen niet tegen', () => {
  const tweeluik = naastElkaar(maakBlad({ balken: 3 }).beeld);
  const midden = Math.floor(tweeluik.breedte / 2);
  // Over de hele middenstrook kleine vlekjes: wel inkt in elke kolom, maar geen lijn.
  for (const y of [30, Math.floor(tweeluik.hoogte / 2), tweeluik.hoogte - 30]) {
    for (let x = Math.round(tweeluik.breedte * 0.38); x < tweeluik.breedte * 0.62; x += 1) {
      if (x % 8 === 7) continue;
      for (let dy = 0; dy < 2; dy += 1) tweeluik.pixels[(y + dy) * tweeluik.breedte + x] = 0;
    }
  }
  assert.deepEqual(zetRechtop(tweeluik).map((b) => b.herkomst.helft), ['links', 'rechts']);
});

test('rechtop: één los lijntje in de vouw houdt het knippen niet tegen, een balk erdoorheen wel', () => {
  const tweeluik = naastElkaar(maakBlad({ balken: 3 }).beeld);
  const y = Math.floor(tweeluik.hoogte / 2);
  for (let dy = 0; dy < 2; dy += 1) {
    tweeluik.pixels.fill(0, (y + dy) * tweeluik.breedte + Math.round(tweeluik.breedte * 0.38), (y + dy) * tweeluik.breedte + Math.round(tweeluik.breedte * 0.62));
  }
  assert.deepEqual(zetRechtop(tweeluik).map((b) => b.herkomst.helft), ['links', 'rechts']);
  const breed = maakBlad({ breedte: 1500, hoogte: 1100, balken: 1, rechts: 1400 }).beeld;
  assert.equal(zetRechtop(breed).length, 1);
});

// Een vel met vier bladzijden: twee naast elkaar, met daaronder nog eens twee. Elk blok heeft een eigen aantal balken, zodat
// de volgorde te controleren is.
function vierOpEenVel(aantallen) {
  // De rechter bladzijden staan iets lager, zoals op een scan: precies even hoog zou elke regel links en rechts één balk zijn.
  const bladen = aantallen.map((balken, i) => maakBlad({ balken, breedte: 1200, hoogte: 800, boven: 60 + (i % 2) * 40, afstandBalken: 130, lijnafstand: 14 }).beeld);
  const breedte = 1200 * 2 + 40;
  const pixels = new Uint8Array(breedte * 1600).fill(255);
  bladen.forEach((beeld, i) => {
    const [kolom, blok] = [i % 2, Math.floor(i / 2)];
    for (let y = 0; y < 800; y += 1) pixels.set(beeld.pixels.subarray(y * 1200, (y + 1) * 1200), (blok * 800 + y) * breedte + kolom * 1240);
  });
  return { breedte, hoogte: 1600, pixels };
}

test('rechtop: vier bladzijden op een liggend vel komen in leesvolgorde terug', () => {
  const uit = zetRechtop(vierOpEenVel([3, 4, 5, 3]));
  assert.deepEqual(uit.map((b) => b.herkomst.helft), ['linksboven', 'rechtsboven', 'linksonder', 'rechtsonder']);
  assert.deepEqual(uit.map(aantalBalken), [3, 4, 5, 3]);
});

test('rechtop: een liggende bladzijde met brede balken en een ruimte halverwege blijft heel', () => {
  const { beeld } = maakBlad({ breedte: 2400, hoogte: 1600, balken: 3, boven: 60, afstandBalken: 130, lijnafstand: 14, rechts: 2300 });
  const onderblok = maakBlad({ breedte: 2400, hoogte: 800, balken: 3, boven: 60, afstandBalken: 130, lijnafstand: 14, rechts: 2300 }).beeld;
  beeld.pixels.set(onderblok.pixels, 800 * 2400);
  const uit = zetRechtop(beeld);
  assert.equal(uit.length, 1);
  assert.equal(uit[0].pixels, beeld.pixels);
});

// Twee stukken onder elkaar op een staand vel.
function onderElkaar(boven, onder) {
  const bladen = [boven, onder].map((keuze) => maakBlad({ breedte: 1200, hoogte: 900, boven: 60, ...keuze }).beeld);
  const pixels = new Uint8Array(1200 * 1800).fill(255);
  bladen.forEach((beeld, i) => pixels.set(beeld.pixels, i * 900 * 1200));
  return { breedte: 1200, hoogte: 1800, pixels };
}

test('rechtop: een vel met onderaan een stuk op een andere maat wordt in stroken geknipt', () => {
  const uit = zetRechtop(onderElkaar({ balken: 3, lijnafstand: 20, afstandBalken: 180 }, { balken: 4, lijnafstand: 12, afstandBalken: 130 }));
  assert.deepEqual(uit.map((b) => b.herkomst.helft), ['strook1', 'strook2']);
  assert.deepEqual(uit.map(aantalBalken), [3, 4]);
});

test('rechtop: een vel met een grote ruimte en overal dezelfde maat blijft heel', () => {
  const uit = zetRechtop(onderElkaar({ balken: 3, lijnafstand: 16, afstandBalken: 150 }, { balken: 3, lijnafstand: 16, afstandBalken: 150 }));
  assert.equal(uit.length, 1);
});

test('rechtop: ruis in een grote lege ruimte onderaan is geen tweede stuk', () => {
  const { beeld } = maakBlad({ breedte: 1200, hoogte: 800, boven: 60, balken: 4, lijnafstand: 13, afstandBalken: 150 });
  const pixels = new Uint8Array(1200 * 2200).fill(255);
  pixels.set(beeld.pixels);
  let zaad = 7;
  for (let i = 1200 * 800; i < pixels.length; i += 1) {
    zaad = (Math.imul(zaad, 1103515245) + 12345) >>> 0;
    if ((zaad >>> 8) / 2 ** 24 < 0.2) pixels[i] = 0;
  }
  const uit = zetRechtop({ breedte: 1200, hoogte: 2200, pixels });
  assert.equal(uit.length, 1);
  assert.equal(uit[0].herkomst.helft, null);
});
