// De kleurruimte van een beeld: direct (/DeviceGray), in een ander object (/ColorSpace 9 0 R) of als reeks ([/ICCBased 10 0 R],
// [/Indexed basis hoogste tabel]). Alles gaat naar grijs.
import { tokens } from './tekens.mjs';

export const grijsVanRgb = (r, g, b) => Math.round(0.299 * r + 0.587 * g + 0.114 * b);
export const grijsVanCmyk = (c, m, y, k) => Math.round(((255 - k) * (255 - grijsVanRgb(c, m, y))) / 255);

// Eén waarde uit pdf-tekst: { naam }, { ref }, { bytes } (een tekenreeks), { getal } of een lijst van waarden.
function leesWaarde(tekst) {
  const bron = tokens(tekst);
  const vooruit = [];
  const kijk = (i) => {
    while (vooruit.length <= i) vooruit.push(bron.next().value);
    return vooruit[i];
  };
  const waarde = (diepte) => {
    const token = kijk(0);
    vooruit.shift();
    if (!token || diepte > 8) return null;
    if (token.soort === 'naam') return { naam: token.waarde };
    if (token.soort === 'tekst') return { bytes: Uint8Array.from(token.bytes) };
    if (token.soort === 'getal') {
      if (kijk(0)?.soort !== 'getal' || kijk(1)?.waarde !== 'R') return { getal: token.waarde };
      vooruit.splice(0, 2);
      return { ref: token.waarde };
    }
    if (token.waarde !== '[') return null;
    const lijst = [];
    while (kijk(0) && kijk(0).waarde !== ']') lijst.push(waarde(diepte + 1));
    vooruit.shift();
    return lijst;
  };
  return waarde(0);
}

const KLEUREN = { DeviceGray: 1, CalGray: 1, DeviceRGB: 3, CalRGB: 3, DeviceCMYK: 4 };

// Geeft { kleuren: 1, 3 of 4 } of bij een kleurentabel { kleuren: 1, tabel: grijswaarden }; null als we hem niet kennen.
async function ontleed(pdf, waarde, diepte = 0) {
  if (!waarde || diepte > 4) return null;
  if (waarde.ref != null) {
    const object = pdf.objecten.get(waarde.ref);
    return object ? ontleed(pdf, leesWaarde(object.woordenboek), diepte + 1) : null;
  }
  const soort = Array.isArray(waarde) ? waarde[0]?.naam : waarde.naam;
  if (KLEUREN[soort]) return { kleuren: KLEUREN[soort] };
  if (!Array.isArray(waarde)) return null;
  if (soort === 'ICCBased') {
    const kleuren = Number(pdf.objecten.get(waarde[1]?.ref)?.woordenboek.match(/\/N\s+(\d+)/)?.[1]);
    return [1, 3, 4].includes(kleuren) ? { kleuren } : null;
  }
  if (soort !== 'Indexed') return null;
  const basis = await ontleed(pdf, waarde[1], diepte + 1);
  const hoogste = waarde[2]?.getal;
  if (!basis || basis.tabel || !(hoogste >= 0 && hoogste <= 255)) return null;
  let bytes = waarde[3]?.bytes;
  const object = pdf.objecten.get(waarde[3]?.ref);
  if (object) bytes = object.ruw ? await pdf.stroom(waarde[3].ref) : leesWaarde(object.woordenboek)?.bytes;
  if (!bytes) return null;
  const n = basis.kleuren;
  const tabel = new Uint8Array(hoogste + 1);
  for (let i = 0; i <= hoogste; i += 1) {
    const [a = 0, b = 0, c = 0, d = 0] = bytes.subarray(i * n, (i + 1) * n);
    tabel[i] = n === 1 ? a : n === 3 ? grijsVanRgb(a, b, c) : grijsVanCmyk(a, b, c, d);
  }
  return { kleuren: 1, tabel };
}

export async function kleurruimte(pdf, woordenboek) {
  const plek = woordenboek.match(/\/ColorSpace(?![A-Za-z])/);
  return plek ? ontleed(pdf, leesWaarde(woordenboek.slice(plek.index + plek[0].length))) : null;
}
