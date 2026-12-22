// Vectoren naar grijze pixels, zonder canvas (draait ook in een Web Worker en in Node): vlakken vullen met gladde randen (per
// pixel het deel dat bedekt is) en lijnen met dikte, uiteinden, hoeken en streepjes omzetten naar vlakken. Een ring is een platte
// lijst [x0, y0, x1, y1, ...] in pixels (y naar beneden).

export function maakBlad(breedte, hoogte) {
  return { breedte, hoogte, pixels: new Uint8Array(breedte * hoogte).fill(255) };
}

export const heleKader = (blad) => ({ x0: 0, y0: 0, x1: blad.breedte, y1: blad.hoogte, masker: null });

// Het aantal rechte stukjes voor een Bézier (formule van Wang), met hooguit `marge` pixels afwijking.
function stappen(x0, y0, x1, y1, x2, y2, x3, y3, marge) {
  const afwijking = Math.max(Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2), Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3));
  return Math.min(200, Math.max(1, Math.ceil(Math.sqrt((0.75 * afwijking) / marge)) || 1));
}

// Zet de punten van een Bézier (zonder het beginpunt) achter uit.
export function voegBocht(uit, x0, y0, x1, y1, x2, y2, x3, y3, marge = 0.1) {
  const n = stappen(x0, y0, x1, y1, x2, y2, x3, y3, marge);
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const s = 1 - t;
    const a = s * s * s;
    const b = 3 * s * s * t;
    const c = 3 * s * t * t;
    const d = t * t * t;
    uit.push(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3);
  }
}

// De buffer voor de dekking; groeit mee en staat na elk gebruik weer op nul.
let buffer = new Float32Array(1 << 16);

// Eén rand (lokale coördinaten, al binnen 0..w) optellen: per cel de verandering van het bedekte oppervlak (met teken).
function rand(a, breed, h, x0, y0, x1, y1) {
  if (Math.abs(y0 - y1) < 1e-9) return;
  let richting = 1;
  if (y0 > y1) {
    let t = x0; x0 = x1; x1 = t;
    t = y0; y0 = y1; y1 = t;
    richting = -1;
  }
  const helling = (x1 - x0) / (y1 - y0);
  let x = x0;
  const tot = Math.min(h, Math.ceil(y1));
  for (let y = Math.floor(y0); y < tot; y += 1) {
    const rij = y * breed;
    const dy = Math.min(y + 1, y1) - Math.max(y, y0);
    const volgende = x + helling * dy;
    const d = dy * richting;
    const links = Math.min(x, volgende);
    const rechts = Math.max(x, volgende);
    const links0 = Math.floor(links);
    const i0 = rij + Math.max(0, links0);
    const rechts1 = Math.ceil(rechts);
    if (rechts1 <= links0 + 1) {
      const midden = 0.5 * (x + volgende) - links0;
      a[i0] += d - d * midden;
      a[i0 + 1] += d * midden;
    } else {
      const s = 1 / (rechts - links);
      const f0 = links - links0;
      const eerste = 0.5 * s * (1 - f0) * (1 - f0);
      const f1 = rechts - rechts1 + 1;
      const laatste = 0.5 * s * f1 * f1;
      a[i0] += d * eerste;
      if (rechts1 === links0 + 2) {
        a[i0 + 1] += d * (1 - eerste - laatste);
      } else {
        const tweede = s * (1.5 - f0);
        a[i0 + 1] += d * (tweede - eerste);
        for (let xi = links0 + 2; xi < rechts1 - 1; xi += 1) a[rij + xi] += d * s;
        const voorlaatste = tweede + (rechts1 - links0 - 3) * s;
        a[rij + rechts1 - 1] += d * (1 - voorlaatste - laatste);
      }
      a[rij + rechts1] += d * laatste;
    }
    x = volgende;
  }
}

