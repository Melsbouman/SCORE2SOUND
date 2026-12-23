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
const SLEUTEL_X = 110;
const sleutelG = sjabloon('sleutel-g', ia);
// De rechterkant van de vioolsleutel: daar meten we de voortekening vanaf.
const sleutelRechts = SLEUTEL_X - sleutelG.ankerX + sleutelG.breedte - 1;

// Eén balk met een vioolsleutel; `vul` zet er tekens achter. `teken` zet een sjabloon met zijn linkerkant op `links`, met zijn
// anker op balkstap `stap`, desgewenst uitgerekt of verkleind.
function lees(vul) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const zet = (x, py) => { beeld.pixels[py * beeld.breedte + x] = 0; };
  const teken = (naam, links, stap, { breed = 1, hoog = 1 } = {}) => {
    const t = sjabloon(naam, ia);
    const boven = y(stap) - Math.round(t.ankerY * hoog);
    for (let j = 0; j < Math.round(t.hoogte * hoog); j += 1) {
      for (let i = 0; i < Math.round(t.breedte * breed); i += 1) {
        if (t.pixels[Math.min(t.hoogte - 1, Math.floor(j / hoog)) * t.breedte + Math.min(t.breedte - 1, Math.floor(i / breed))]) zet(links + i, boven + j);
      }
    }
  };
  teken('sleutel-g', SLEUTEL_X - sleutelG.ankerX, 6);
  vul({ teken, zet, y });
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  return leesBalkkoppen(verwijderLijnen(zw, raster, schaal), raster, schaal, { zw })[0];
}

const stappen = (kop) => kop.voortekening.tekens.map((t) => t.stap);

test('voortekening: een kruis dat net onder de sleutel begint telt mee', () => {
  const kop = lees(({ teken }) => {
    teken('kruis', sleutelRechts - 2, 0);
    teken('kruis', sleutelRechts + 22, 3);
  });
  assert.deepEqual(stappen(kop), [0, 3]);
});

test('voortekening: in een ruim gezette regel mag het eerste teken verder van de sleutel staan', () => {
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + Math.round(ia * 2.5), 0));
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: ver van de sleutel telt het kleine kruis van een voorslag niet', () => {
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + Math.round(ia * 2.5), 0, { breed: 0.7, hoog: 0.65 }));
  assert.deepEqual(stappen(kop), []);
});

test('voortekening: ver van de sleutel is een mol vlak voor een noot een voorteken van die noot', () => {
  const t = sjabloon('mol', ia);
  const links = sleutelRechts + Math.round(ia * 2.5);
  const kop = lees(({ teken, zet, y }) => {
    teken('mol', links, 4);
    const xm = links + t.breedte + Math.round(ia * 1.2);
    for (let j = -10; j <= 10; j += 1) {
      for (let i = -13; i <= 13; i += 1) if ((i / 13) ** 2 + (j / 10) ** 2 <= 1) zet(xm + i, y(4) + j);
    }
  });
  assert.deepEqual(stappen(kop), []);
});

test('voortekening: ver van de sleutel is een mol vlak voor een stok die onder de balk uitsteekt een voorteken', () => {
  const t = sjabloon('mol', ia);
  const links = sleutelRechts + Math.round(ia * 1.8);
  const kop = lees(({ teken, zet, y }) => {
    teken('mol', links, 4);
    const xs = links + t.breedte + Math.round(ia * 0.8);
    for (let x = xs; x <= xs + 3; x += 1) for (let yy = y(3); yy <= y(11); yy += 1) zet(x, yy);
  });
  assert.deepEqual(stappen(kop), []);
});

test('voortekening: een breed en hoog kruis van een scan is ook een kruis', () => {
  const t = sjabloon('kruis', ia);
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + 12, 0, { breed: (ia * 1.45) / t.breedte, hoog: (ia * 3.5) / t.hoogte }));
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: een los stukje van de sleutel staat het eerste teken niet in de weg', () => {
  const kop = lees(({ teken, zet, y }) => {
    for (let j = 0; j < 8; j += 1) for (let i = 0; i < 5; i += 1) zet(sleutelRechts - 3 + i, y(4) - 4 + j);
    teken('kruis', sleutelRechts + 24, 0);
  });
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: een mol die bijna even veel op een herstellingsteken lijkt, blijft een mol', () => {
  const h = sjabloon('herstel', ia);
  // Een herstellingsteken met een ingekorte rechterstok: zo ziet een smalle of dichtgelopen mol op een scan eruit.
  const kop = lees(({ zet, y }) => {
    for (let j = 0; j < h.hoogte; j += 1) {
      for (let i = 0; i < h.breedte; i += 1) {
        if (j > h.hoogte * 0.82 && i > h.breedte * 0.5) continue;
        if (h.pixels[j * h.breedte + i]) zet(sleutelRechts + 12 + i, y(4) - h.ankerY + j);
      }
    }
  });
  assert.deepEqual(stappen(kop), [4]);
  assert.equal(kop.voortekening.aantal, -1);
});

test('voortekening: het hoge brede kruis van een oude druk telt mee', () => {
  const t = sjabloon('kruis', ia);
  const kop = lees(({ teken }) => teken('kruis', sleutelRechts + 12, 0, { breed: (ia * 1.55) / t.breedte, hoog: (ia * 4.4) / t.hoogte }));
  assert.deepEqual(stappen(kop), [0]);
});

