import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { leesBalkkoppen } from '../src/herkenning/kop.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

const ia = 20;

// Een blad met zes balken; op elke balk stempelen we tekens uit Bravura aan het begin, op bekende plekken.
function bladMetKoppen() {
  const { beeld, verwacht } = maakBlad({ balken: 6, koppen: false, maatstrepen: false, lijnafstand: ia, afstandBalken: 230 });
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const wis = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 255; };
  const op = (b) => (stap) => Math.round(verwacht.balken[b].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
    return t;
  };
  // Balk 0: vioolsleutel, drie mollen (b, e, a), 3/4, en dan een noot.
  let y = op(0);
  stempel('sleutel-g', 110, y(6));
  [4, 1, 5].forEach((stap, i) => stempel('mol', 175 + i * 20, y(stap)));
  stempel('cijfer-3', 245, y(2));
  stempel('cijfer-4', 245, y(6));
  stempel('kop-zwart', 320, y(5));
  // Balk 1: vioolsleutel, twee kruisen (f, c) en een C.
  y = op(1);
  stempel('sleutel-g', 110, y(6));
  [0, 3].forEach((stap, i) => stempel('kruis', 175 + i * 22, y(stap)));
  stempel('maat-c', 235, y(4));
  // Balk 2: bassleutel, één mol (b, in de bassleutel op de tweede lijn van onder) en 12/8.
  y = op(2);
  stempel('sleutel-f', 110, y(2));
  stempel('mol', 180, y(6));
  stempel('cijfer-1', 215, y(2));
  stempel('cijfer-2', 242, y(2));
  stempel('cijfer-8', 228, y(6));
  // Balk 3: vioolsleutel en een mol op b met direct een noot erachter: een voorteken van die noot, geen voortekening.
  y = op(3);
  stempel('sleutel-g', 110, y(6));
  stempel('mol', 175, y(4));
  stempel('kop-zwart', 197, y(4));
  // Balk 4: vioolsleutel en een achtste rust aan het begin van de regel: geen maatsoort.
  y = op(4);
  stempel('sleutel-g', 110, y(6));
  stempel('rust-8', 178, y(4));
  // Balk 5: vioolsleutel en een mol die in twee stukken is gevallen (een witte kolom tussen stok en buik, zoals op een scan).
  y = op(5);
  stempel('sleutel-g', 110, y(6));
  const mol = stempel('mol', 175, y(4));
  const stokBreedte = Math.round(ia * 0.16);
  for (let dy = 0; dy < mol.hoogte; dy += 1) wis(175 + stokBreedte, y(4) - mol.ankerY + dy);
  return beeld;
}

function lees(beeld) {
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  return leesBalkkoppen(kaal, raster, schaal, { zw });
}

test('balkkop: sleutel, voortekening en maatsoort aan het begin van elke balk', () => {
  const koppen = lees(bladMetKoppen());
  assert.equal(koppen.length, 6);
  const kort = koppen.map((k) => ({
    sleutel: k.sleutel && `${k.sleutel.soort}${k.sleutel.lijn}`,
    aantal: k.voortekening.aantal,
    stappen: k.voortekening.tekens.map((t) => t.stap),
    maatsoort: k.maatsoort && (k.maatsoort.symbool ?? `${k.maatsoort.teller}/${k.maatsoort.noemer}`),
  }));
  assert.deepEqual(kort, [
    { sleutel: 'G2', aantal: -3, stappen: [4, 1, 5], maatsoort: '3/4' },
    { sleutel: 'G2', aantal: 2, stappen: [0, 3], maatsoort: 'C' },
    { sleutel: 'F4', aantal: -1, stappen: [6], maatsoort: '12/8' },
    { sleutel: 'G2', aantal: 0, stappen: [], maatsoort: null },
    { sleutel: 'G2', aantal: 0, stappen: [], maatsoort: null },
    { sleutel: 'G2', aantal: -1, stappen: [4], maatsoort: null },
  ]);
  assert.deepEqual(koppen[1].maatsoort, { teller: 4, noemer: 4, symbool: 'C' });
});

