import test from 'node:test';
import assert from 'node:assert/strict';
import { zwartWit } from '../src/herkenning/beeld.mjs';
import { meetSchaal } from '../src/herkenning/schaal.mjs';
import { vindBalken } from '../src/herkenning/raster.mjs';
import { verwijderLijnen } from '../src/herkenning/vormen.mjs';
import { zoekNootkoppen } from '../src/herkenning/koppen.mjs';
import { sjabloon, SJABLOONNAMEN } from '../src/herkenning/sjablonen.mjs';
import { maakBlad } from './hulp/blad.mjs';

// Een blad met twee balken zonder eigen koppen, waarop we koppen uit het lettertype stempelen op bekende plekken.
function bladMetKoppen(koppen, { extra = () => {} } = {}) {
  const lijnafstand = 20;
  const { beeld, verwacht } = maakBlad({ balken: 2, koppen: false, maatstrepen: false, lijnafstand });
  const stempel = (naam, ax, ay) => {
    const t = sjabloon(naam, lijnafstand);
    for (let y = 0; y < t.hoogte; y += 1) {
      for (let x = 0; x < t.breedte; x += 1) {
        if (t.pixels[y * t.breedte + x]) beeld.pixels[(ay - t.ankerY + y) * beeld.breedte + (ax - t.ankerX + x)] = 0;
      }
    }
  };
  for (const kop of koppen) {
    const balk = verwacht.balken[kop.balk];
    const y = Math.round(balk.lijnen[0].a + (kop.stap * lijnafstand) / 2);
    stempel(`kop-${kop.soort}`, kop.x, y);
    // Hulplijnen voor koppen buiten de balk.
    for (let lijn = kop.stap <= -2 ? -2 : 10; kop.stap <= -2 ? lijn >= kop.stap : lijn <= kop.stap; lijn += kop.stap <= -2 ? -2 : 2) {
      if (kop.stap > -2 && kop.stap < 10) break;
      const yl = Math.round(balk.lijnen[0].a + (lijn * lijnafstand) / 2);
      for (let x = kop.x - 8; x <= kop.x + 36; x += 1) { beeld.pixels[yl * beeld.breedte + x] = 0; beeld.pixels[(yl + 1) * beeld.breedte + x] = 0; }
    }
  }
  extra({ beeld, verwacht, stempel, lijnafstand });
  return { beeld, verwacht };
}

function zoek(beeld) {
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  return zoekNootkoppen(verwijderLijnen(zw, raster, schaal), raster, schaal);
}

test('de sjablonen uit Bravura zijn er en schalen mee met de lijnafstand', () => {
  for (const naam of ['kop-zwart', 'kop-half', 'kop-heel', 'rust-kwart', 'sleutel-g', 'kruis', 'mol']) assert.ok(SJABLOONNAMEN.includes(naam), naam);
  const klein = sjabloon('kop-zwart', 12);
  const groot = sjabloon('kop-zwart', 24);
  assert.ok(Math.abs(groot.breedte - 2 * klein.breedte) <= 1);
  assert.ok(Math.abs(groot.hoogte / 24 - 1) < 0.1, 'een zwarte kop is ongeveer een lijnafstand hoog');
  assert.equal(sjabloon('kop-half', 20).binnen.some((waarde) => waarde === 1), true, 'een halve kop heeft een gat');
});

test('nootkoppen op lijnen, tussenruimtes en hulplijnen, met de juiste soort en stap', () => {
  const koppen = [
    { balk: 0, x: 200, stap: 8, soort: 'zwart' }, { balk: 0, x: 300, stap: 5, soort: 'zwart' }, { balk: 0, x: 400, stap: 0, soort: 'half' },
    { balk: 0, x: 500, stap: 3, soort: 'heel' }, { balk: 0, x: 600, stap: -3, soort: 'zwart' }, { balk: 0, x: 700, stap: 11, soort: 'half' },
    { balk: 1, x: 250, stap: 4, soort: 'zwart' }, { balk: 1, x: 350, stap: 7, soort: 'heel' }, { balk: 1, x: 450, stap: 1, soort: 'zwart' },
  ];
  const gevonden = zoek(bladMetKoppen(koppen).beeld);
  for (const balk of [0, 1]) {
    const juist = koppen.filter((kop) => kop.balk === balk);
    assert.deepEqual(gevonden[balk].map((kop) => [kop.stap, kop.soort]), juist.map((kop) => [kop.stap, kop.soort]));
    gevonden[balk].forEach((kop, i) => assert.ok(Math.abs(kop.x - (juist[i].x + sjabloon(`kop-${juist[i].soort}`, 20).breedte / 2)) <= 2, `x ${kop.x}`));
  }
});

