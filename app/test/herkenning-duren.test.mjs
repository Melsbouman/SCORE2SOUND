import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { zoekNootkoppen } from '../src/herkenning/koppen.mjs';
import { bepaalDuren } from '../src/herkenning/duren.mjs';
import { sjabloon } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

const ia = 20;

// Een balk met noten van bekende duur: koppen en vlaggen uit Bravura, stokken en waardestrepen getekend.
function bladMetNoten() {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  const breedteKop = sjabloon('kop-zwart', ia).breedte;
  // Een kop met een stok omhoog (rechts), 3,5 lijnafstand lang; geeft de x van de stok en het eind.
  const noot = (soort, ax, stap) => {
    stempel(`kop-${soort}`, ax, yOp(stap));
    const stokX = ax + breedteKop - 1;
    const eind = yOp(stap) - Math.round(ia * 3.5);
    if (soort !== 'heel') vlak(stokX - 1, stokX, eind, yOp(stap) - 2);
    return { stokX, eind };
  };
  noot('zwart', 250, 7); // kwart
  const achtste = noot('zwart', 350, 6); // achtste met vlag
  stempel('vlag-8-op', achtste.stokX - 1, achtste.eind);
  const a = noot('zwart', 470, 7); // twee zestienden met twee waardestrepen
  const b = noot('zwart', 530, 7);
  vlak(a.stokX - 1, b.stokX, a.eind, a.eind + 4);
  vlak(a.stokX - 1, b.stokX, a.eind + 9, a.eind + 13);
  noot('half', 650, 5); // gepunteerde halve
  stempel('punt', 650 + breedteKop + 6, yOp(5));
  noot('heel', 780, 3); // hele
  return beeld;
}

test('duur uit stok, vlag, waardestrepen en punt', () => {
  const zw = zwartWit(bladMetNoten());
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  assert.deepEqual(noten.map((noot) => noot.duur), [480, 240, 120, 120, 1440, 1920]);
  assert.deepEqual(noten.map((noot) => noot.stok?.richting ?? '-'), ['op', 'op', 'op', 'op', 'op', '-']);
  assert.equal(noten[4].punt, true);
  assert.ok(noten.slice(0, 4).every((noot) => !noot.punt), 'geen valse punten');
});

// Lastige gevallen, elk met een eigen noot:
// - twee achtsten onder één waardestreep met korte stokken (2,5 lijnafstand): de bovenkant van de eigen kop is geen tweede streep;
// - een achtste met een vlag; de stok heeft een gaatje van twee pixels, zodat het gevonden eind onder het begin van de vlag ligt;
// - twee achtsten met stokken omlaag die twee à drie pixels links van de kop staan (een kop die iets te ver naar rechts geschat is);
// - een kwart met een boog vlak boven het eind van de stok (de boog zit er niet aan vast: geen vlag);
// - twee achtsten onder een schuine waardestreep.
function bladMetLastigeNoten() {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const wis = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 255; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  const breedteKop = sjabloon('kop-zwart', ia).breedte;
  // Korte stokken onder een waardestreep.
  for (const ax of [200, 260]) stempel('kop-zwart', ax, yOp(7));
  const kort = yOp(7) - Math.round(ia * 2.5);
  for (const ax of [200, 260]) vlak(ax + breedteKop - 2, ax + breedteKop - 1, kort, yOp(7) - 2);
  vlak(200 + breedteKop - 2, 260 + breedteKop - 1, kort, kort + 5);
  // Vlag boven een gaatje in de stok.
  stempel('kop-zwart', 360, yOp(6));
  const stokX = 360 + breedteKop - 1;
  const top = yOp(6) - Math.round(ia * 3.5);
  vlak(stokX - 1, stokX, top, yOp(6) - 2);
  stempel('vlag-8-op', stokX - 1, top);
  // (De vlag raakt de stok van ongeveer 6 tot 20 pixels onder de top; het gaatje ligt daar onderin.)
  for (const y of [top + 17, top + 18]) { wis(stokX - 1, y); wis(stokX, y); }
  // Stokken omlaag, drie pixels links van de kop, met een waardestreep.
  for (const ax of [460, 520]) stempel('kop-zwart', ax, yOp(2));
  const laag = yOp(2) + Math.round(ia * 3.5);
  for (const ax of [460, 520]) vlak(ax - 3, ax - 2, yOp(2) + 2, laag);
  vlak(457, 518, laag - 5, laag);
  // Kwart met een boog vlak boven de stok.
  stempel('kop-zwart', 620, yOp(7));
  const stok2 = 620 + breedteKop - 1;
  const top2 = yOp(7) - Math.round(ia * 3.5);
  vlak(stok2 - 1, stok2, top2, yOp(7) - 2);
  vlak(stok2 - 30, stok2 + 30, top2 - 7, top2 - 4);
  // Schuine waardestreep: de streep stijgt 12 pixels over 60 pixels.
  for (const ax of [720, 780]) stempel('kop-zwart', ax, yOp(7));
  const [s1, s2] = [720 + breedteKop - 1, 780 + breedteKop - 1];
  const e1 = yOp(7) - Math.round(ia * 3.5);
  const e2 = e1 - 12;
  vlak(s1 - 1, s1, e1, yOp(7) - 2);
  vlak(s2 - 1, s2, e2, yOp(7) - 2);
  for (let x = s1 - 1; x <= s2; x += 1) {
    const yb = Math.round(e1 + ((e2 - e1) * (x - s1)) / (s2 - s1));
    vlak(x, x, yb, yb + 5);
  }
  return beeld;
}