test('balkkop: de muziek begint na het laatste teken van de kop, niet later', () => {
  const koppen = lees(bladMetKoppen());
  // Balk 0: na de 3/4 (vanaf x 245), vóór de noot op x 320.
  assert.ok(koppen[0].einde > 260 && koppen[0].einde < 315, `einde ${koppen[0].einde}`);
  // Balk 3 en 4: direct na de sleutel, dus vóór de mol en de rust op x 175.
  assert.ok(koppen[3].einde < 175, `einde ${koppen[3].einde}`);
  assert.ok(koppen[4].einde < 175, `einde ${koppen[4].einde}`);
});

test('balkkop: een balk zonder tekens aan het begin heeft geen sleutel', () => {
  const { beeld } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const [kop] = lees(beeld);
  assert.equal(kop.sleutel, null);
  assert.equal(kop.voortekening.aantal, 0);
  assert.equal(kop.maatsoort, null);
});

// Meer gevallen: alla breve, een noemer 2, een noemer van twee cijfers, een tenorsleutel met kruisen, en een noot die (zonder
// eigen voorteken) vlak na de voortekening staat.
function bladMetMeer() {
  const { beeld, verwacht } = maakBlad({ balken: 5, koppen: false, maatstrepen: false, lijnafstand: ia, afstandBalken: 230 });
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const op = (b) => (stap) => Math.round(verwacht.balken[b].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
    return t;
  };
  // Cijfers naast elkaar met een kleine opening (zoals in een lettertype), samen gecentreerd op x.
  const getal = (n, x, y) => {
    const cijfers = String(n).split('').map((c) => sjabloon(`cijfer-${c}`, ia));
    const opening = Math.round(ia * 0.15);
    let links = x - (cijfers.reduce((som, t) => som + t.breedte, 0) + opening * (cijfers.length - 1)) / 2;
    String(n).split('').forEach((c, i) => { stempel(`cijfer-${c}`, links + cijfers[i].ankerX, y); links += cijfers[i].breedte + opening; });
  };
  let y = op(0);
  stempel('sleutel-g', 110, y(6));
  stempel('maat-alla-breve', 180, y(4));
  y = op(1);
  stempel('sleutel-g', 110, y(6));
  getal(3, 200, y(2));
  getal(2, 200, y(6));
  y = op(2);
  stempel('sleutel-g', 110, y(6));
  getal(9, 210, y(2));
  getal(16, 210, y(6));
  // Tenorsleutel (C op de vierde lijn van onder, stap 2) met twee kruisen: f op stap 6, c op stap 2.
  y = op(3);
  stempel('sleutel-c', 110, y(2));
  [6, 2].forEach((stap, i) => stempel('kruis', 175 + i * 22, y(stap)));
  // Twee mollen (b, e) en dan, 0,6 lijnafstand verder, een noot op e zonder eigen voorteken.
  y = op(4);
  stempel('sleutel-g', 110, y(6));
  [4, 1].forEach((stap, i) => stempel('mol', 175 + i * 20, y(stap)));
  stempel('kop-zwart', 195 + sjabloon('mol', ia).breedte + Math.round(ia * 0.6), y(1));
  return beeld;
}

test('balkkop: alla breve, 3/2, 9/16, kruisen bij een tenorsleutel, en een noot vlak na de voortekening', () => {
  const koppen = lees(bladMetMeer());
  const kort = koppen.map((k) => ({
    sleutel: k.sleutel && `${k.sleutel.soort}${k.sleutel.lijn}`,
    aantal: k.voortekening.aantal,
    maatsoort: k.maatsoort && (k.maatsoort.symbool ?? `${k.maatsoort.teller}/${k.maatsoort.noemer}`),
  }));
  assert.deepEqual(kort, [
    { sleutel: 'G2', aantal: 0, maatsoort: 'alla-breve' },
    { sleutel: 'G2', aantal: 0, maatsoort: '3/2' },
    { sleutel: 'G2', aantal: 0, maatsoort: '9/16' },
    { sleutel: 'C4', aantal: 2, maatsoort: null },
    { sleutel: 'G2', aantal: -2, maatsoort: null },
  ]);
  assert.deepEqual(koppen[3].voortekening.tekens.map((t) => t.stap), [6, 2]);
});