test('de krul van een vioolsleutel aan het begin en een kadertje ver boven de balk zijn geen koppen', () => {
  const { beeld } = bladMetKoppen([{ balk: 0, x: 400, stap: 4, soort: 'zwart' }], {
    extra: ({ verwacht, stempel }) => {
      const balk = verwacht.balken[0];
      stempel('sleutel-g', 105, Math.round(balk.lijnen[0].a + 3 * 20));
      // Een kadertje met een rondje erin, drie lijnafstanden boven de balk, zonder hulplijnen.
      stempel('kop-heel', 600, Math.round(balk.lijnen[0].a - 4 * 20));
    },
  });
  const gevonden = zoek(beeld);
  assert.deepEqual(gevonden[0].map((kop) => [kop.stap, kop.soort]), [[4, 'zwart']]);
});

// Een open kop met een dunne rand (zoals in veel gravures en op een lichte scan), schuin, tussen twee lijnen: de boven- en
// onderrand vallen op de lijnen en verdwijnen met het weghalen van de lijnen.
function dunneOpenKop(beeld, cx, cy, lijnafstand, binnen = 0.75) {
  const a = lijnafstand * 0.62;
  const b = lijnafstand * 0.47;
  const hoek = (-30 * Math.PI) / 180;
  for (let y = Math.floor(cy - lijnafstand); y <= cy + lijnafstand; y += 1) {
    for (let x = Math.floor(cx - lijnafstand); x <= cx + lijnafstand; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const u = (dx * Math.cos(hoek) + dy * Math.sin(hoek)) / a;
      const v = (-dx * Math.sin(hoek) + dy * Math.cos(hoek)) / b;
      const r = Math.sqrt(u * u + v * v);
      if (r <= 1 && r >= binnen) beeld.pixels[y * beeld.breedte + x] = 0;
    }
  }
}

function zoekMetLijnen(beeld) {
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  return zoekNootkoppen(verwijderLijnen(zw, raster, schaal), raster, schaal, { zw });
}

test('een halve kop met een dunne rand tussen twee lijnen wordt gevonden; een haardunne ring, een mol en een herstellingsteken niet', () => {
  const { beeld } = bladMetKoppen([{ balk: 0, x: 200, stap: 4, soort: 'zwart' }], {
    extra: ({ beeld: blad, verwacht, stempel, lijnafstand }) => {
      const balk = verwacht.balken[0];
      const y = (stap) => Math.round(balk.lijnen[0].a + (stap * lijnafstand) / 2);
      dunneOpenKop(blad, 400, y(5), lijnafstand);
      dunneOpenKop(blad, 500, y(3), lijnafstand);
      stempel('mol', 600, y(5));
      stempel('herstel', 700, y(3));
      // Een haardunne ring (zoals het rondje van een mol op een scan): de buitenrand past, het gewone sjabloon niet genoeg.
      dunneOpenKop(blad, 800, y(5), lijnafstand, 0.86);
    },
  });
  const gevonden = zoekMetLijnen(beeld);
  assert.deepEqual(gevonden[0].map((kop) => [kop.stap, kop.soort]), [[4, 'zwart'], [5, 'half'], [3, 'half']]);
});