test('duur: korte stokken, een vlag boven een gaatje, stokken naast de kop, een boog boven een kwart en een schuine streep', () => {
  const zw = zwartWit(bladMetLastigeNoten());
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  assert.deepEqual(noten.map((noot) => noot.duur), [240, 240, 240, 240, 240, 480, 240, 240]);
  // Onder een streep loopt de streep van de ene stok naar de andere, in beide richtingen, ook als hij schuin is.
  for (const [i, j] of [[0, 1], [3, 4], [6, 7]]) {
    assert.ok(noten[i].balk && noten[j].balk, `waardestreep bij ${i} en ${j}`);
    assert.ok(noten[i].balk.rechts >= noten[j].stok.x - 2, `streep ${i} tot ${noten[i].balk.rechts}, stok ${j} op ${noten[j].stok.x}`);
    assert.ok(noten[j].balk.links <= noten[i].stok.x + 2, `streep ${j} vanaf ${noten[j].balk.links}, stok ${i} op ${noten[i].stok.x}`);
  }
  assert.equal(noten[2].balk, undefined, 'een vlag is geen waardestreep');
});

// Op een scan is een stok soms maar een pixel breed en wiebelt hij tussen twee kolommen. Twee achtsten onder een waardestreep
// met zo'n stok: de stok wordt gevonden en de duur is een achtste.
test('duren: een stok van een pixel die tussen twee kolommen wiebelt, wordt gevonden', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  const breedteKop = sjabloon('kop-zwart', ia).breedte;
  const stokken = [];
  for (const [ax, stap] of [[300, 7], [380, 6]]) {
    stempel('kop-zwart', ax, yOp(stap));
    const stokX = ax + breedteKop - 1;
    const eind = yOp(2) - ia;
    // Om de twee rijen een kolom verschoven.
    for (let y = eind; y <= yOp(stap) - 2; y += 1) zet(stokX - (Math.floor(y / 2) % 2), y);
    stokken.push({ stokX, eind });
  }
  // De waardestreep over beide stokken.
  for (let x = stokken[0].stokX - 1; x <= stokken[1].stokX; x += 1) for (let y = stokken[0].eind; y <= stokken[0].eind + 4; y += 1) zet(x, y);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  assert.equal(noten.length, 2);
  assert.ok(noten.every((noot) => noot.stok), 'beide noten hebben een stok');
  assert.deepEqual(noten.map((noot) => noot.duur), [240, 240]);
});

// Een dikke stok die iets voorbij de kop uitsteekt: het zoeken naar de punt begint dan op de stok en moet er voorbij kijken.
test('duren: een verlengingspunt voorbij de stok wordt gevonden', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  const breedteKop = sjabloon('kop-half', ia).breedte;
  stempel('kop-half', 400, yOp(5));
  for (let x = 400 + breedteKop - 2; x <= 400 + breedteKop + 4; x += 1) for (let y = yOp(5) - ia * 3.5; y <= yOp(5) - 2; y += 1) zet(x, y);
  stempel('punt', 400 + breedteKop + 9, yOp(5));
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  assert.deepEqual(noten.map((noot) => [noot.duur, Boolean(noot.punt)]), [[1440, true]]);
});

