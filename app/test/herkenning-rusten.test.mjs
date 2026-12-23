import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { zoekNootkoppen } from '../src/herkenning/koppen.mjs';
import { zoekRusten, zonderKoppenOpRusten, zoekOudeKwarten } from '../src/herkenning/rusten.mjs';
import { bepaalDuren } from '../src/herkenning/duren.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

const ia = 20;

// Een balk met rusten uit Bravura op hun gewone plek, een meermaatsrust (dikke balk met streepjes) die tegen de sleutel aan
// begint, een kop met een kruis ervoor, en een cijfer 7 midden in de balk zou een achtste rust kunnen lijken.
function bladMetRusten() {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  stempel('sleutel-g', 105, yOp(6));
  // Meermaatsrust van 140 tot 260, vast aan de sleutel.
  vlak(132, 260, yOp(4) - 5, yOp(4) + 5);
  vlak(140, 142, yOp(2), yOp(6));
  vlak(258, 260, yOp(2), yOp(6));
  vlak(128, 140, yOp(4) - 1, yOp(4) + 1);
  stempel('rust-kwart', 320, yOp(4));
  stempel('rust-8', 400, yOp(4));
  stempel('rust-16', 470, yOp(4));
  vlak(540, 565, yOp(2), yOp(3) - 1); // hele rust: hangt onder de tweede lijn
  vlak(620, 645, yOp(3) + 1, yOp(4)); // halve rust: staat op de middelste lijn
  stempel('kruis', 700, yOp(5));
  stempel('kop-zwart', 728, yOp(5));
  return beeld;
}

test('rusten: kwart, achtste, zestiende, hele en halve, en een meermaatsrust die aan de sleutel vastzit', () => {
  const zw = zwartWit(bladMetRusten());
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const koppen = zoekNootkoppen(kaal, raster, schaal);
  const [rusten] = zoekRusten(kaal, raster, schaal, { koppen });
  assert.deepEqual(rusten.map((rust) => rust.soort), ['meermaats', 'kwart', '8', '16', 'heel', 'half']);
  assert.ok(Math.abs(rusten[0].rechts - 260) <= 3, `meermaats tot ${rusten[0].rechts}`);
});

// Twee noten onder de balk met hun stokken omhoog tot een dubbele waardestreep op de middelste lijn, ver uit elkaar (een
// voorteken ertussen maakt het stuk tussen de stokken lang). Dat is geen meermaatsrust; een echte meermaatsrust ernaast wel.
test('rusten: waardestrepen op de middelste lijn tussen twee stokken zijn geen meermaatsrust', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  stempel('sleutel-g', 105, yOp(6));
  // Waardestrepen: een op de middelste lijn, een daarboven; stokken op 300 en 362 omlaag naar koppen op stap 9.
  vlak(300, 362, yOp(4) - 4, yOp(4) + 4);
  vlak(300, 362, yOp(2) - 4, yOp(2) + 4);
  for (const x of [300, 362]) { vlak(x, x + 1, yOp(2), yOp(9)); stempel('kop-zwart', x - sjabloon('kop-zwart', ia).breedte + 2, yOp(9)); }
  // Een echte meermaatsrust verderop.
  vlak(600, 720, yOp(4) - 5, yOp(4) + 5);
  vlak(600, 602, yOp(2), yOp(6));
  vlak(718, 720, yOp(2), yOp(6));
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const koppen = zoekNootkoppen(kaal, raster, schaal);
  const [rusten] = zoekRusten(kaal, raster, schaal, { koppen });
  assert.deepEqual(rusten.filter((rust) => rust.soort === 'meermaats').map((rust) => Math.round(rust.x / 10)), [66]);
});

// Een meermaatsrust met een dun streepje (1 pixel) aan het eind en direct daarachter een maatstreep: de maatstreep is geen stok.
test('rusten: een maatstreep vlak na het eind van een meermaatsrust is geen stok', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) beeld.pixels[y * beeld.breedte + x] = 0; };
  const t = sjabloon('sleutel-g', ia);
  for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) beeld.pixels[(yOp(6) - t.ankerY + y) * beeld.breedte + 105 + x] = 0;
  vlak(300, 420, yOp(4) - 5, yOp(4) + 5);
  vlak(300, 300, yOp(2), yOp(6));
  vlak(420, 420, yOp(2), yOp(6));
  vlak(422, 423, yOp(0), yOp(8));
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [rusten] = zoekRusten(kaal, raster, schaal, { koppen: zoekNootkoppen(kaal, raster, schaal) });
  assert.deepEqual(rusten.map((rust) => rust.soort), ['meermaats']);
});