// Een rand afknippen op het vak: boven en onder weg, links en rechts naar de kant geschoven (dat telt nog mee voor de dekking).
function knipRand(a, breed, w, h, x0, y0, x1, y1) {
  if ((y0 <= 0 && y1 <= 0) || (y0 >= h && y1 >= h)) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (dy === 0) return;
  const delen = [0, 1];
  for (const t of [-y0 / dy, (h - y0) / dy, dx ? -x0 / dx : -1, dx ? (w - x0) / dx : -1]) if (t > 0 && t < 1) delen.push(t);
  delen.sort((p, q) => p - q);
  for (let i = 1; i < delen.length; i += 1) {
    const t0 = delen[i - 1];
    const t1 = delen[i];
    const my = y0 + dy * (t0 + t1) * 0.5;
    if (my < 0 || my > h) continue;
    const klem = (v, max) => (v < 0 ? 0 : v > max ? max : v);
    rand(a, breed, h, klem(x0 + dx * t0, w), klem(y0 + dy * t0, h), klem(x0 + dx * t1, w), klem(y0 + dy * t1, h));
  }
}

// Loopt de dekking (0 tot 1) van de ringen binnen het kader af: per bedekte pixel terug(index op het blad, dekking).
export function dekking(blad, ringen, kader, evenOneven, terug) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of ringen) {
    for (let i = 0; i + 1 < ring.length; i += 2) {
      if (ring[i] < minX) minX = ring[i];
      if (ring[i] > maxX) maxX = ring[i];
      if (ring[i + 1] < minY) minY = ring[i + 1];
      if (ring[i + 1] > maxY) maxY = ring[i + 1];
    }
  }
  const x0 = Math.max(kader.x0, Math.floor(minX));
  const y0 = Math.max(kader.y0, Math.floor(minY));
  const x1 = Math.min(kader.x1, Math.ceil(maxX));
  const y1 = Math.min(kader.y1, Math.ceil(maxY));
  const w = x1 - x0;
  const h = y1 - y0;
  if (!(w > 0 && h > 0)) return;
  const breed = w + 2;
  if (buffer.length < breed * h + 2) buffer = new Float32Array(breed * h + 2);
  const a = buffer;
  for (const ring of ringen) {
    const n = ring.length;
    if (n < 6) continue;
    let px = ring[n - 2] - x0;
    let py = ring[n - 1] - y0;
    for (let i = 0; i < n; i += 2) {
      const qx = ring[i] - x0;
      const qy = ring[i + 1] - y0;
      knipRand(a, breed, w, h, px, py, qx, qy);
      px = qx;
      py = qy;
    }
  }
  const { masker } = kader;
  for (let y = 0; y < h; y += 1) {
    let som = 0;
    const rij = y * breed;
    let plek = (y0 + y) * blad.breedte + x0;
    for (let x = 0; x < w; x += 1, plek += 1) {
      som += a[rij + x];
      let c = Math.abs(som);
      if (evenOneven) {
        c %= 2;
        if (c > 1) c = 2 - c;
      } else if (c > 1) c = 1;
      if (c < 0.002) continue;
      if (masker) c *= masker[plek] / 255;
      terug(plek, c);
    }
    a.fill(0, rij, rij + breed);
  }
}

// Ringen vullen met een grijstint (0 zwart, 255 wit) en een doorzichtigheid.
export function vul(blad, ringen, { grijs = 0, alfa = 1, evenOneven = false, kader = heleKader(blad) } = {}) {
  const { pixels } = blad;
  dekking(blad, ringen, kader, evenOneven, (i, c) => {
    pixels[i] = Math.round(pixels[i] + (grijs - pixels[i]) * c * alfa);
  });
}

