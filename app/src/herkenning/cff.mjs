// Een CFF-lettertype (Type1C, CIDFontType0C, of de 'CFF '-tabel van OpenType) uit een pdf: de Type 2-tekenopdrachten per glyf als
// pad (zie truetype.mjs), en de weg van naam, code of CID naar een glyf.
import { CFF_NAMEN, STANDAARD } from './tekencodes.mjs';

function leesIndex(d, p) {
  const n = (d[p] << 8) | d[p + 1];
  if (!n) return { items: [], eind: p + 2 };
  const maat = d[p + 2];
  const plek = (i) => {
    let v = 0;
    for (let k = 0; k < maat; k += 1) v = v * 256 + d[p + 3 + i * maat + k];
    return v;
  };
  const basis = p + 3 + (n + 1) * maat - 1;
  const items = [];
  for (let i = 0; i < n; i += 1) items.push(d.subarray(basis + plek(i), basis + plek(i + 1)));
  return { items, eind: basis + plek(n) };
}

// Een DICT: sleutel (12 x wordt 1200 + x) naar de getallen ervoor.
function leesDict(d) {
  const uit = new Map();
  let getallen = [];
  for (let i = 0; i < d.length;) {
    const b = d[i];
    if (b >= 32 && b <= 246) { getallen.push(b - 139); i += 1; } else if (b >= 247 && b <= 250) { getallen.push((b - 247) * 256 + d[i + 1] + 108); i += 2; } else if (b >= 251 && b <= 254) { getallen.push(-(b - 251) * 256 - d[i + 1] - 108); i += 2; } else if (b === 28) { getallen.push(((d[i + 1] << 24) | (d[i + 2] << 16)) >> 16); i += 3; } else if (b === 29) { getallen.push((d[i + 1] << 24) | (d[i + 2] << 16) | (d[i + 3] << 8) | d[i + 4]); i += 5; } else if (b === 30) {
      let tekst = '';
      i += 1;
      const tekens = '0123456789.EE -';
      for (let klaar = false; !klaar && i < d.length; i += 1) {
        for (const h of [d[i] >> 4, d[i] & 15]) {
          if (h === 15) { klaar = true; break; }
          tekst += h === 12 ? 'E-' : tekens[h];
        }
      }
      getallen.push(Number(tekst));
    } else {
      if (b === 12) { uit.set(1200 + d[i + 1], getallen); i += 2; } else { uit.set(b, getallen); i += 1; }
      getallen = [];
    }
  }
  return uit;
}

const voorspanning = (subs) => (subs.length < 1240 ? 107 : subs.length < 33900 ? 1131 : 32768);