test('met het beeld met lijnen vinden we dezelfde koppen uit het lettertype als zonder', () => {
  const koppen = [
    { balk: 0, x: 200, stap: 8, soort: 'zwart' }, { balk: 0, x: 300, stap: 5, soort: 'half' }, { balk: 0, x: 400, stap: 0, soort: 'half' },
    { balk: 0, x: 500, stap: 3, soort: 'heel' }, { balk: 0, x: 600, stap: 4, soort: 'half' }, { balk: 1, x: 350, stap: 7, soort: 'heel' },
  ];
  const { beeld } = bladMetKoppen(koppen);
  const metLijnen = zoekMetLijnen(beeld);
  for (const balk of [0, 1]) assert.deepEqual(metLijnen[balk].map((kop) => [kop.stap, kop.soort]), koppen.filter((kop) => kop.balk === balk).map((kop) => [kop.stap, kop.soort]));
});

test('een halve kop een paar pixels onder zijn plek op de balk wordt gevonden, op de goede stap', () => {
  const { beeld, verwacht } = bladMetKoppen([], {
    extra: ({ beeld: blad, verwacht, lijnafstand }) => {
      const balk = verwacht.balken[0];
      const y = (stap) => Math.round(balk.lijnen[0].a + (stap * lijnafstand) / 2);
      dunneOpenKop(blad, 400, y(5) + 4, lijnafstand);
      dunneOpenKop(blad, 500, y(4) - 2, lijnafstand);
    },
  });
  const gevonden = zoekMetLijnen(beeld)[0];
  assert.deepEqual(gevonden.map((kop) => [kop.stap, kop.soort]), [[5, 'half'], [4, 'half']]);
  // De kop staat op de hoogte waar hij echt staat (voor de stok en de punt), niet op de plek van de stap.
  const a = verwacht.balken[0].lijnen[0].a;
  assert.ok(Math.abs(gevonden[0].y - (Math.round(a + 50) + 4)) <= 1, `y ${gevonden[0].y}`);
  assert.ok(Math.abs(gevonden[1].y - (Math.round(a + 40) - 2)) <= 1, `y ${gevonden[1].y}`);
});

// Blokjes van een oude meermaatsrust (gevuld, smaller dan een kop, met rechte kanten op de lijnen) zijn geen zwarte koppen; een
// zwarte kop op dezelfde plek wel.
test('een blokje van twee of vier maten rust is geen zwarte kop', () => {
  const { beeld } = bladMetKoppen([{ balk: 0, x: 500, stap: 3, soort: 'zwart' }], {
    extra: ({ beeld: blad, verwacht, lijnafstand }) => {
      const balk = verwacht.balken[0];
      const y = (stap) => Math.round(balk.lijnen[0].a + (stap * lijnafstand) / 2);
      const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let yy = y0; yy <= y1; yy += 1) blad.pixels[yy * blad.breedte + x] = 0; };
      vlak(300, 317, y(2), y(4)); // twee maten
      vlak(400, 417, y(2), y(6)); // vier maten
    },
  });
  const gevonden = zoek(beeld);
  assert.deepEqual(gevonden[0].map((kop) => [kop.stap, kop.soort]), [[3, 'zwart']]);
});

// Waardestrepen zijn net zo zwart als een kop. Een zwarte strook die veel verder doorloopt dan een of twee koppen is een streep,
// recht of schuin; twee koppen naast elkaar (een seconde) blijven koppen.
test('in een waardestreep zit geen zwarte kop; twee koppen naast elkaar wel', () => {
  const { beeld } = bladMetKoppen([], {
    extra: ({ beeld: blad, verwacht, stempel, lijnafstand }) => {
      const balk = verwacht.balken[0];
      const y = (stap) => Math.round(balk.lijnen[0].a + (stap * lijnafstand) / 2);
      const vlak = (x0, x1, y0, y1) => { for (let x = x0; x <= x1; x += 1) for (let yy = y0; yy <= y1; yy += 1) blad.pixels[yy * blad.breedte + x] = 0; };
      // Een rechte en een schuine dubbele streep van vijf lijnafstanden (half zo dik als de lijnafstand), met een stok aan beide kanten.
      for (const [x0, helling, top] of [[200, 0, y(1) - 2], [400, 0.15, y(1) - 6]]) {
        for (let x = x0; x <= x0 + 100; x += 1) {
          const t = Math.round(top + helling * (x - x0));
          vlak(x, x, t, t + 9);
          vlak(x, x, t + 13, t + 22);
        }
        vlak(x0, x0 + 1, top, y(9));
        vlak(x0 + 99, x0 + 100, top + Math.round(helling * 100), y(9));
      }
      const breed = sjabloon('kop-zwart', lijnafstand).breedte;
      stempel('kop-zwart', 700, y(5));
      stempel('kop-zwart', 700 + breed - 1, y(4));
    },
  });
  const gevonden = zoekMetLijnen(beeld)[0];
  assert.deepEqual(gevonden.filter((kop) => kop.x < 600), [], 'niets in de strepen');
  assert.deepEqual(gevonden.filter((kop) => kop.x > 600).map((kop) => [kop.stap, kop.soort]), [[5, 'zwart'], [4, 'zwart']]);
});