// Is dit één rechte rechthoek langs de assen? Dan de hoeken [x0, y0, x1, y1].
function alsRechthoek(ringen) {
  if (ringen.length !== 1) return null;
  const r = ringen[0];
  const n = r.length >= 10 && Math.abs(r[0] - r.at(-2)) < 1e-6 && Math.abs(r[1] - r.at(-1)) < 1e-6 ? r.length - 2 : r.length;
  if (n !== 8) return null;
  for (let i = 0; i < 8; i += 2) {
    if (Math.abs(r[i] - r[(i + 2) % 8]) > 1e-3 && Math.abs(r[i + 1] - r[(i + 3) % 8]) > 1e-3) return null;
  }
  const xs = [r[0], r[2], r[4], r[6]];
  const ys = [r[1], r[3], r[5], r[7]];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// Het kader verkleinen tot binnen de ringen (W n). Een rechthoek wordt een kleiner vak; een andere vorm een masker.
export function knip(blad, kader, ringen, evenOneven = false) {
  const rechthoek = alsRechthoek(ringen);
  if (rechthoek) {
    const [a, b, c, d] = rechthoek;
    const x0 = Math.max(kader.x0, Math.floor(a + 0.001));
    const y0 = Math.max(kader.y0, Math.floor(b + 0.001));
    return { x0, y0, x1: Math.max(x0, Math.min(kader.x1, Math.ceil(c - 0.001))), y1: Math.max(y0, Math.min(kader.y1, Math.ceil(d - 0.001))), masker: kader.masker };
  }
  const masker = new Uint8Array(blad.breedte * blad.hoogte);
  // Het oude masker zit al in de dekking (kader.masker).
  dekking(blad, ringen, kader, evenOneven, (i, c) => { masker[i] = Math.round(255 * c); });
  return { x0: kader.x0, y0: kader.y0, x1: kader.x1, y1: kader.y1, masker };
}

// ---- lijnen ----

// Een veelhoek altijd in dezelfde draairichting, zodat overlappende stukken van een lijn elkaar niet opheffen.
function voegRing(uit, ring) {
  let opp = 0;
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length;
    opp += ring[i] * ring[j + 1] - ring[j] * ring[i + 1];
  }
  if (opp > 0) {
    const om = [];
    for (let i = ring.length - 2; i >= 0; i -= 2) om.push(ring[i], ring[i + 1]);
    uit.push(om);
  } else uit.push(ring);
}

function rondje(uit, x, y, straal, marge) {
  const n = Math.min(64, Math.max(8, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - marge / Math.max(straal, marge))))));
  const ring = [];
  for (let i = 0; i < n; i += 1) ring.push(x + straal * Math.cos((2 * Math.PI * i) / n), y + straal * Math.sin((2 * Math.PI * i) / n));
  voegRing(uit, ring);
}

// Een pad in streepjes knippen (PDF: afwisselend lengte aan en uit, met een beginfase).
function streepjes({ punten, dicht }, streep, fase) {
  const totaal = streep.reduce((s, v) => s + v, 0);
  if (!(totaal > 0) || streep.some((v) => v < 0)) return [{ punten, dicht }];
  const patroon = streep.length % 2 ? [...streep, ...streep] : streep;
  let index = 0;
  let over = ((fase % (totaal * (streep.length % 2 ? 2 : 1))) + totaal * 2) % (totaal * (streep.length % 2 ? 2 : 1));
  while (over >= patroon[index] && patroon[index] >= 0) {
    over -= patroon[index];
    index = (index + 1) % patroon.length;
  }
  let rest = patroon[index] - over;
  const uit = [];
  const alle = dicht ? [...punten, punten[0], punten[1]] : punten;
  let stuk = index % 2 ? null : [alle[0], alle[1]];
  for (let i = 2; i < alle.length; i += 2) {
    let [x, y] = [alle[i - 2], alle[i - 1]];
    let lengte = Math.hypot(alle[i] - x, alle[i + 1] - y);
    while (lengte > rest && uit.length < 20000) {
      const t = rest / lengte;
      x += (alle[i] - x) * t;
      y += (alle[i + 1] - y) * t;
      lengte -= rest;
      if (stuk) {
        stuk.push(x, y);
        uit.push({ punten: stuk, dicht: false });
        stuk = null;
      } else stuk = [x, y];
      index = (index + 1) % patroon.length;
      rest = patroon[index];
    }
    rest -= lengte;
    if (stuk) stuk.push(alle[i], alle[i + 1]);
  }
  if (stuk && stuk.length >= 4) uit.push({ punten: stuk, dicht: false });
  return uit;
}