// Voert een Type 2-charstring uit.
function voerUit(code, globaal, lokaal) {
  const uit = [];
  const stapel = [];
  const geheugen = [];
  let x = 0;
  let y = 0;
  let stammen = 0;
  let breedteGezien = false;
  let klaar = false;
  let stappen = 0;
  const naar = (dx, dy) => { x += dx; y += dy; uit.push([0, x, y]); };
  const lijn = (dx, dy) => { x += dx; y += dy; uit.push([1, x, y]); };
  const bocht = (a, b, c, d, e, f) => {
    const x1 = x + a;
    const y1 = y + b;
    const x2 = x1 + c;
    const y2 = y1 + d;
    x = x2 + e;
    y = y2 + f;
    uit.push([2, x1, y1, x2, y2, x, y]);
  };
  const hints = () => { stammen += stapel.length >> 1; stapel.length = 0; breedteGezien = true; };
  // Het eerste tekencommando kan de breedte van de glyf als extra getal hebben.
  const breedteWeg = (meer) => { if (!breedteGezien && meer) stapel.shift(); breedteGezien = true; };
  const loop = (s, diepte) => {
    for (let i = 0; i < s.length && !klaar && diepte < 12;) {
      stappen += 1;
      if (stappen > 200000) return;
      const b = s[i];
      i += 1;
      if (b === 28) { stapel.push(((s[i] << 24) | (s[i + 1] << 16)) >> 16); i += 2; continue; }
      if (b >= 32) {
        if (b <= 246) stapel.push(b - 139);
        else if (b <= 250) { stapel.push((b - 247) * 256 + s[i] + 108); i += 1; } else if (b <= 254) { stapel.push(-(b - 251) * 256 - s[i] - 108); i += 1; } else { stapel.push(((s[i] << 24) | (s[i + 1] << 16) | (s[i + 2] << 8) | s[i + 3]) / 65536); i += 4; }
        continue;
      }
      if (b === 1 || b === 3 || b === 18 || b === 23) hints();
      else if (b === 19 || b === 20) { hints(); i += (stammen + 7) >> 3; } else if (b === 21) { breedteWeg(stapel.length > 2); naar(stapel[0], stapel[1]); stapel.length = 0; } else if (b === 22) { breedteWeg(stapel.length > 1); naar(stapel[0], 0); stapel.length = 0; } else if (b === 4) { breedteWeg(stapel.length > 1); naar(0, stapel[0]); stapel.length = 0; } else if (b === 5) {
        for (let k = 0; k + 1 < stapel.length; k += 2) lijn(stapel[k], stapel[k + 1]);
        stapel.length = 0;
      } else if (b === 6 || b === 7) {
        for (let k = 0; k < stapel.length; k += 1) if ((k % 2 === 0) === (b === 6)) lijn(stapel[k], 0); else lijn(0, stapel[k]);
        stapel.length = 0;
      } else if (b === 8 || b === 24 || b === 25) {
        let k = 0;
        if (b === 25) for (; k + 7 < stapel.length; k += 2) lijn(stapel[k], stapel[k + 1]);
        for (; k + 5 < stapel.length; k += 6) bocht(...stapel.slice(k, k + 6));
        if (b === 24) lijn(stapel[k], stapel[k + 1]);
        stapel.length = 0;
      } else if (b === 26 || b === 27) {
        let k = 0;
        let extra = stapel.length % 4 ? stapel[k++] : 0;
        for (; k + 3 < stapel.length; k += 4) {
          if (b === 26) bocht(extra, stapel[k], stapel[k + 1], stapel[k + 2], 0, stapel[k + 3]);
          else bocht(stapel[k], extra, stapel[k + 1], stapel[k + 2], stapel[k + 3], 0);
          extra = 0;
        }
        stapel.length = 0;
      } else if (b === 30 || b === 31) {
        let liggend = b === 31;
        for (let k = 0; k + 3 < stapel.length; k += 4) {
          const [a, c, d, e] = stapel.slice(k, k + 4);
          const slot = stapel.length - k === 5 ? stapel[k + 4] : 0;
          if (liggend) bocht(a, 0, c, d, slot, e); else bocht(0, a, c, d, e, slot);
          liggend = !liggend;
        }
        stapel.length = 0;
      } else if (b === 10 || b === 29) {
        const subs = b === 10 ? lokaal : globaal;
        const sub = subs[stapel.pop() + voorspanning(subs)];
        if (sub) loop(sub, diepte + 1);
      } else if (b === 11) return;
      else if (b === 14) {
        breedteWeg(stapel.length === 1 || stapel.length === 5);
        klaar = true;
      } else if (b === 12) {
        const c = s[i];
        i += 1;
        const [p, q] = stapel.slice(-2);
        if (c === 34) {
          const [a, c2, d, e, f, g, h] = stapel;
          bocht(a, 0, c2, d, e, 0);
          bocht(f, 0, g, -d, h, 0);
          stapel.length = 0;
        } else if (c === 35) {
          bocht(...stapel.slice(0, 6));
          bocht(...stapel.slice(6, 12));
          stapel.length = 0;
        } else if (c === 36) {
          const [a, c2, d, e, f, g, h, j, k] = stapel;
          bocht(a, c2, d, e, f, 0);
          bocht(g, 0, h, j, k, -(c2 + e + j));
          stapel.length = 0;
        } else if (c === 37) {
          const s2 = stapel;
          const dx = s2[0] + s2[2] + s2[4] + s2[6] + s2[8];
          const dy = s2[1] + s2[3] + s2[5] + s2[7] + s2[9];
          bocht(...s2.slice(0, 6));
          if (Math.abs(dx) > Math.abs(dy)) bocht(s2[6], s2[7], s2[8], s2[9], s2[10], -dy); else bocht(s2[6], s2[7], s2[8], s2[9], -dx, s2[10]);
          stapel.length = 0;
        } else if (c === 12) { stapel.length -= 2; stapel.push(p / q); } else if (c === 10) { stapel.length -= 2; stapel.push(p + q); } else if (c === 11) { stapel.length -= 2; stapel.push(p - q); } else if (c === 24) { stapel.length -= 2; stapel.push(p * q); } else if (c === 20) { geheugen[q] = p; stapel.length -= 2; } else if (c === 21) stapel.push(geheugen[stapel.pop()] ?? 0);
        else stapel.length = 0;
      } else stapel.length = 0;
    }
  };
  loop(code, 0);
  return uit;
}