// Op een scan valt er soms een wit gaatje in een waardestreep, waardoor een rij net korter is dan een lijnafstand. Dat is
// geen derde streep.
test('duren: een wit gaatje in een waardestreep telt niet als extra streep', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y, kleur = 0) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = kleur; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const t = sjabloon('kop-zwart', ia);
  const eind = yOp(7) - Math.round(ia * 3.5);
  const [a, b] = [300, 360].map((ax) => {
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, yOp(7) - t.ankerY + y);
    const stokX = ax + t.breedte - 1;
    vlak(stokX - 1, stokX, eind, yOp(7) - 2);
    return stokX;
  });
  vlak(a - 1, b, eind, eind + 8);
  vlak(a - 1, b, eind + 13, eind + 21);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const koppen = zoekNootkoppen(kaal, raster, schaal);
  // Een gaatje van een pixel midden in de bovenste streep, links en rechts van de stokken.
  for (const x of [a + Math.round(ia * 0.7), b - Math.round(ia * 0.7)]) kaal.pixels[(eind + 4) * kaal.breedte + x] = 0;
  const [noten] = bepaalDuren(kaal, raster, schaal, koppen);
  assert.deepEqual(noten.map((noot) => noot.duur), [120, 120]);
});

// Een stok die iets scheef staat ligt op de rijen van een waardestreep soms een pixel naast zijn kolom: de streep telt dan toch.
test('duren: een waardestreep naast de kolom van een scheve stok telt mee', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const t = sjabloon('kop-zwart', ia);
  const eind = yOp(7) - Math.round(ia * 3.5);
  const [a, b] = [300, 360].map((ax) => {
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, yOp(7) - t.ankerY + y);
    const stokX = ax + t.breedte - 1;
    vlak(stokX - 1, stokX, eind, yOp(7) - 2);
    return stokX;
  });
  vlak(a - 1, b, eind, eind + 8);
  vlak(a - 1, b, eind + 13, eind + 21);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const koppen = zoekNootkoppen(kaal, raster, schaal);
  const [[, rechts]] = bepaalDuren(kaal, raster, schaal, koppen);
  // Op de rijen van de onderste streep houdt het zwart een pixel links van de kolom van de rechter stok op.
  for (let y = eind + 11; y <= eind + 23; y += 1) for (let x = rechts.stok.x; x <= b + 2; x += 1) kaal.pixels[y * kaal.breedte + x] = 0;
  // Verderop staat de stok juist in de rechterkolom, zodat die kolom de stok blijft.
  for (let y = eind + 26; y <= eind + 50; y += 1) kaal.pixels[y * kaal.breedte + rechts.stok.x - 1] = 0;
  const [noten] = bepaalDuren(kaal, raster, schaal, koppen);
  assert.deepEqual(noten.map((noot) => noot.duur), [120, 120]);
});

// De zestiende na een gepuncteerde achtste heeft naast de hele streep een halve, korter dan een lijnafstand.
test('duren: een halve waardestreep onder een hele telt als zestiende', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) zet(x, y); };
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, ia);
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, ay - t.ankerY + y);
  };
  const breedteKop = sjabloon('kop-zwart', ia).breedte;
  const eind = yOp(7) - Math.round(ia * 3.5);
  const [a, b] = [300, 380].map((ax) => {
    stempel('kop-zwart', ax, yOp(7));
    const stokX = ax + breedteKop - 1;
    vlak(stokX - 1, stokX, eind, yOp(7) - 2);
    return stokX;
  });
  stempel('punt', 300 + breedteKop + 6, yOp(7));
  vlak(a - 1, b, eind, eind + 8);
  vlak(b - 16, b, eind + 13, eind + 21);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  assert.deepEqual(noten.map((noot) => noot.duur), [360, 120]);
});

// Een halve noot met rechts ervan zwart volgens vlek(x, y, zet): de duur en of er een punt gelezen is.
function halveMetVlek(vlek) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const t = sjabloon('kop-half', ia);
  for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(400 - t.ankerX + x, yOp(5) - t.ankerY + y);
  for (let y = yOp(5) - ia * 3.5; y <= yOp(5) - 2; y += 1) for (const x of [0, 1]) zet(400 + t.breedte / 2 - 1 + x, y);
  vlek(400 + t.breedte + 8, yOp(5), zet);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  return noten.map((noot) => [noot.duur, Boolean(noot.punt)]);
}

const schijf = (x, y, zet) => {
  for (let dy = -7; dy <= 7; dy += 1) for (let dx = -7; dx <= 7; dx += 1) if (dx * dx + dy * dy <= 58) zet(x + dx, y + dy);
};

// In sommige lettertypen staat de punt van een halve noot ruim van de kop af.
test('duren: een punt wat verder achter een halve noot telt mee', () => {
  const ver = (x, y, zet) => schijf(x + Math.round(ia * 1.2), y, zet);
  assert.deepEqual(halveMetVlek(ver), [[1440, true]]);
});