// De vlakken van een getrokken lijn. paden: [{ punten: [x, y, ...], dicht }]; uiteinde 0 stomp, 1 rond, 2 vierkant;
// hoek 0 verstek, 1 rond, 2 afgeschuind.
export function streekRingen(paden, { dikte = 1, uiteinde = 0, hoek = 0, verstek = 10, streep = [], fase = 0, marge = 0.1 } = {}) {
  const half = dikte / 2;
  const uit = [];
  const stukken = streep.length ? paden.flatMap((pad) => streepjes(pad, streep, fase)) : paden;
  for (const pad of stukken) {
    const p = [pad.punten[0], pad.punten[1]];
    for (let i = 2; i < pad.punten.length; i += 2) {
      if (Math.hypot(pad.punten[i] - p.at(-2), pad.punten[i + 1] - p.at(-1)) > 1e-7) p.push(pad.punten[i], pad.punten[i + 1]);
    }
    if (pad.dicht && p.length > 4 && Math.hypot(p[0] - p.at(-2), p[1] - p.at(-1)) <= 1e-7) p.length -= 2;
    const n = p.length / 2;
    if (n < 2) {
      // Een punt (lengte nul) is alleen te zien met een rond uiteinde.
      if (uiteinde === 1 && pad.punten.length >= 4) rondje(uit, p[0], p[1], half, marge);
      continue;
    }
    const dicht = pad.dicht && n > 2;
    const segmenten = dicht ? n : n - 1;
    const richting = [];
    for (let i = 0; i < segmenten; i += 1) {
      const j = (i + 1) % n;
      const dx = p[2 * j] - p[2 * i];
      const dy = p[2 * j + 1] - p[2 * i + 1];
      const lengte = Math.hypot(dx, dy);
      const ux = dx / lengte;
      const uy = dy / lengte;
      richting.push([ux, uy]);
      const voor = uiteinde === 2 && !dicht && i === 0 ? half : 0;
      const na = uiteinde === 2 && !dicht && i === segmenten - 1 ? half : 0;
      const ax = p[2 * i] - ux * voor;
      const ay = p[2 * i + 1] - uy * voor;
      const bx = p[2 * j] + ux * na;
      const by = p[2 * j + 1] + uy * na;
      const nx = -uy * half;
      const ny = ux * half;
      voegRing(uit, [ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny]);
    }
    for (let i = dicht ? 0 : 1; i < (dicht ? n : n - 1); i += 1) {
      const [ax, ay] = richting[(i - 1 + segmenten) % segmenten];
      const [bx, by] = richting[i % segmenten];
      const cos = ax * bx + ay * by;
      if (cos > 0.995) continue;
      const x = p[2 * i];
      const y = p[2 * i + 1];
      if (hoek === 1) { rondje(uit, x, y, half, marge); continue; }
      const kant = ax * by - ay * bx > 0 ? -1 : 1;
      const x1 = x - ay * half * kant;
      const y1 = y + ax * half * kant;
      const x2 = x - by * half * kant;
      const y2 = y + bx * half * kant;
      if (hoek === 0 && 1 + cos > 1e-6 && Math.sqrt(2 / (1 + cos)) <= verstek) {
        const mx = x + ((-ay - by) * half * kant) / (1 + cos);
        const my = y + ((ax + bx) * half * kant) / (1 + cos);
        voegRing(uit, [x, y, x1, y1, mx, my, x2, y2]);
      } else voegRing(uit, [x, y, x1, y1, x2, y2]);
    }
    if (!dicht && uiteinde === 1) {
      rondje(uit, p[0], p[1], half, marge);
      rondje(uit, p[2 * n - 2], p[2 * n - 1], half, marge);
    }
  }
  return uit;
}