// Een 1 als noemer komt niet voor: 4 boven 1 is geen maatsoort (op een grof blad leek de onderste 4 zonder punt een 1).
test('balkkop: een noemer 1 wordt niet gelezen', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) beeld.pixels[(ay - t.ankerY + dy) * beeld.breedte + ax - t.ankerX + dx] = 0;
  };
  stempel('sleutel-g', 110, y(6));
  stempel('cijfer-4', 185, y(2));
  stempel('cijfer-1', 190, y(6));
  const [kop] = lees(beeld);
  assert.equal(kop.sleutel?.soort, 'G');
  assert.equal(kop.maatsoort, null);
});

// Op een vage scan: een kruimel onder de stok van een mol (een los stukje, binnen de kolommen van de mol), een mol waarvan de stok
// grotendeels wegvalt (alleen de buik met een stukje stok), en een mol in vier stukken.
test('balkkop: voortekening met een kruimel, een mol met een vage stok en een mol in stukken', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const wis = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 255; };
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
    return t;
  };
  stempel('sleutel-g', 110, y(6));
  // Mol op b met een kruimel van 4 bij 5 pixels vlak onder de stok.
  const mol = stempel('mol', 175, y(4));
  const onder = y(4) - mol.ankerY + mol.hoogte;
  for (let dy = 2; dy < 7; dy += 1) for (let dx = 0; dx < 4; dx += 1) zet(175 - mol.ankerX + dx, onder + dy);
  // Mol op e: de bovenste 45 procent (het grootste deel van de stok) valt weg.
  stempel('mol', 197, y(1));
  for (let dy = 0; dy < Math.round(mol.hoogte * 0.45); dy += 1) for (let dx = 0; dx < mol.breedte; dx += 1) wis(197 - mol.ankerX + dx, y(1) - mol.ankerY + dy);
  // Mol op a in vier stukken: drie witte rijen door de stok en een witte kolom tussen stok en buik.
  stempel('mol', 219, y(5));
  const boven = y(5) - mol.ankerY;
  for (const rij of [0.2, 0.4, 0.6]) for (let dx = 0; dx < mol.breedte; dx += 1) wis(219 - mol.ankerX + dx, boven + Math.round(mol.hoogte * rij));
  for (let dy = 0; dy < mol.hoogte; dy += 1) wis(219 - mol.ankerX + Math.round(ia * 0.16), boven + dy);
  const [kop] = lees(beeld);
  assert.equal(kop.sleutel?.soort, 'G');
  assert.equal(kop.voortekening.aantal, -3);
  assert.deepEqual(kop.voortekening.tekens.map((t) => t.stap), [4, 1, 5]);
});

test('balkkop: bij gelezen cijfers gaan de maatsoorten die erop lijken mee, de gelezen vooraan', () => {
  const koppen = lees(bladMetKoppen());
  assert.deepEqual(koppen[0].maatsoortOpties[0], { teller: 3, noemer: 4 });
  assert.ok(koppen[0].maatsoortOpties.length > 1);
  // Bij een C geen opties.
  assert.equal(koppen[1].maatsoortOpties, undefined);
});