// In sommige lettertypen is de punt driekwart lijnafstand groot.
test('duren: een dikke verlengingspunt wordt gevonden', () => {
  assert.deepEqual(halveMetVlek(schijf), [[1440, true]]);
});

test('duren: dikke herhaalpunten en een plat boogje zijn geen verlengingspunt', () => {
  const paar = (x, y, zet) => {
    schijf(x, y, zet);
    schijf(x, y + ia, zet);
  };
  assert.deepEqual(halveMetVlek(paar), [[960, false]]);
  const plat = (x, y, zet) => {
    for (let dy = -3; dy <= 3; dy += 1) for (let dx = -7; dx <= 7; dx += 1) zet(x + dx, y + dy);
  };
  assert.deepEqual(halveMetVlek(plat), [[960, false]]);
});

// Een dunne stok die over zijn lengte drie pixels opschuift, loopt uit de band van twee kolommen voor hij de streep haalt.
test('duren: een scheve stok wordt tot aan de waardestreep gevolgd', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const t = sjabloon('kop-zwart', ia);
  const eind = yOp(7) - Math.round(ia * 3.5);
  const stokken = [300, 380].map((ax) => {
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, yOp(7) - t.ankerY + y);
    const stokX = ax + t.breedte - 2;
    let top = stokX;
    for (let y = yOp(7) - 2; y >= eind; y -= 1) {
      top = stokX + Math.min(3, Math.floor((yOp(7) - 2 - y) / 16));
      zet(top, y);
    }
    return top;
  });
  for (let x = stokken[0]; x <= stokken[1]; x += 1) for (let y = eind; y <= eind + 8; y += 1) zet(x, y);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  assert.deepEqual(noten.map((noot) => noot.duur), [240, 240]);
});

test('een halve zonder stok is een hele, behalve op een blad waar veel stokken wegvallen', () => {
  const zw = zwartWit(bladMetNoten());
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [koppen] = zoekNootkoppen(kaal, raster, schaal);
  // De hele noot rechts wordt als halve kop aangeleverd, zoals op geschreven bladen gebeurt.
  const gelezen = koppen.map((kop, i) => (i === koppen.length - 1 ? { ...kop, soort: 'half' } : kop));
  const [goed] = bepaalDuren(kaal, raster, schaal, [gelezen]);
  assert.deepEqual([goed.at(-1).soort, goed.at(-1).duur], ['heel', 1920]);
  assert.deepEqual([goed.at(-2).soort, goed.at(-2).duur], ['half', 1440], 'met stok en punt blijft het een halve');
  // Een zwarte kop op een lege plek heeft geen stok: dan zegt een ontbrekende stok niets.
  const [vaag] = bepaalDuren(kaal, raster, schaal, [[{ ...koppen[0], x: 1000 }, ...gelezen]]);
  assert.deepEqual([vaag.at(-1).soort, vaag.at(-1).duur], ['half', 960]);
});

// Bij het weghalen van de notenbalklijnen blijft er soms een gaatje in de stok, vlak boven de kop.
test('duren: een gaatje in de stok vlak boven de kop wordt overbrugd', () => {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const lijn0 = verwacht.balken[0].lijnen[0].a;
  const yOp = (stap) => Math.round(lijn0 + (stap * ia) / 2);
  const zet = (x, y) => { beeld.pixels[Math.round(y) * beeld.breedte + Math.round(x)] = 0; };
  const t = sjabloon('kop-zwart', ia);
  const eind = yOp(7) - Math.round(ia * 3.5);
  const stokken = [300, 380].map((ax) => {
    for (let y = 0; y < t.hoogte; y += 1) for (let x = 0; x < t.breedte; x += 1) if (t.pixels[y * t.breedte + x]) zet(ax - t.ankerX + x, yOp(7) - t.ankerY + y);
    const stokX = ax + t.breedte - 2;
    for (let y = yOp(7) - 2; y >= eind; y -= 1) if (y > yOp(7) - 13 || y < yOp(7) - 18) for (const x of [0, 1]) zet(stokX + x, y);
    return stokX;
  });
  for (let x = stokken[0]; x <= stokken[1]; x += 1) for (let y = eind; y <= eind + 8; y += 1) zet(x, y);
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  const kaal = verwijderLijnen(zw, raster, schaal);
  const [noten] = bepaalDuren(kaal, raster, schaal, zoekNootkoppen(kaal, raster, schaal));
  assert.deepEqual(noten.map((noot) => noot.duur), [240, 240]);
});