// Een smalle open kop op de middelste lijn: te veel van de rand verdwijnt met de lijn voor een
// gewone treffer. Met een stok eraan en wit binnen de rand telt hij toch.
function kopOpLijn(metStok) {
  const { beeld } = bladMetKoppen([], {
    extra: ({ beeld: blad, verwacht, lijnafstand }) => {
      const cy = Math.round(verwacht.balken[0].lijnen[0].a + 2 * lijnafstand);
      const hoek = (-40 * Math.PI) / 180;
      let rechts = 400;
      for (let dy = -lijnafstand; dy <= lijnafstand; dy += 1) {
        for (let dx = -lijnafstand; dx <= lijnafstand; dx += 1) {
          const u = (dx * Math.cos(hoek) + dy * Math.sin(hoek)) / (0.6 * lijnafstand);
          const v = (-dx * Math.sin(hoek) + dy * Math.cos(hoek)) / (0.43 * lijnafstand);
          const r = Math.sqrt(u * u + v * v);
          if (r > 1 || r < 0.7) continue;
          blad.pixels[(cy + dy) * blad.breedte + 400 + dx] = 0;
          if (dy === -3) rechts = Math.max(rechts, 400 + dx);
        }
      }
      if (!metStok) return;
      for (let x = rechts - 1; x < rechts + 2; x += 1) {
        for (let y = cy - 70; y <= cy - 2; y += 1) blad.pixels[y * blad.breedte + x] = 0;
      }
    },
  });
  return zoekMetLijnen(beeld)[0];
}

test('een halve kop op een lijn telt mee als er een stok aan zit', () => {
  assert.deepEqual(kopOpLijn(true).map((k) => [k.stap, k.soort]), [[4, 'half']]);
  assert.deepEqual(kopOpLijn(false), []);
});

test('een halve "kop" aan de stok van een zwarte kop (het haakje van een vlag) telt niet', () => {
  const blad = (metStok, lager = 3) => bladMetKoppen([{ balk: 0, x: 200, stap: 2, soort: 'zwart' }], {
    extra: ({ beeld, verwacht, stempel, lijnafstand }) => {
      const y = Math.round(verwacht.balken[0].lijnen[0].a + lijnafstand);
      // De "kop" staat een paar lijnafstanden lager, met zijn linkerrand op de plek van de stok.
      stempel('kop-half', 200, y + lager * lijnafstand);
      if (!metStok) return;
      for (let yy = y; yy <= y + lager * lijnafstand; yy += 1) {
        for (let x = 200; x < 202; x += 1) beeld.pixels[yy * beeld.breedte + x] = 0;
      }
    },
  });
  const soorten = (b) => zoekMetLijnen(b.beeld)[0].map((k) => k.soort);
  assert.deepEqual(soorten(blad(false)), ['zwart', 'half']);
  assert.deepEqual(soorten(blad(true)), ['zwart']);
  // Een korte vlag begint al anderhalve lijnafstand onder de kop.
  assert.deepEqual(soorten(blad(true, 1.5)), ['zwart']);
});