// Midden in de regel lijken twee hele noten boven elkaar op een C; een C is rechts open (geen gat) en lijkt niet op nootkoppen.
test('balkkop: twee hele noten boven elkaar na een maatstreep zijn geen C', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
  };
  stempel('sleutel-g', 110, y(6));
  stempel('kop-zwart', 250, y(4));
  for (let yy = y(0); yy <= y(8); yy += 1) { zet(500, yy); zet(501, yy); }
  stempel('kop-heel', 540, y(3));
  stempel('kop-heel', 540, y(5));
  // En een echte C na een maatstreep verderop.
  for (let yy = y(0); yy <= y(8); yy += 1) { zet(800, yy); zet(801, yy); }
  stempel('maat-c', 840, y(4));
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const strepen = [[{ links: 500, rechts: 501, soort: 'enkel' }, { links: 800, rechts: 801, soort: 'enkel' }]];
  const [kop] = leesBalkkoppen(kaal, raster, schaal, { zw, strepen });
  assert.deepEqual(kop.wissels.map((w) => [w.x, w.maatsoort?.symbool]), [[801, 'C']]);
});

// Een zwarte kop (iets dikker, zoals op een scan) zonder stok op de plek van de tweede mol lijkt op het onderste deel van een
// mol, maar is gevuld: dat is de eerste noot, geen deel van de voortekening.
test('balkkop: een zwarte kop zonder stok na een mol is geen korte mol', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay, schaal = ia) => {
    const t = sjabloon(naam, schaal);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
  };
  stempel('sleutel-g', 110, y(6));
  stempel('mol', 175, y(4));
  stempel('kop-zwart', 205, y(1), ia * 1.2);
  const [kop] = lees(beeld);
  assert.equal(kop.voortekening.aantal, -1);
});

// Een wissel "6/8 (3/4)": de haakjes erachter horen niet bij de cijfers. En een balk waarvan we de sleutel niet vinden, houdt
// zijn maatsoortwissels.
function leesWissel({ sleutel = true, haakjes = false }) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
  };
  // Een haakje: een boog over de hele balk; `kant` -1 voor "(", 1 voor ")".
  const haakje = (x, kant) => {
    for (let yy = y(0); yy <= y(8); yy += 1) {
      const uit = Math.round(ia * 0.5 * (1 - ((yy - y(4)) / (2 * ia)) ** 2));
      for (let dx = 0; dx < 4; dx += 1) zet(x + kant * uit + dx, yy);
    }
  };
  if (sleutel) stempel('sleutel-g', 110, y(6));
  for (let yy = y(0); yy <= y(8); yy += 1) { zet(500, yy); zet(501, yy); }
  stempel('cijfer-6', 535, y(2));
  stempel('cijfer-8', 535, y(6));
  if (haakjes) {
    haakje(586, -1);
    stempel('cijfer-3', 595, y(2));
    stempel('cijfer-4', 595, y(6));
    haakje(636, 1);
  }
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const strepen = [[{ links: 500, rechts: 501, soort: 'dubbel' }]];
  return leesBalkkoppen(kaal, raster, schaal, { zw, strepen })[0];
}

test('balkkop: een maatsoort met een tweede tussen haakjes erachter wordt gelezen', () => {
  const [wissel] = leesWissel({ haakjes: true }).wissels;
  assert.deepEqual(wissel.maatsoort, { teller: 6, noemer: 8 });
  assert.ok(wissel.rechts > 636, 'de wissel loopt tot voorbij het sluithaakje');
});

test('balkkop: zonder gevonden sleutel worden de maatsoortwissels toch gelezen', () => {
  const kop = leesWissel({ sleutel: false });
  assert.equal(kop.sleutel, null);
  assert.deepEqual(kop.wissels.map((w) => w.maatsoort), [{ teller: 6, noemer: 8 }]);
});


// Eén balk met een eigen inhoud: `teken(hulp)` stempelt erop; geeft de gelezen kop.
function leesBalk(teken, strepen = []) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, ay, schaal = ia) => {
    const t = sjabloon(naam, schaal);
    for (let dy = 0; dy < t.hoogte; dy += 1) for (let dx = 0; dx < t.breedte; dx += 1) if (t.pixels[dy * t.breedte + dx]) zet(ax - t.ankerX + dx, ay - t.ankerY + dy);
  };
  teken({ zet, y, stempel });
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  return leesBalkkoppen(kaal, raster, schaal, { zw, strepen: [strepen] })[0];
}

