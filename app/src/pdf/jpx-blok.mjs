// Eén codeblok van JPEG 2000 uitpakken (ISO 15444-1, bijlage D): per bitvlak een ronde langs de buren van wat al betekenis
// heeft, een ronde verfijning en een opruimronde. Alleen de gewone codeerstijl (zonder bypass, reset en dergelijke).
import { maakMq } from './jbig2.mjs';

const BETEKEND = 1;
const BEZOCHT = 2;
const VERFIJND = 4;
const NEGATIEF = 8;
// Contexten: 0 t/m 8 betekenis, 9 t/m 13 teken, 14 t/m 16 verfijning, 17 de rij van vier, 18 gelijke kansen.
const RIJ = 17;
const GELIJK = 18;

// Tabel D.1: de context uit het aantal betekende buren opzij (h), boven en onder (v) en schuin (d), per soort band.
function context(band, h, v, d) {
  if (band === 'HH') {
    if (d >= 3) return 8;
    if (d === 2) return h + v >= 1 ? 7 : 6;
    if (d === 1) return h + v >= 2 ? 5 : h + v === 1 ? 4 : 3;
    return Math.min(h + v, 2);
  }
  const [a, b] = band === 'HL' ? [v, h] : [h, v];
  if (a === 2) return 8;
  if (a === 1) return b >= 1 ? 7 : d >= 1 ? 6 : 5;
  if (b === 2) return 4;
  if (b === 1) return 3;
  return Math.min(d, 2);
}

// Per soort band een tabel op de telling van de buren: h + 3 v + 9 d.
const TABELLEN = Object.fromEntries(['LL', 'HL', 'LH', 'HH'].map((band) => [
  band, Uint8Array.from({ length: 45 }, (_, i) => context(band, i % 3, Math.floor(i / 3) % 3, Math.floor(i / 9))),
]));
// Tabel D.3, op (bijdrage opzij + 1) * 3 + (bijdrage boven en onder + 1): de context en of het teken omgekeerd is.
const TEKEN = [[13, 1], [12, 1], [11, 1], [10, 1], [9, 0], [10, 0], [11, 0], [12, 0], [13, 0]];

// Geeft per monster tweemaal de waarde (met teken), zodat de helft van het laatst gelezen bitvlak erbij past.
export function decodeerBlok(data, breedte, hoogte, soort, vlakken, rondes) {
  const mq = maakMq(data);
  const contexten = new Uint8Array(19);
  contexten[0] = 4 << 1;
  contexten[RIJ] = 3 << 1;
  contexten[GELIJK] = 46 << 1;
  // Een rand van één rondom, dan hoeft geen buur op de grens gecontroleerd te worden.
  const stap = breedte + 2;
  const vlag = new Uint8Array(stap * (hoogte + 2));
  const buren = new Uint8Array(stap * (hoogte + 2));
  const waarde = new Int32Array(breedte * hoogte);
  const tabel = TABELLEN[soort];

  const bijdrage = (p, q) => {
    const een = vlag[p] & BETEKEND ? (vlag[p] & NEGATIEF ? -1 : 1) : 0;
    const twee = vlag[q] & BETEKEND ? (vlag[q] & NEGATIEF ? -1 : 1) : 0;
    return Math.max(-1, Math.min(1, een + twee));
  };
  // Een monster krijgt betekenis: teken lezen en de buren bijtellen.
  const wordtBetekend = (p, i, bit) => {
    const [cx, omgekeerd] = TEKEN[(bijdrage(p - 1, p + 1) + 1) * 3 + bijdrage(p - stap, p + stap) + 1];
    const negatief = mq(contexten, cx) ^ omgekeerd;
    vlag[p] |= negatief ? BETEKEND | NEGATIEF : BETEKEND;
    waarde[i] = 3 << bit;
    buren[p - 1] += 1;
    buren[p + 1] += 1;
    buren[p - stap] += 3;
    buren[p + stap] += 3;
    buren[p - stap - 1] += 9;
    buren[p - stap + 1] += 9;
    buren[p + stap - 1] += 9;
    buren[p + stap + 1] += 9;
  };
  // Alle monsters in de volgorde van de norm: stroken van vier rijen, per kolom van boven naar beneden.
  const langs = (doe) => {
    for (let y0 = 0; y0 < hoogte; y0 += 4) {
      const eind = Math.min(y0 + 4, hoogte);
      for (let x = 0; x < breedte; x += 1) {
        for (let y = y0; y < eind; y += 1) doe((y + 1) * stap + x + 1, y * breedte + x);
      }
    }
  };

  let bit = vlakken - 1;
  let soortRonde = 2;
  for (let ronde = 0; ronde < rondes && bit >= 0; ronde += 1) {
    if (soortRonde === 0) {
      langs((p, i) => {
        if (vlag[p] & BETEKEND || !buren[p]) return;
        if (mq(contexten, tabel[buren[p]])) wordtBetekend(p, i, bit);
        vlag[p] |= BEZOCHT;
      });
    } else if (soortRonde === 1) {
      langs((p, i) => {
        if ((vlag[p] & (BETEKEND | BEZOCHT)) !== BETEKEND) return;
        const cx = vlag[p] & VERFIJND ? 16 : buren[p] ? 15 : 14;
        waarde[i] += mq(contexten, cx) ? 1 << bit : -(1 << bit);
        vlag[p] |= VERFIJND;
      });
    } else {
      for (let y0 = 0; y0 < hoogte; y0 += 4) {
        for (let x = 0; x < breedte; x += 1) {
          let y = y0;
          const p0 = (y0 + 1) * stap + x + 1;
          // Vier lege monsters zonder betekende buren worden samen in één keer gecodeerd.
          const p1 = p0 + stap;
          const p2 = p1 + stap;
          const p3 = p2 + stap;
          if (y0 + 3 < hoogte && !((vlag[p0] | vlag[p1] | vlag[p2] | vlag[p3]) & (BETEKEND | BEZOCHT))
            && !(buren[p0] | buren[p1] | buren[p2] | buren[p3])) {
            if (!mq(contexten, RIJ)) continue;
            const eerste = (mq(contexten, GELIJK) << 1) | mq(contexten, GELIJK);
            y = y0 + eerste;
            wordtBetekend(p0 + eerste * stap, y * breedte + x, bit);
            y += 1;
          }
          for (; y < Math.min(y0 + 4, hoogte); y += 1) {
            const p = (y + 1) * stap + x + 1;
            if (!(vlag[p] & (BETEKEND | BEZOCHT)) && mq(contexten, tabel[buren[p]])) wordtBetekend(p, y * breedte + x, bit);
            vlag[p] &= ~BEZOCHT;
          }
        }
      }
    }
    soortRonde = (soortRonde + 1) % 3;
    if (soortRonde === 0) bit -= 1;
  }
  for (let y = 0; y < hoogte; y += 1) {
    for (let x = 0; x < breedte; x += 1) {
      if (vlag[(y + 1) * stap + x + 1] & NEGATIEF) waarde[y * breedte + x] = -waarde[y * breedte + x];
    }
  }
  return waarde;
}