// Een korrelige zwarte kop (grijs gedrukt, veel witte pikkels) komt net niet bij de drempel; met een rechte stok telt hij toch.
function korreligeKop(beeld, t, links, y) {
  for (let dy = -t.ankerY; dy < t.hoogte - t.ankerY; dy += 1) {
    for (let x = links; x < links + t.breedte; x += 1) {
      const midden = Math.abs(dy) <= 2 && Math.abs(x - links - t.breedte / 2) <= 3;
      if (!midden && (x * 7 + (y + dy) * 3) % 9 < 2) beeld.pixels[(y + dy) * beeld.breedte + x] = 255;
    }
  }
}

// Zo'n kop op stap 5, met een "stok" rechts omhoog: helling 0 is recht (anders schuin), dik is de breedte in pixels.
const korrelBlad = ({ helling = 0, dik = 2, extra = () => {} }) => bladMetKoppen([{ balk: 0, x: 200, stap: 5, soort: 'zwart' }], {
  extra: ({ beeld, verwacht, lijnafstand }) => {
    const y = Math.round(verwacht.balken[0].lijnen[0].a + 2.5 * lijnafstand);
    const t = sjabloon('kop-zwart', lijnafstand);
    korreligeKop(beeld, t, 200, y);
    if (helling !== null) {
      for (let d = 2; d <= 3.5 * lijnafstand; d += 1) {
        const x = 200 + t.breedte - 2 - Math.round(helling * d);
        for (let w = 0; w < dik; w += 1) beeld.pixels[(y - d) * beeld.breedte + x + w] = 0;
      }
    }
    extra({ beeld, t, y });
  },
});
const soortenOp = (blad) => zoekMetLijnen(blad.beeld)[0].map((k) => k.soort);

// Een schuine lijn (de staart van een achtste rust onder zijn bolletje) is geen stok.
test('een korrelige zwarte kop telt mee met een rechte stok, niet zonder stok of met een schuine', () => {
  assert.deepEqual(soortenOp(korrelBlad({})), ['zwart']);
  assert.deepEqual(soortenOp(korrelBlad({ helling: null })), []);
  assert.deepEqual(soortenOp(korrelBlad({ helling: -0.3 })), []);
});

test('zo\'n kop telt niet met een dikke "stok" (het lijf van een kwartrust)', () => {
  assert.deepEqual(soortenOp(korrelBlad({ dik: 12 })), []);
});

// Een waardestreep langs een notenbalklijn gaat met die lijn weg: hij staat dan alleen nog in het beeld met lijnen.
test('zo\'n kop aan het einde van een dikke streep is geen kop', () => {
  const zonder = zwartWit(korrelBlad({}).beeld);
  const met = zwartWit(korrelBlad({ extra: ({ beeld, y }) => {
    for (let yy = y - 4; yy <= y + 4; yy += 1) for (let x = 208; x < 290; x += 1) beeld.pixels[yy * beeld.breedte + x] = 0;
  } }).beeld);
  const schaal = meetSchaal(zonder);
  const raster = vindBalken(zonder, schaal);
  const koppen = (zw) => zoekNootkoppen(verwijderLijnen(zonder, raster, schaal), raster, schaal, { zw })[0];
  assert.equal(koppen(zonder).length, 1);
  assert.deepEqual(koppen(met), []);
});

test('zo\'n kop een halve plek naast een gewone kop is dezelfde kop', () => {
  const blad = korrelBlad({ extra: ({ beeld, t, y }) => {
    // Een gave kop schuin erboven, een halve plek hoger.
    for (let dy = -t.ankerY; dy < t.hoogte - t.ankerY; dy += 1) {
      for (let x = 0; x < t.breedte; x += 1) if (t.pixels[(dy + t.ankerY) * t.breedte + x]) beeld.pixels[(y + dy - 10) * beeld.breedte + 200 + 15 + x] = 0;
    }
  } });
  assert.equal(soortenOp(blad).length, 1);
});