// Een losse achtste met een vlag die los van de stok staat (zoals op een scan), een achtste rust in twee stukken (een witte rij
// erdoor), en een hele noot met tremolostreepjes eronder: alleen de achtste rust is een rust.
test('rusten: een losse vlag en tremolostreepjes zijn geen rust; een gebroken achtste rust wel', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const wis = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 255; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
    return t;
  };
  stempel('sleutel-g', 105, yOp(6));
  // Achtste noot op stap 6 met een stok omhoog en een vlag die 3 pixels rechts van de stok begint.
  const kop = stempel('kop-zwart', 300, yOp(6));
  const stokX = 300 + kop.breedte - 2;
  vlak(stokX, stokX + 1, yOp(6) - 70, yOp(6));
  stempel('vlag-8-op', stokX + 4, yOp(6) - 70);
  // Achtste rust met een witte rij erdoor (twee stukken).
  const rust = stempel('rust-8', 450, yOp(4));
  const midden = yOp(4) - rust.ankerY + Math.round(rust.hoogte * 0.45);
  for (let x = 440; x < 480; x += 1) wis(x, midden);
  // Hele noot op stap 1 met drie tremolostreepjes recht eronder.
  const heel = stempel('kop-heel', 600, yOp(1));
  for (const stap of [4, 5.5, 7]) for (let d = 0; d < 16; d += 1) vlak(600 + heel.breedte / 2 - 8 + d, 600 + heel.breedte / 2 - 8 + d, yOp(stap) - 2 - Math.round(d / 4), yOp(stap) + 2 - Math.round(d / 4));
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const koppen = zoekNootkoppen(kaal, raster, schaal);
  const noten = bepaalDuren(kaal, raster, schaal, koppen);
  assert.ok(noten[0].some((noot) => noot.stok), 'de achtste heeft een stok');
  const [rusten] = zoekRusten(kaal, raster, schaal, { koppen, noten });
  assert.deepEqual(rusten.map((r) => r.soort), ['8']);
  assert.ok(Math.abs(rusten[0].x - (450 + rust.breedte / 2)) <= 4, `rust op ${rusten[0].x}`);
});

test('rusten: een punt rechts naast een rust (in een tussenruimte) maakt hem gestippeld; zonder punt of voor een herhaalteken niet', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
    return t;
  };
  const punt = (cx, cy) => { for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) if (dx * dx + dy * dy <= 10) zet(cx + dx, cy + dy); };
  stempel('sleutel-g', 105, yOp(6));
  const kwart = stempel('rust-kwart', 300, yOp(4));
  punt(300 + kwart.breedte + 8, yOp(3));
  stempel('rust-kwart', 450, yOp(4));
  const achtste = stempel('rust-8', 600, yOp(4));
  punt(600 + achtste.breedte + 8, yOp(3));
  // Een kwartrust vlak voor een herhaalteken: twee punten boven elkaar (stap 3 en 5) en een streep.
  const voorHerhaling = stempel('rust-kwart', 750, yOp(4));
  punt(750 + voorHerhaling.breedte + 8, yOp(3));
  punt(750 + voorHerhaling.breedte + 8, yOp(5));
  for (let y = yOp(0); y <= yOp(8); y += 1) { zet(750 + voorHerhaling.breedte + 16, y); zet(750 + voorHerhaling.breedte + 17, y); }
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const rusten = zoekRusten(kaal, raster, schaal, { koppen: zoekNootkoppen(kaal, raster, schaal) })[0];
  assert.deepEqual(rusten.map((r) => [r.soort, Boolean(r.punt)]), [['kwart', true], ['kwart', false], ['8', true], ['kwart', false]]);
});

// Een meermaatsrust in de oude schrijfwijze: een blokje van vier maten (tweede tot vierde lijn), een van twee maten (tweede
// lijn tot de middelste) en een hele rust, samen zeven maten. Daarna, na een maatstreep, een losse hele rust (die blijft een
// hele rust) en een los blokje van twee maten.
test('rusten: blokjes van vier en twee maten met een hele rust zijn samen één meermaatsrust', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  stempel('sleutel-g', 105, yOp(6));
  vlak(300, 311, yOp(2), yOp(6)); // vier maten
  vlak(330, 341, yOp(2), yOp(4)); // twee maten
  vlak(360, 385, yOp(2), yOp(3) - 1); // hele rust
  vlak(500, 502, yOp(0), yOp(8)); // maatstreep
  vlak(560, 585, yOp(2), yOp(3) - 1); // losse hele rust
  vlak(700, 702, yOp(0), yOp(8)); // maatstreep
  vlak(760, 771, yOp(2), yOp(4)); // los blokje van twee maten
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const strepen = [[{ links: 500, rechts: 502, soort: 'enkel' }, { links: 700, rechts: 702, soort: 'enkel' }]];
  const [rusten] = zoekRusten(kaal, raster, schaal, { strepen });
  assert.deepEqual(rusten.map((rust) => [rust.soort, rust.aantal ?? null]), [['meermaats', 7], ['heel', null], ['meermaats', 2]]);
  assert.ok(Math.abs(rusten[0].links - 300) <= 2 && Math.abs(rusten[0].rechts - 385) <= 2, `van ${rusten[0].links} tot ${rusten[0].rechts}`);
});

