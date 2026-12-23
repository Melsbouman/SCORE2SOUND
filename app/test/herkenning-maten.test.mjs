import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { vindMaten } from '../src/herkenning/maten.mjs';
import { maakBlad } from './hulp/blad.mjs';

function herken(opties) {
  const { beeld, verwacht } = maakBlad(opties);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  return { verwacht, raster, maten: vindMaten(zw, raster, schaal) };
}

test('maatstrepen: begin, een derde, twee derde en eind; drie maten per balk', () => {
  const { verwacht, maten } = herken({});
  assert.equal(maten.length, verwacht.balken.length);
  maten.forEach((balk, s) => {
    const juist = verwacht.balken[s].strepen.map((streep) => streep.x);
    assert.equal(balk.strepen.length, juist.length, `balk ${s}: ${balk.strepen.map((streep) => streep.links).join(',')}`);
    balk.strepen.forEach((streep, i) => assert.ok(Math.abs((streep.links + streep.rechts) / 2 - juist[i]) <= 1.5, `balk ${s} streep ${i}`));
    assert.equal(balk.maten.length, 3);
    // De maten sluiten op de strepen aan; de eerste begint na de beginstreep.
    assert.ok(Math.abs(balk.maten[0].links - balk.strepen[0].rechts) <= 1);
    assert.ok(Math.abs(balk.maten[1].links - juist[1]) <= 1.5);
    assert.ok(Math.abs(balk.maten[2].rechts - juist[3]) <= 1.5);
  });
});

test('maten: boven en onder zijn de bovenste en onderste lijn midden in de maat', () => {
  const { verwacht, maten } = herken({ helling: Math.tan(Math.PI / 180) });
  const lijnen = verwacht.balken[0].lijnen;
  for (const maat of maten[0].maten) {
    const midden = (maat.links + maat.rechts) / 2;
    assert.ok(Math.abs(maat.boven - (lijnen[0].a + lijnen[0].b * midden)) <= 1.5);
    assert.ok(Math.abs(maat.onder - (lijnen[4].a + lijnen[4].b * midden)) <= 1.5);
  }
});

test('stokken van nootkoppen en lange stokken door de hele balk zijn geen maatstrepen', () => {
  const { maten } = herken({ langeStokken: 5, zaad: 4 });
  for (const balk of maten) assert.equal(balk.strepen.length, 4, balk.strepen.map((streep) => streep.links).join(','));
});

test('een eindstreep (dun en dik) is één maatstreep van de soort eind', () => {
  const { maten } = herken({ balken: 2, eindstreep: true, koppen: false });
  for (const balk of maten) {
    assert.equal(balk.strepen.length, 4);
    assert.equal(balk.strepen.at(-1).soort, 'eind');
    assert.equal(balk.strepen[1].soort, 'enkel');
    assert.equal(balk.maten.length, 3);
  }
});

test('zonder streep aan het eind loopt de laatste maat tot het eind van de balk', () => {
  const { raster, maten } = herken({ balken: 1, strepen: [1 / 2], koppen: false });
  assert.equal(maten[0].maten.length, 2);
  assert.ok(Math.abs(maten[0].maten[0].links - raster.balken[0].links) <= 1);
  assert.ok(Math.abs(maten[0].maten[1].rechts - raster.balken[0].rechts) <= 1);
});

test('dikke maatstrepen bij een grove scan (lijnafstand 25, lijndikte 4)', () => {
  const { maten } = herken({ balken: 2, lijnafstand: 25, lijndikte: 4, streepDikte: 4, koppen: false });
  for (const balk of maten) assert.deepEqual(balk.strepen.map((streep) => streep.soort), ['enkel', 'enkel', 'enkel', 'enkel']);
});

test('een rij overbindingen vlak boven de balk schuift de balk niet een lijn omhoog en verbergt geen maatstrepen', () => {
  const { verwacht, raster, maten } = herken({ balken: 3, bogen: true, koppen: false });
  raster.balken.forEach((balk, s) => {
    const midden = 600;
    assert.ok(Math.abs(balk.lijnen[0].a + balk.lijnen[0].b * midden - (verwacht.balken[s].lijnen[0].a + verwacht.balken[s].lijnen[0].b * midden)) <= 1.5, `balk ${s}`);
  });
  for (const balk of maten) assert.equal(balk.maten.length, 3);
});

test('een herhaalteken na sleutel en voortekening maakt geen nepmaat aan het begin', () => {
  const { verwacht, maten } = herken({ balken: 2, beginHerhaling: true, strepen: [1 / 3, 2 / 3, 1], koppen: false });
  maten.forEach((balk, s) => {
    assert.equal(balk.maten.length, 3, balk.maten.map((maat) => `${maat.links}-${maat.rechts}`).join(' '));
    assert.ok(balk.maten[0].links > verwacht.balken[s].herhaling, 'de eerste maat begint na het herhaalteken');
  });
});