test('een halve "kop" met een schuine staart eronder (het bolletje van een achtste rust) telt niet', () => {
  const blad = (metStaart) => bladMetKoppen([], {
    extra: ({ beeld, verwacht, stempel, lijnafstand }) => {
      const y = Math.round(verwacht.balken[0].lijnen[0].a + 1.5 * lijnafstand);
      stempel('kop-half', 300, y);
      if (!metStaart) return;
      // Van de rechterrand schuin naar links omlaag.
      const rechts = 300 + sjabloon('kop-half', lijnafstand).breedte - 2;
      for (let d = 0; d <= 2 * lijnafstand; d += 1) {
        for (let x = 0; x < 3; x += 1) beeld.pixels[(y + d) * beeld.breedte + rechts - Math.round(d * 0.4) + x - 2] = 0;
      }
    },
  });
  const soorten = (b) => zoekMetLijnen(b.beeld)[0].map((k) => k.soort);
  assert.deepEqual(soorten(blad(false)), ['half']);
  assert.deepEqual(soorten(blad(true)), []);
});

// Onder de balk hoort een hulplijn aan beide kanten uit te steken. Bij de tweede p van pp steekt er alleen links iets uit (de
// eerste p); een zwarte kop blijft met een scheve of korte hulplijn wel tellen.
test('een open kop met een streep aan maar een kant onder de balk telt niet', () => {
  const blad = (soort, rechts) => bladMetKoppen([], {
    extra: ({ beeld, verwacht, stempel, lijnafstand }) => {
      const y = Math.round(verwacht.balken[0].lijnen[0].a + 5 * lijnafstand);
      stempel(`kop-${soort}`, 300, y);
      const breed = sjabloon(`kop-${soort}`, lijnafstand).breedte;
      for (let x = 286; x <= 300 + breed + rechts; x += 1) { beeld.pixels[y * beeld.breedte + x] = 0; beeld.pixels[(y + 1) * beeld.breedte + x] = 0; }
    },
  });
  const soorten = (b) => zoekMetLijnen(b.beeld)[0].map((k) => k.soort);
  assert.deepEqual(soorten(blad('half', 8)), ['half']);
  assert.deepEqual(soorten(blad('half', -3)), []);
  assert.deepEqual(soorten(blad('zwart', -3)), ['zwart']);
});

// Een zwart vlak (schuin met helling) voor waardestrepen en gaatjes.
const vul = (beeld, x0, x1, boven, dik, helling = 0, kleur = 0) => {
  for (let x = x0; x <= x1; x += 1) {
    const t = Math.round(boven + helling * (x - x0));
    for (let y = t; y < t + dik; y += 1) beeld.pixels[y * beeld.breedte + x] = kleur;
  }
};

test('in het einde van een schuine dikke waardestreep en in een kort streepje van een zestiende zit geen kop', () => {
  const blad = (extra) => bladMetKoppen([], { extra: (alles) => extra(alles.beeld, Math.round(alles.verwacht.balken[0].lijnen[0].a)) });
  // Een dubbele streep die tot een dik schuin vlak is dichtgelopen, tussen twee stokken onder de balk.
  const streep = blad((beeld, a) => {
    vul(beeld, 300, 350, a + 88, 22, 0.15);
    vul(beeld, 300, 301, a + 20, 72);
    vul(beeld, 349, 350, a + 20, 80);
  });
  assert.deepEqual(soortenOp(streep), []);
  // Een kort streepje aan de stok, boven de lange streep.
  const stompje = blad((beeld, a) => {
    vul(beeld, 374, 399, a + 63, 15, 0.1);
    vul(beeld, 398, 400, a - 10, 110);
    vul(beeld, 300, 460, a + 90, 11, 0.1);
  });
  assert.deepEqual(soortenOp(stompje), []);
});

