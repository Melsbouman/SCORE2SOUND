// De omgekeerde wavelet van JPEG 2000 (ISO 15444-1, bijlage F): 5/3 (verliesvrij, gehele getallen) en 9/7.
const [ALFA, BETA, GAMMA, DELTA, K] = [-1.586134342059924, -0.052980118572961, 0.882911075530934, 0.443506852043971, 1.230174104914001];
const RAND = 4;

// Eén regel terugrekenen. lijn[RAND .. RAND + n) houdt laag en hoog om en om; oneven is 1 als de regel op een oneven plek begint.
function regel(lijn, n, oneven, verliesvrij) {
  if (n === 1) {
    if (oneven) lijn[RAND] = verliesvrij ? Math.trunc(lijn[RAND] / 2) : lijn[RAND] / 2;
    return;
  }
  // Aan beide kanten spiegelen.
  for (let i = 1; i <= RAND; i += 1) {
    const links = i % (2 * n - 2);
    const rechts = (n - 1 + i) % (2 * n - 2);
    lijn[RAND - i] = lijn[RAND + (links < n ? links : 2 * n - 2 - links)];
    lijn[RAND + n - 1 + i] = lijn[RAND + (rechts < n ? rechts : 2 * n - 2 - rechts)];
  }
  const eind = n + 2 * RAND;
  const even = (RAND + oneven) & 1;
  if (verliesvrij) {
    for (let i = even + 2; i < eind - 1; i += 2) lijn[i] -= Math.floor((lijn[i - 1] + lijn[i + 1] + 2) / 4);
    for (let i = 3 - even; i < eind - 2; i += 2) lijn[i] += Math.floor((lijn[i - 1] + lijn[i + 1]) / 2);
    return;
  }
  for (let i = even; i < eind; i += 2) lijn[i] *= K;
  for (let i = 1 - even; i < eind; i += 2) lijn[i] *= 1 / K;
  stap(lijn, eind, DELTA, even);
  stap(lijn, eind, GAMMA, 1 - even);
  stap(lijn, eind, BETA, even);
  stap(lijn, eind, ALFA, 1 - even);
}

function stap(lijn, eind, factor, begin) {
  for (let i = begin || 2; i < eind - 1; i += 2) lijn[i] -= factor * (lijn[i - 1] + lijn[i + 1]);
}

// Zoveel kolommen tegelijk: kolom voor kolom door een breed vlak lopen gebruikt het geheugen slecht.
const BUNDEL = 16;

// Van het vorige niveau (laag) en de drie banden naar het volgende. vak: {x0, y0, x1, y1}; elke band: {x0, y0, x1, y1, data}.
export function golfStap(vak, [ll, hl, lh, hh], verliesvrij) {
  const breedte = vak.x1 - vak.x0;
  const hoogte = vak.y1 - vak.y0;
  const uit = new Float32Array(breedte * hoogte);
  for (const [band, xo, yo] of [[ll, 0, 0], [hl, 1, 0], [lh, 0, 1], [hh, 1, 1]]) {
    const w = band.x1 - band.x0;
    for (let y = band.y0; y < band.y1; y += 1) {
      const naar = (2 * y + yo - vak.y0) * breedte + 2 * band.x0 + xo - vak.x0;
      const van = (y - band.y0) * w;
      for (let x = 0; x < w; x += 1) uit[naar + 2 * x] = band.data[van + x];
    }
  }
  const lijn = new Float64Array(breedte + 2 * RAND);
  for (let y = 0; y < hoogte; y += 1) {
    const rij = uit.subarray(y * breedte, (y + 1) * breedte);
    lijn.set(rij, RAND);
    regel(lijn, breedte, vak.x0 & 1, verliesvrij);
    for (let x = 0; x < breedte; x += 1) rij[x] = lijn[RAND + x];
  }
  const kolommen = Array.from({ length: BUNDEL }, () => new Float64Array(hoogte + 2 * RAND));
  for (let x0 = 0; x0 < breedte; x0 += BUNDEL) {
    const aantal = Math.min(BUNDEL, breedte - x0);
    for (let y = 0; y < hoogte; y += 1) {
      for (let k = 0; k < aantal; k += 1) kolommen[k][RAND + y] = uit[y * breedte + x0 + k];
    }
    for (let k = 0; k < aantal; k += 1) regel(kolommen[k], hoogte, vak.y0 & 1, verliesvrij);
    for (let y = 0; y < hoogte; y += 1) {
      for (let k = 0; k < aantal; k += 1) uit[y * breedte + x0 + k] = kolommen[k][RAND + y];
    }
  }
  return uit;
}