test('een C-sleutel midden in de balk is geen maatstreep', () => {
  const { maten } = herken({ balken: 2, cSleutel: 0.5, koppen: false });
  for (const balk of maten) {
    assert.equal(balk.strepen.length, 4, balk.strepen.map((streep) => `${streep.links}:${streep.soort}`).join(' '));
    assert.equal(balk.maten.length, 3);
  }
});

test('een stok van de onderste lijn naar een waardestreep op de bovenste lijn is geen maatstreep', () => {
  const { maten } = herken({ balken: 2, stokOverBalk: 5, koppen: false });
  for (const balk of maten) assert.equal(balk.strepen.length, 4, balk.strepen.map((streep) => streep.links).join(','));
});

test('een dunne lijn boven de balk en noten op de onderste lijn schuiven een goede balk niet', () => {
  const { verwacht, raster, maten } = herken({ balken: 2, dunneLijnBoven: true, notenOpOnderlijn: true, koppen: false });
  raster.balken.forEach((balk, s) => {
    const y = (lijn) => lijn.a + lijn.b * 600;
    assert.ok(Math.abs(y(balk.lijnen[0]) - y(verwacht.balken[s].lijnen[0])) <= 1.5, `balk ${s}`);
  });
  for (const balk of maten) assert.equal(balk.maten.length, 3);
});

// Voor de volgende proeven: een blad met alleen twee maatstrepen per balk, met daarna nog iets erin getekend of uitgegumd.
function herkenBewerkt(bewerk, verschuif = 0) {
  const { beeld, verwacht } = maakBlad({ balken: 2, strepen: [1 / 3, 2 / 3], koppen: false });
  const verf = (waarde) => (x0, x1, y0, y1) => {
    for (let y = Math.round(y0); y <= Math.round(y1); y += 1) for (let x = Math.round(x0); x <= Math.round(x1); x += 1) beeld.pixels[y * beeld.breedte + x] = waarde;
  };
  for (const balk of verwacht.balken) {
    const stapY = (stap) => balk.lijnen[0].a + stap * 10;
    bewerk({ teken: verf(0), gum: verf(255), stapY, strepen: balk.strepen.map((streep) => Math.floor(streep.x)) });
  }
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  for (const balk of raster.balken) balk.lijnen[4].a += verschuif;
  return vindMaten(zw, raster, schaal);
}

// Een open nootkop rechts van x met zijn midden op hoogte y.
function openKop(teken, gum, x, y) {
  teken(x, x + 18, y - 9, y + 9);
  gum(x + 4, x + 14, y - 5, y + 5);
}

test('een streep die een pixel te vroeg ophoudt voor de berekende lijn telt mee, ook met een noot ernaast', () => {
  const maten = herkenBewerkt(({ teken, gum, stapY, strepen }) => {
    for (const x of strepen) openKop(teken, gum, x + 8, stapY(3));
  }, 2);
  for (const balk of maten) assert.equal(balk.strepen.length, 2);
});

test('een geschreven maatstreep die de buitenste lijnen net niet haalt telt mee', () => {
  const maten = herkenBewerkt(({ gum, stapY, strepen }) => {
    for (const x of strepen) {
      gum(x - 1, x + 2, stapY(8) - 7, stapY(8) - 2);
      gum(x - 1, x + 2, stapY(0) + 2, stapY(0) + 7);
    }
  });
  for (const balk of maten) assert.equal(balk.strepen.length, 2);
});

test('een korte stok met een open nootkop of een uiteinde buiten de balk is geen maatstreep', () => {
  const maten = herkenBewerkt(({ teken, gum, stapY }) => {
    // Stok omhoog vanaf een open kop op de onderste lijn, tot vlak onder de bovenste lijn.
    teken(499, 500, stapY(0) + 6, stapY(8));
    openKop(teken, gum, 481, stapY(8));
    // Stok die wel boven de balk uitkomt maar de onderste lijn niet haalt.
    teken(899, 900, stapY(0) - 20, stapY(8) - 7);
    gum(899, 900, stapY(8) - 6, stapY(8) - 2);
  });
  for (const balk of maten) assert.equal(balk.strepen.length, 2, balk.strepen.map((streep) => streep.links).join(','));
});

test('een boog die de maatstreep schuin kruist maakt er geen stok van, een nootkop wel', () => {
  const boog = herkenBewerkt(({ teken, stapY, strepen }) => {
    for (const s of strepen) for (let x = s - 30; x <= s + 30; x += 1) teken(x, x, stapY(2) + (x - s) / 2 - 5, stapY(2) + (x - s) / 2 + 4);
  });
  for (const balk of boog) assert.equal(balk.strepen.length, 2);
  const stok = herkenBewerkt(({ teken, stapY, strepen }) => {
    for (const s of strepen) teken(s - 16, s, stapY(2) - 5, stapY(2) + 4);
  });
  for (const balk of stok) assert.equal(balk.strepen.length, 0);
});