test('het wit tussen twee schuine waardestrepen is geen gaatje van een halve noot', () => {
  // [helling, dikte van een streep, wit ertussen, lengte, hoogte onder de balk]
  for (const [helling, dik, wit, lang, onder] of [[0.2, 9, 3, 60, 64], [0.2, 11, 5, 40, 64], [0.2, 9, 5, 50, 64]]) {
    const { beeld } = bladMetKoppen([], { extra: ({ beeld, verwacht }) => {
      const a = Math.round(verwacht.balken[0].lijnen[0].a);
      vul(beeld, 300, 300 + lang, a + onder, dik, helling);
      vul(beeld, 300, 300 + lang, a + onder + dik + wit, dik, helling);
      const eind = onder + 10 + dik * 2 + wit;
      vul(beeld, 300, 301, a - 10, eind);
      vul(beeld, 299 + lang, 300 + lang, a - 10, eind + Math.round(helling * lang));
    } });
    const zw = zwartWit(beeld);
    const schaal = meetSchaal(zw);
    const raster = vindBalken(zw, schaal);
    assert.deepEqual(zoekNootkoppen(verwijderLijnen(zw, raster, schaal), raster, schaal, { zw }).flat(), []);
  }
});

test('een tweede kop op dezelfde plek, een halve kop opzij en minder dan een stap hoger, is dezelfde kop', () => {
  const blad = bladMetKoppen([{ balk: 0, x: 200, stap: 5, soort: 'zwart' }], {
    extra: ({ beeld, verwacht, stempel, lijnafstand }) => {
      const y = Math.round(verwacht.balken[0].lijnen[0].a + 2.5 * lijnafstand);
      stempel('kop-zwart', 213, y - 10);
    },
  });
  assert.equal(soortenOp(blad).length, 1);
});

// Een dikke, schuine ovaal (handschriftletter) met een lange stok, op stap 5 bij x=400; 'bij' tekent er iets naast of onder.
function schuineHalve(bij = () => {}, stap = 5) {
  const { beeld } = bladMetKoppen([{ balk: 0, x: 200, stap: 4, soort: 'zwart' }], {
    extra: ({ beeld: blad, verwacht, lijnafstand: l }) => {
      const cx = stap === 5 ? 400 : 320;
      const cy = Math.round(verwacht.balken[0].lijnen[0].a + (stap / 2) * l);
      const hoek = (-45 * Math.PI) / 180;
      for (let y = cy - l; y <= cy + l; y += 1) {
        for (let x = cx - l; x <= cx + l; x += 1) {
          const u = (x - cx) * Math.cos(hoek) + (y - cy) * Math.sin(hoek);
          const v = -(x - cx) * Math.sin(hoek) + (y - cy) * Math.cos(hoek);
          if (Math.hypot(u / (0.8 * l), v / (0.52 * l)) <= 1 && Math.hypot(u / (0.56 * l), v / (0.338 * l)) >= 1) blad.pixels[y * blad.breedte + x] = 0;
        }
      }
      const rechts = Math.floor(cx + Math.hypot(0.8 * Math.cos(hoek), 0.52 * Math.sin(hoek)) * l);
      const zwart = (x1, x2, y1, y2) => { for (let y = Math.round(y1); y <= y2; y += 1) for (let x = x1; x <= x2; x += 1) blad.pixels[y * blad.breedte + x] = 0; };
      if (stap === 5) zwart(rechts - 2, rechts, cy - 3.5 * l, cy);
      bij({ zwart, cx, cy, rechts, l });
    },
  });
  return zoekMetLijnen(beeld)[0].map((kop) => [kop.stap, kop.soort]);
}

test('een halve kop met een dikke, schuine rand die alleen op de buitenrand past, telt mee als er een stok aan zit', () => {
  assert.deepEqual(schuineHalve(), [[4, 'zwart'], [5, 'half']]);
});

test('zo\'n ovaal is geen kop als de lijn naast de kop boven en onder doorloopt of als er het onderste cijfer van de maatsoort onder staat', () => {
  assert.ok(schuineHalve(({ zwart, cx, cy, rechts, l }) => zwart(2 * cx - rechts, 2 * cx - rechts + 2, cy - 1.1 * l, cy + 1.1 * l)).every(([, soort]) => soort !== 'half'));
  assert.ok(schuineHalve(({ zwart, cx, cy, l }) => zwart(cx - Math.round(l / 2), cx + Math.round(l / 2), cy + 1.5 * l, cy + 2.5 * l)).every(([, soort]) => soort !== 'half'));
});