test('balkkop: de maatsoort aan het begin mag bijna drie lijnafstanden na de sleutel staan', () => {
  const kop = leesBalk(({ y, stempel }) => {
    stempel('sleutel-g', 110, y(6));
    stempel('cijfer-6', 218, y(2));
    stempel('cijfer-8', 218, y(6));
  });
  assert.deepEqual(kop.maatsoort, { teller: 6, noemer: 8 });
});

test('balkkop: een maatsoort die op de plek van de sleutel staat, is geen C- of F-sleutel', () => {
  const kop = leesBalk(({ y, stempel }) => {
    stempel('cijfer-3', 110, y(2));
    stempel('cijfer-4', 110, y(6));
  });
  assert.equal(kop.sleutel, null);
  assert.deepEqual(kop.maatsoort, { teller: 3, noemer: 4 });
});

test('balkkop: een dikke streep over de balk is geen maatsoort', () => {
  const kop = leesBalk(({ zet, y, stempel }) => {
    stempel('sleutel-g', 110, y(6));
    for (let yy = y(0); yy <= y(8); yy += 1) for (let x = 175; x < 196; x += 1) zet(x, yy);
  });
  assert.equal(kop.maatsoort, null);
  assert.equal(kop.maatsoortOpties, undefined);
});

test('een wat lagere G-sleutel wordt nog herkend', () => {
  const kop = leesBalk(({ y, stempel }) => { stempel('sleutel-g', 110, y(6), ia * 0.78); });
  assert.equal(kop.sleutel?.soort, 'G');
});

const GESCHREVEN_G = [
  [-0.6, 10.5], [-0.2, 11.3], [0.3, 10.8], [0.2, 8], [-0.1, 3], [-0.2, 0], [0.2, -2.5], [0.6, -1], [0.3, 1], [-0.8, 4],
  [-0.9, 6], [-0.3, 8], [0.6, 7.8], [0.9, 6], [0.4, 4.5], [-0.2, 5], [-0.3, 6],
];

// Een scan die de linkerrand afsnijdt laat van de G-sleutel alleen de onderste helft over, links van de balk.
test('balkkop: een half afgesneden G-sleutel aan de rand wordt gelezen', () => {
  const kop = leesBalk(({ zet, y }) => {
    const t = sjabloon('sleutel-g', ia);
    for (let dy = 0; dy < t.hoogte; dy += 1) {
      for (let dx = 0; dx < t.breedte; dx += 1) {
        const x = 75 - t.ankerX + dx;
        const py = y(6) - t.ankerY + dy;
        if (t.pixels[dy * t.breedte + dx] && x >= 88 && py >= y(3.5)) zet(x, py);
      }
    }
  });
  assert.equal(kop.sleutel?.soort, 'G');
});

// Een met de hand geschreven G-sleutel: dezelfde bouw (staart, stok, krul) maar een andere vorm dan het sjabloon.
test('balkkop: een geschreven G-sleutel wordt aan zijn vorm herkend', () => {
  const kop = leesBalk(({ zet, y }) => {
    const punten = GESCHREVEN_G.map(([dx, stap]) => [120 + dx * ia + stap * ia * 0.15, y(0) + (stap * ia) / 2]);
    for (let i = 1; i < punten.length; i += 1) {
      const [x0, y0] = punten[i - 1];
      const [x1, y1] = punten[i];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let k = 0; k <= n; k += 1) {
        for (let a = -2; a <= 2; a += 1) for (let b = -2; b <= 2; b += 1) zet(x0 + ((x1 - x0) * k) / n + a, y0 + ((y1 - y0) * k) / n + b);
      }
    }
  });
  assert.equal(kop.sleutel?.soort, 'G');
});