export function leesCff(data) {
  const namen = leesIndex(data, data[2]);
  const tops = leesIndex(data, namen.eind);
  const teksten = leesIndex(data, tops.eind);
  const globaal = leesIndex(data, teksten.eind).items;
  const top = leesDict(tops.items[0]);
  const tekst = (sid) => (sid < 391 ? CFF_NAMEN[sid] : String.fromCharCode(...(teksten.items[sid - 391] ?? [])));
  const glyfen = leesIndex(data, top.get(17)[0]).items;
  const isCid = top.has(1230);

  const lokaleSubs = (dict) => {
    const [maat, begin] = dict.get(18) ?? [0, 0];
    if (!maat) return [];
    const prive = leesDict(data.subarray(begin, begin + maat));
    return prive.has(19) ? leesIndex(data, begin + prive.get(19)[0]).items : [];
  };

  // charset: glyfnummer naar SID (of CID).
  const sids = [0];
  const charset = top.get(15)?.[0] ?? 0;
  if (charset > 2) {
    const formaat = data[charset];
    let p = charset + 1;
    while (sids.length < glyfen.length && p < data.length) {
      const sid = (data[p] << 8) | data[p + 1];
      p += 2;
      if (formaat === 0) { sids.push(sid); continue; }
      let rest = data[p];
      p += 1;
      if (formaat === 2) { rest = (rest << 8) | data[p]; p += 1; }
      for (let i = 0; i <= rest && sids.length < glyfen.length; i += 1) sids.push(sid + i);
    }
  } else for (let i = 1; i < glyfen.length; i += 1) sids.push(i);
  const gidVanSid = new Map(sids.map((sid, gid) => [sid, gid]));
  let opNaam = null;
  const gidVanNaam = (naam) => {
    if (!opNaam) opNaam = new Map(sids.map((sid, gid) => [tekst(sid), gid]));
    return opNaam.get(naam) ?? 0;
  };

  // De eigen codering van het lettertype: code naar glyfnummer.
  const codering = new Map();
  const plek = top.get(16)?.[0] ?? 0;
  if (!isCid) {
    if (plek > 1) {
      const formaat = data[plek];
      let p = plek + 2;
      if ((formaat & 127) === 0) for (let i = 0; i < data[plek + 1]; i += 1, p += 1) codering.set(data[p], i + 1);
      else {
        let gid = 1;
        for (let i = 0; i < data[plek + 1]; i += 1, p += 2) for (let k = 0; k <= data[p + 1]; k += 1, gid += 1) codering.set(data[p] + k, gid);
      }
      if (formaat & 128) for (let i = 0, n = data[p]; i < n; i += 1) codering.set(data[p + 1 + 3 * i], gidVanSid.get((data[p + 2 + 3 * i] << 8) | data[p + 3 + 3 * i]) ?? 0);
    } else {
      for (const [code, naam] of STANDAARD) if (gidVanNaam(naam)) codering.set(code, gidVanNaam(naam));
    }
  }

  // CID-lettertypen: elke glyf hoort via FDSelect bij een eigen deel met eigen subroutines en soms een eigen matrix.
  let delen = null;
  let deelVan = () => 0;
  if (isCid && top.has(1236)) {
    delen = leesIndex(data, top.get(1236)[0]).items.map((item) => {
      const dict = leesDict(item);
      return { subs: lokaleSubs(dict), matrix: dict.get(1207) ?? null };
    });
    const begin = top.get(1237)?.[0];
    if (begin != null && data[begin] === 0) deelVan = (gid) => data[begin + 1 + gid];
    else if (begin != null) {
      const n = (data[begin + 1] << 8) | data[begin + 2];
      deelVan = (gid) => {
        for (let i = n - 1; i >= 0; i -= 1) if (gid >= ((data[begin + 3 + 3 * i] << 8) | data[begin + 4 + 3 * i])) return data[begin + 5 + 3 * i];
        return 0;
      };
    }
  }
  const eigenSubs = delen ? [] : lokaleSubs(top);
  const matrix = top.get(1207) ?? null;

  return {
    aantal: glyfen.length,
    isCid,
    // De matrix van het lettertype naar tekstruimte (bij CID met een matrix per deel worden die samen genomen).
    matrix(gid) {
      const deel = delen?.[deelVan(gid)]?.matrix;
      if (deel && matrix) return [deel[0] * matrix[0], 0, 0, deel[3] * matrix[3], 0, 0];
      return deel ?? matrix ?? [0.001, 0, 0, 0.001, 0, 0];
    },
    pad(gid) {
      const code = glyfen[gid];
      return code ? voerUit(code, globaal, delen ? delen[deelVan(gid)]?.subs ?? [] : eigenSubs) : [];
    },
    gidVanNaam,
    gidVanCode: (code) => codering.get(code) ?? 0,
    gidVanCid: (cid) => (isCid ? gidVanSid.get(cid) ?? 0 : cid),
  };
}