// Een lege balk met een g-sleutel, waarop de test zelf tekent.
function eigenBalk(teken, strepen = [], opRusten = false) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  stempel('sleutel-g', 105, yOp(6));
  teken({ yOp, vlak, stempel });
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const gevonden = zoekNootkoppen(kaal, raster, schaal);
  const koppen = opRusten ? zonderKoppenOpRusten(kaal, raster, schaal, gevonden) : gevonden;
  return zoekRusten(kaal, raster, schaal, { koppen, strepen: [strepen] })[0];
}

// Een achtste rust uit een oud lettertype waarvan het bolletje op de scan los van de staart staat.
test('rusten: een achtste rust met een los bolletje is een achtste, geen blokje van twee maten en kwart', () => {
  const rusten = eigenBalk(({ yOp, vlak }) => {
    vlak(402, 408, yOp(3) - 6, yOp(3) + 5); // bolletje
    for (let y = yOp(3) - 4; y <= yOp(6); y += 1) { // staart van rechtsboven schuin naar linksonder
      const x = 424 - Math.round(((y - yOp(3) + 4) * 8) / (yOp(6) - yOp(3) + 4));
      vlak(x - 3, x, y, y);
    }
  });
  assert.deepEqual(rusten.map((rust) => rust.soort), ['8']);
});

test('rusten: een hoog blokje van een oude meermaatsrust met een wit spleetje blijft een blokje van vier maten', () => {
  const rusten = eigenBalk(({ yOp, vlak }) => {
    vlak(400, 404, yOp(2), yOp(6)); // links een smalle rand, onder met een hap eruit
    vlak(405, 411, yOp(2), yOp(4));
    vlak(411, 411, yOp(4) + 1, yOp(6));
  });
  assert.deepEqual(rusten.map((rust) => [rust.soort, rust.aantal]), [['meermaats', 4]]);
});

// Twee stukken boven elkaar, elk een halve balk hoog, op x = 400: cijfers van een maatsoort, of een rust die in tweeën viel.
function gestapeld({ yOp, vlak }) {
  for (const [boven, onder] of [[0, 4], [4, 8]]) { // elk stuk kan op een kwartrust lijken: een dichte zigzag
    for (let y = yOp(boven) + (boven ? 2 : -4); y <= yOp(onder) + (boven ? 4 : -2); y += 1) {
      const t = (y - yOp(boven)) / (yOp(onder) - yOp(boven));
      const x = 400 + Math.round(8 * Math.abs(((t * 3) % 2) - 1));
      vlak(x, x + 8, y, y);
    }
  }
}

test('rusten: een maatsoort na een maatstreep (cijfers boven elkaar) is geen rust', () => {
  const rusten = eigenBalk(gestapeld, [{ links: 384, rechts: 386 }]);
  assert.deepEqual(rusten.map((rust) => rust.soort), []);
});

test('rusten: dezelfde stapel ver van een maatstreep blijft een rust', () => {
  const rusten = eigenBalk(gestapeld, [{ links: 250, rechts: 252 }]);
  assert.ok(rusten.length > 0);
});

// Een achtste rust waarvan de staart ook onder het bolletje is doorgesneden: wat onder de lijn overblijft, is een korte, dunne voet.
test('rusten: een achtste rust met een korte losse voet wordt herkend', () => {
  const rusten = eigenBalk(({ yOp, vlak }) => {
    vlak(400, 407, yOp(2) + 4, yOp(3) + 4); // bolletje
    vlak(408, 419, yOp(3), yOp(3) + 4); // arm naar rechtsboven
    for (let y = yOp(3) - 4; y <= yOp(4) - 3; y += 1) vlak(415, 419, y, y); // bovenkant van de staart
    vlak(409, 414, yOp(4) + 3, yOp(6) - 2); // losse voet onder de middelste lijn
  });
  assert.deepEqual(rusten.map((rust) => rust.soort), ['8']);
});

// Aan elkaar gegroeide cijfers of een ¢ na een maatstreep: één vorm zo hoog als de balk.
function hoogTeken({ yOp, vlak }) {
  const t = sjabloon('rust-kwart', ia);
  const hoog = yOp(8) - yOp(0) + 1; // uitgerekt tot de hele balk, zo lijkt het nog het meest op een kwartrust
  for (let y = 0; y < hoog; y += 1) {
    const rij = Math.floor((y * t.hoogte) / hoog);
    for (let x = 0; x < t.breedte; x += 1) if (t.pixels[rij * t.breedte + x]) vlak(400 + x, 400 + x, yOp(0) + y, yOp(0) + y);
  }
}

