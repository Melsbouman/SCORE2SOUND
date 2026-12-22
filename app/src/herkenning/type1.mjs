// Een Type 1-lettertype (FontFile) uit een pdf: de versleutelde tekenopdrachten per glyfnaam als pad (zie truetype.mjs).
import { naarTekst } from '../pdf/lezer.mjs';
import { STANDAARD } from './tekencodes.mjs';

function ontsleutel(data, sleutel, sla) {
  let r = sleutel;
  const uit = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 1) {
    const c = data[i];
    uit[i] = c ^ (r >> 8);
    r = ((c + r) * 52845 + 22719) & 0xffff;
  }
  return uit.subarray(sla);
}

export function leesType1(data) {
  const tekst = naarTekst(data);
  const eexec = tekst.indexOf('eexec');
  if (eexec < 0) throw new Error('geen Type 1');
  const open = tekst.slice(0, eexec);
  let begin = eexec + 5;
  while (' \r\n\t'.includes(tekst[begin])) begin += 1;
  let geheim = data.subarray(begin);
  if (/^[0-9A-Fa-f\s]{4}/.test(tekst.slice(begin, begin + 4))) {
    const hex = tekst.slice(begin).replace(/[^0-9A-Fa-f]/g, '');
    geheim = Uint8Array.from({ length: hex.length >> 1 }, (_, i) => Number.parseInt(hex.slice(2 * i, 2 * i + 2), 16));
  }
  const binnen = ontsleutel(geheim, 55665, 4);
  const t = naarTekst(binnen);
  const lenIV = Number(t.match(/\/lenIV\s+(-?\d+)/)?.[1] ?? 4);
  const code = (start, lengte) => {
    const deel = binnen.subarray(start, start + lengte);
    return lenIV < 0 ? deel : ontsleutel(deel, 4330, lenIV);
  };
  // Na elke "n RD" (of "-|") volgt één spatie en dan n bytes.
  const stukken = (patroon, van) => {
    const uit = [];
    patroon.lastIndex = van;
    let m;
    while ((m = patroon.exec(t))) {
      const start = m.index + m[0].length;
      uit.push([m[1], code(start, Number(m[2]))]);
      patroon.lastIndex = start + Number(m[2]);
    }
    return uit;
  };
  const plekTekens = t.indexOf('/CharStrings');
  const subrs = [];
  for (const [nummer, deel] of stukken(/dup\s+(\d+)\s+(\d+)\s+(?:RD|-\|) /g, Math.max(0, t.indexOf('/Subrs')))) subrs[Number(nummer)] = deel;
  const tekens = new Map(stukken(/\/([^\s/]+)\s+(\d+)\s+(?:RD|-\|) /g, Math.max(0, plekTekens)));

  const codering = new Map(STANDAARD);
  if (!/\/Encoding\s+StandardEncoding/.test(open)) {
    const eigen = [...open.matchAll(/dup\s+(\d+)\s*\/([^\s/]+)\s+put/g)];
    if (eigen.length) {
      codering.clear();
      for (const [, c, naam] of eigen) codering.set(Number(c), naam);
    }
  }
  const matrix = open.match(/\/FontMatrix\s*\[([^\]]*)\]/)?.[1].trim().split(/\s+/).map(Number) ?? [0.001, 0, 0, 0.001, 0, 0];

  function pad(naam, diepte = 0) {
    const uit = [];
    const stapel = [];
    const ps = [];
    let x = 0;
    let y = 0;
    let linkerkant = 0;
    let flex = null;
    let klaar = false;
    let stappen = 0;
    const naar = (dx, dy) => { x += dx; y += dy; if (flex) flex.push([x, y]); else uit.push([0, x, y]); };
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
    const loop = (s, niveau) => {
      for (let i = 0; s && i < s.length && !klaar && niveau < 12;) {
        stappen += 1;
        if (stappen > 100000) return;
        const b = s[i];
        i += 1;
        if (b >= 32) {
          if (b <= 246) stapel.push(b - 139);
          else if (b <= 250) { stapel.push((b - 247) * 256 + s[i] + 108); i += 1; } else if (b <= 254) { stapel.push(-(b - 251) * 256 - s[i] - 108); i += 1; } else { stapel.push((s[i] << 24) | (s[i + 1] << 16) | (s[i + 2] << 8) | s[i + 3]); i += 4; }
          continue;
        }
        if (b === 13) { linkerkant = stapel[0]; x = stapel[0]; y = 0; } else if (b === 9) uit.push([1, ...(uit.findLast((o) => o[0] === 0)?.slice(1) ?? [x, y])]);
        else if (b === 21) naar(stapel[0], stapel[1]);
        else if (b === 22) naar(stapel[0], 0);
        else if (b === 4) naar(0, stapel[0]);
        else if (b === 5) lijn(stapel[0], stapel[1]);
        else if (b === 6) lijn(stapel[0], 0);
        else if (b === 7) lijn(0, stapel[0]);
        else if (b === 8) bocht(...stapel);
        else if (b === 30) bocht(0, stapel[0], stapel[1], stapel[2], stapel[3], 0);
        else if (b === 31) bocht(stapel[0], 0, stapel[1], stapel[2], 0, stapel[3]);
        else if (b === 10) { loop(subrs[stapel.pop()], niveau + 1); continue; } else if (b === 11) return;
        else if (b === 14) klaar = true;
        else if (b === 12) {
          const c = s[i];
          i += 1;
          if (c === 12) { const q = stapel.pop(); stapel.push(stapel.pop() / q); continue; }
          if (c === 7) { linkerkant = stapel[0]; x = stapel[0]; y = stapel[1]; } else if (c === 17) { ps.length && stapel.push(ps.pop()); continue; } else if (c === 16) {
            const welke = stapel.pop();
            const args = stapel.splice(stapel.length - (stapel.pop() ?? 0));
            if (welke === 1) flex = [];
            else if (welke === 0 && flex) {
              const p = flex;
              flex = null;
              if (p.length >= 7) {
                for (const k of [1, 4]) uit.push([2, ...p[k], ...p[k + 1], ...p[k + 2]]);
                [x, y] = p[6];
              }
              ps.push(args[2] ?? y, args[1] ?? x);
            } else if (welke === 3) ps.push(3);
            else if (welke !== 2) for (let k = args.length - 1; k >= 0; k -= 1) ps.push(args[k]);
            continue;
          } else if (c === 6 && diepte < 1) {
            // Een samengestelde letter (seac): een basisletter met een accent.
            const [asb, adx, ady, basis, accent] = stapel;
            uit.push(...pad(STANDAARD.get(basis), 1));
            for (const op of pad(STANDAARD.get(accent), 1)) uit.push([op[0], ...op.slice(1).map((v, k) => v + (k % 2 ? ady : adx + linkerkant - asb))]);
            klaar = true;
          }
        }
        stapel.length = 0;
      }
    };
    loop(tekens.get(naam), 0);
    return uit;
  }

  return { matrix, pad, heeft: (naam) => tekens.has(naam), naamVanCode: (c) => codering.get(c) ?? null };
}