test('voortekening: iets hoogs dat geen duidelijk kruis is telt niet', () => {
  const t = sjabloon('mol', ia);
  const kop = lees(({ teken }) => teken('mol', sleutelRechts + 12, 4, { hoog: (ia * 4.2) / t.hoogte }));
  assert.deepEqual(stappen(kop), []);
});

test('voortekening: de bovenste helft van een maatsoort is geen kruis', () => {
  const t = sjabloon('kruis', ia);
  const kop = lees(({ teken, zet, y }) => {
    [0, 3, -1].forEach((stap, k) => teken('kruis', sleutelRechts + 8 + k * 24, stap));
    const x = sleutelRechts + 88;
    teken('kruis', x, 2, { hoog: (ia * 2.1) / t.hoogte });
    for (let py = y(4) + 3; py <= y(8); py += 1) for (let i = 0; i < t.breedte; i += 1) zet(x + i, py);
  });
  assert.deepEqual(stappen(kop), [0, 3, -1]);
});

// In oude drukken staat de eerste mol soms een stap te laag.
test('voortekening: een eerste teken dat een stap scheef staat telt mee als het tweede er goed achter staat', () => {
  const kop = lees(({ teken }) => {
    teken('mol', sleutelRechts + 12, 5);
    teken('mol', sleutelRechts + 32, 1);
  });
  assert.equal(kop.voortekening.aantal, -2);
});

test('voortekening: een los teken dat een stap scheef staat telt niet', () => {
  const kop = lees(({ teken }) => teken('mol', sleutelRechts + 12, 5));
  assert.equal(kop.voortekening.aantal, 0);
});

// Een balk met eigen inhoud (zonder de vaste vioolsleutel).
function leesBalk(vul, strepen = []) {
  const { beeld, verwacht } = maakBlad({ balken: 1, koppen: false, maatstrepen: false, lijnafstand: ia });
  const zet = (x, py) => { beeld.pixels[py * beeld.breedte + x] = 0; };
  const y = (stap) => Math.round(verwacht.balken[0].lijnen[0].a + (stap * ia) / 2);
  const stempel = (naam, ax, stap, { breed = 1, hoog = 1, vet = 0 } = {}) => {
    const t = sjabloon(naam, ia);
    for (let j = 0; j < Math.round(t.hoogte * hoog); j += 1) {
      for (let i = 0; i < Math.round(t.breedte * breed); i += 1) {
        if (!t.pixels[Math.min(t.hoogte - 1, Math.floor(j / hoog)) * t.breedte + Math.min(t.breedte - 1, Math.floor(i / breed))]) continue;
        for (let d = 0; d <= vet; d += 1) zet(ax - t.ankerX + i + d, y(stap) - t.ankerY + j);
      }
    }
  };
  vul({ stempel, zet, y });
  const zw = zwartWit(beeld);
  const schaal = meetSchaal(zw);
  const raster = vindBalken(zw, schaal);
  return leesBalkkoppen(verwijderLijnen(zw, raster, schaal), raster, schaal, { zw, strepen: [strepen] })[0];
}

test('voortekening: twee mollen vooraan op een regel zonder sleutel zijn geen C-sleutel', () => {
  const kop = leesBalk(({ stempel }) => {
    stempel('mol', 115, 4);
    stempel('mol', 127, 1);
  });
  assert.equal(kop.sleutel, null);
});

// Na een dubbele of enkele streep een maatsoort met een platte, brede 3: te onzeker voor de strenge drempels.
const wisselNa = (soort, teller, opties) => leesBalk(({ stempel, zet, y }) => {
  stempel('sleutel-g', 110, 6);
  for (let py = y(0); py <= y(8); py += 1) for (const x of [500, 501, 508, 509]) zet(x, py);
  teller({ stempel, zet, y });
  stempel('cijfer-4', 535, 6, opties);
}, [{ links: 500, rechts: 509, soort }]).wissels;

test('maatsoort: na een dubbele streep gelden de gewone drempels', () => {
  const plat = ({ stempel }) => stempel('cijfer-3', 535, 2, { breed: 1.3, hoog: 0.85 });
  assert.ok(wisselNa('dubbel', plat)[0]?.maatsoortOpties.some((o) => o.teller === 3 && o.noemer === 4));
  assert.deepEqual(wisselNa('enkel', plat), []);
});

test('maatsoort: vette cijfers die op een nootkop lijken tellen als de noemer zeker is', () => {
  const vet = ({ stempel, zet, y }) => {
    stempel('cijfer-3', 535, 2, { breed: 1.4, vet: 1 });
    for (let j = 0; j < 16; j += 1) {
      for (let i = 0; i < 18; i += 1) if (((i - 9) / 9) ** 2 + ((j - 8) / 8) ** 2 <= 1) zet(530 + i, y(2) - 8 + j);
    }
  };
  assert.ok(wisselNa('dubbel', vet, { breed: 1.4, vet: 1 })[0]?.maatsoortOpties.some((o) => o.teller === 3));
});

// Zonder streng komt elk paar vormen erdoor; een alla-breve-teken lijkt ook op twee cijfers.
test('maatsoort: na een dubbele streep geven twee onzekere cijfers geen opties', () => {
  const plat = { breed: 1.3, hoog: 0.85 };
  const kop = leesBalk(({ stempel, zet, y }) => {
    for (let py = y(0); py <= y(8); py += 1) for (const x of [500, 501, 508, 509]) zet(x, py);
    for (const stap of [2, 6]) stempel('cijfer-3', 535, stap, plat);
  }, [{ links: 500, rechts: 509, soort: 'dubbel' }]);
  assert.deepEqual(kop.wissels.flatMap((w) => w.maatsoortOpties ?? []), []);
});