test('een lijn van de bovenste tot de onderste balklijn is een maatstreep en geen stok omlaag', () => {
  const stokTot = (einde) => schuineHalve(({ zwart, cx, cy, rechts, l }) => zwart(2 * cx - rechts, 2 * cx - rechts + 2, cy - 0.5 * l, cy + einde * l), 1);
  assert.ok(stokTot(3).some(([, soort]) => soort === 'half'));
  assert.ok(stokTot(3.5).every(([, soort]) => soort !== 'half'));
});

// Een hele noot uit het lettertype, in de breedte samengedrukt (zo tekenen sommige lettertypen hem).
function smalleHele(beeld, x0, y0, lijnafstand, deel) {
  const t = sjabloon('kop-heel', lijnafstand);
  const breed = Math.round(t.breedte * deel);
  for (let y = 0; y < t.hoogte; y += 1) {
    for (let x = 0; x < breed; x += 1) {
      if (t.pixels[y * t.breedte + Math.round((x * (t.breedte - 1)) / (breed - 1))]) beeld.pixels[(y0 - t.ankerY + y) * beeld.breedte + x0 + x] = 0;
    }
  }
}

test('een smalle hele noot wordt gevonden; niet met zwart ver eronder (een cijfer) of op de vier hoeken (wit tussen strepen)', () => {
  const vlak = (beeld, cx, cy, half) => {
    for (let y = cy - half; y <= cy + half; y += 1) for (let x = cx - half; x <= cx + half; x += 1) beeld.pixels[y * beeld.breedte + x] = 0;
  };
  const { beeld } = bladMetKoppen([], {
    extra: ({ beeld: blad, verwacht, lijnafstand }) => {
      const balk = verwacht.balken[0];
      const y = Math.round(balk.lijnen[0].a + (3 * lijnafstand) / 2);
      const breed = Math.round(sjabloon('kop-heel', lijnafstand).breedte * 0.85);
      for (const x of [300, 500, 700]) smalleHele(blad, x, y, lijnafstand, 0.85);
      vlak(blad, 500 + Math.round(breed / 2), y + 25, 9);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) vlak(blad, 700 + Math.round(breed / 2) + sx * 15, y + sy * 11, 4);
    },
  });
  const gevonden = zoekMetLijnen(beeld)[0];
  assert.deepEqual(gevonden.map((kop) => [kop.stap, kop.soort]), [[3, 'heel']]);
  assert.ok(Math.abs(gevonden[0].x - 315) <= 4, `x ${gevonden[0].x}`);
});

// Een met de hand gestoken halve noot: een grote, schuine, dunne ring, met of zonder stok omlaag.
function handHalve(metStok) {
  const { beeld } = bladMetKoppen([], {
    extra: ({ beeld: blad, verwacht, lijnafstand: l }) => {
      const cx = 400;
      const cy = Math.round(verwacht.balken[0].lijnen[0].a + 1.5 * l);
      const [a, b, hoek] = [0.78 * l, 0.65 * l, (-40 * Math.PI) / 180];
      for (let y = cy - l; y <= cy + l; y += 1) {
        for (let x = cx - l; x <= cx + l; x += 1) {
          const u = (x - cx) * Math.cos(hoek) + (y - cy) * Math.sin(hoek);
          const v = -(x - cx) * Math.sin(hoek) + (y - cy) * Math.cos(hoek);
          const r = (u / a) ** 2 + (v / b) ** 2;
          if (r <= 1 && r > 0.7 ** 2) blad.pixels[y * blad.breedte + x] = 0;
        }
      }
      const links = Math.round(cx - Math.hypot(a * Math.cos(hoek), b * Math.sin(hoek)));
      if (metStok) for (let y = cy; y <= cy + 3.3 * l; y += 1) for (let x = links; x < links + 3; x += 1) blad.pixels[y * blad.breedte + x] = 0;
    },
  });
  return zoekMetLijnen(beeld)[0].map((kop) => [kop.stap, kop.soort]);
}

test('een grote, met de hand gestoken halve kop wordt gevonden als er een stok aan zit', () => {
  assert.deepEqual(handHalve(true), [[3, 'half']]);
  assert.deepEqual(handHalve(false), []);
});