test('rusten: een vorm over de hele balk na een maatstreep is geen rust', () => {
  const rusten = eigenBalk(hoogTeken, [{ links: 384, rechts: 386 }]);
  assert.deepEqual(rusten.map((rust) => rust.soort), []);
});

test('rusten: na de laatste maatstreep, vlak voor het eind van de balk, staat geen rust', () => {
  const teken = ({ stempel, yOp }) => stempel('rust-kwart', 1070, yOp(4)); // de balk loopt tot 1100
  assert.equal(eigenBalk(teken).length, 1);
  assert.deepEqual(eigenBalk(teken, [{ links: 1030, rechts: 1032 }]), []);
});

test('rusten: de smalle haal van een herstellingsteken is geen meermaatsrust', () => {
  const rusten = eigenBalk(({ yOp, vlak }) => vlak(400, 406, yOp(2), yOp(6)));
  assert.deepEqual(rusten.filter((rust) => rust.soort === 'meermaats'), []);
});

// De kwartrust van een oude druk: een dunne steel, daaronder een dikke buik, een taille en een voetje.
function oudeKwart({ yOp, vlak }) {
  const boven = yOp(0);
  const breedtes = [[0, 26, 8, 8], [26, 44, 20, 20], [44, 52, 10, 10], [52, 62, 14, 14], [62, 66, 6, 6]];
  for (const [van, tot, b] of breedtes) for (let y = van; y < tot; y += 1) vlak(400 + Math.round((20 - b) / 2), 400 + Math.round((20 - b) / 2) + b - 1, boven + y, boven + y);
}

test('rusten: de kwartrust van een oude druk wordt aan zijn vorm herkend', () => {
  const rusten = eigenBalk(oudeKwart, [], true); // op de buik past een kop; die valt eerst weg
  assert.deepEqual(rusten.map((rust) => rust.soort), ['kwart']);
});

test('rusten: een blokje met vlak rechts een achtste rust is het bolletje ervan, geen rust van twee maten', () => {
  const rusten = eigenBalk(({ yOp, vlak, stempel }) => {
    vlak(388, 397, yOp(2), yOp(4)); // het bolletje, als blokje
    stempel('rust-8', 400, yOp(4));
  });
  assert.deepEqual(rusten.map((rust) => rust.soort), ['8']);
});

// Een vlag aan een stok heeft ook een dunne top en een dikke buik, maar loopt onderaan lang dun door; een stok met de kop
// onderaan heeft juist een lange dunne top. Geen van beide is een kwartrust.
test('rusten: een stok met een vlag of met de kop onderaan is geen kwartrust van een oude druk', () => {
  const zoek = (van, tot) => {
    const labels = new Int32Array(40 * 66);
    for (let y = 0; y < 66; y += 1) for (let x = 0; x < 40; x += 1) {
      if ((x >= 18 && x <= 20) || (y >= van && y < tot && x >= 8 && x < 28)) labels[y * 40 + x] = 1;
    }
    const vorm = { id: 1, links: 8, rechts: 27, boven: 0, onder: 65 };
    return zoekOudeKwarten([vorm], labels, 40, { lijnen: [{ a: 0, b: 0 }] }, ia);
  };
  assert.equal(zoek(22, 36).length, 0); // vlag
  assert.equal(zoek(42, 62).length, 0); // kop onderaan
});

// Een akkoord met een gebroken stok lijkt op zo'n rust, maar is over de halve hoogte breed en heeft de stok erboven.
// Een teken boven een echte rust telt niet.
test('rusten: koppen boven elkaar met een stok erboven zijn geen kwartrust van een oude druk', () => {
  const zoek = (breedtes, stok) => {
    const labels = new Int32Array(40 * 130);
    for (const [van, tot, b] of breedtes) for (let y = van; y < tot; y += 1) for (let x = 10; x < 10 + b; x += 1) labels[(60 + y) * 40 + x] = 1;
    if (stok) for (let y = 20; y < 52; y += 1) for (let x = 10; x < 18; x += 1) labels[y * 40 + x] = 2;
    const vorm = { id: 1, links: 10, rechts: 29, boven: 60, onder: 125 };
    return zoekOudeKwarten([vorm], labels, 40, { lijnen: [{ a: 60, b: 0 }] }, ia).length;
  };
  const rust = [[0, 26, 8], [26, 44, 20], [44, 52, 10], [52, 62, 14], [62, 66, 6]];
  const akkoord = [[0, 11, 3], [11, 29, 18], [29, 31, 12], [31, 56, 18], [56, 58, 11], [58, 66, 18]];
  assert.equal(zoek(rust, true), 1);
  assert.equal(zoek(akkoord, true), 0);
});
